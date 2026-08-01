/**
 * Real-time event layer.
 *
 * WHY REDIS PUB/SUB INSTEAD OF `io.emit` DIRECTLY
 * ------------------------------------------------------------------
 * A websocket is a stateful connection pinned to exactly one process. Behind a
 * load balancer this backend runs as N instances, so the API node that handles
 * `POST /api/bookings` is almost never the node holding the websocket of the
 * user who made that booking — calling `io.emit` there would deliver the event
 * only to the clients that happen to be connected to that one node, and every
 * other user watching the same show would silently see nothing.
 *
 * Publishing to Redis instead makes the event fan out to EVERY instance: each
 * node runs its own subscriber (`startEventBridge`) and re-emits the message to
 * the sockets it personally owns. Redis is the shared bus; Socket.IO is the
 * last hop. That also means the write path (booking) and the delivery path
 * (websockets) are decoupled — a websocket problem can never fail a booking,
 * and a new node joining the cluster starts receiving events immediately.
 */
import { randomUUID } from 'node:crypto';

import { redis, getSubscriber } from '../config/redis.js';
import { getIo, hasIo } from '../config/socket.js';
import { keys } from '../utils/cache.js';

/** Socket.IO event names emitted to the per-user room. */
export const SOCKET_EVENTS = {
  bookingConfirmed: 'booking:confirmed',
  bookingCancelled: 'booking:cancelled',
  seatsUpdated: 'seats:updated',
};

/**
 * Maps a domain event type onto a websocket event name. Matching on "cancel"
 * rather than an exact string keeps the bridge working whether the producer
 * says `booking.cancelled`, `booking_cancelled` or just `cancelled`.
 */
export function socketEventFor(type) {
  return String(type ?? '').toLowerCase().includes('cancel')
    ? SOCKET_EVENTS.bookingCancelled
    : SOCKET_EVENTS.bookingConfirmed;
}

/**
 * Publishes a booking event onto the Redis channel.
 *
 * NEVER THROWS. By the time this runs the booking is already committed to
 * Postgres, so a Redis hiccup must not turn a successful booking into a failed
 * HTTP response — the notification is best effort, the money is not. Failures
 * are logged and reported through the returned `published` flag.
 *
 * @param {{type: string, bookingId: number, userId: number, showId: number, payload?: object}} event
 * @returns {Promise<object>} the stamped envelope (always), with `published`.
 */
export async function publishBookingEvent(event = {}) {
  const envelope = {
    eventId: randomUUID(),
    emittedAt: new Date().toISOString(),
    type: event.type ?? 'booking.confirmed',
    bookingId: event.bookingId ?? null,
    userId: event.userId ?? null,
    showId: event.showId ?? null,
    payload: event.payload ?? {},
  };

  try {
    const receivers = await redis.publish(keys.bookingChannel(), JSON.stringify(envelope));
    return { ...envelope, published: true, redisSubscribers: receivers };
  } catch (err) {
    console.error('[event] publish failed (booking is already committed):', err.message);
    return { ...envelope, published: false, redisSubscribers: 0, publishError: err.message };
  }
}

/** Direct emit — used by write paths that only need to nudge a show's seat map. */
export function emitSeatUpdate(showId, payload = {}) {
  if (!hasIo()) return false;
  try {
    getIo().to(`show:${showId}`).emit(SOCKET_EVENTS.seatsUpdated, {
      show_id: Number(showId),
      emitted_at: new Date().toISOString(),
      ...payload,
    });
    return true;
  } catch (err) {
    console.error('[event] emitSeatUpdate failed:', err.message);
    return false;
  }
}

/** Fans one bus message out to the sockets this particular node owns. */
function fanOut(raw) {
  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    // A malformed message must not kill the subscriber for every other event.
    console.error('[event] dropped malformed message on', keys.bookingChannel());
    return;
  }

  if (!event || typeof event !== 'object') return;
  if (!hasIo()) return; // No socket server (tests, workers) — nothing to deliver to.

  try {
    const io = getIo();

    if (event.userId !== null && event.userId !== undefined) {
      io.to(`user:${event.userId}`).emit(socketEventFor(event.type), event);
    }

    // Anyone with the seat picker open for this show needs to re-read it.
    if (event.showId !== null && event.showId !== undefined) {
      io.to(`show:${event.showId}`).emit(SOCKET_EVENTS.seatsUpdated, {
        show_id: event.showId,
        reason: event.type,
        booking_id: event.bookingId ?? null,
        event_id: event.eventId ?? null,
        emitted_at: event.emittedAt ?? new Date().toISOString(),
        seats: event.payload?.seats ?? [],
      });
    }
  } catch (err) {
    console.error('[event] fan-out failed:', err.message);
  }
}

let bridgeStarted = false;

/**
 * Subscribes this instance to the booking channel. Called once at boot; safe to
 * call again (idempotent) so tests can start it without doubling deliveries.
 */
export async function startEventBridge() {
  if (bridgeStarted) return true;

  const channel = keys.bookingChannel();

  try {
    const subscriber = getSubscriber();
    await subscriber.subscribe(channel);
    subscriber.on('message', (chan, raw) => {
      if (chan === channel) fanOut(raw);
    });
    bridgeStarted = true;
    console.log(`[event] bridge subscribed to ${channel}`);
    return true;
  } catch (err) {
    // Same reasoning as publish: degraded real-time beats a backend that won't boot.
    console.error('[event] bridge failed to subscribe:', err.message);
    return false;
  }
}

/** Number of sockets currently in a room on THIS node (0 when no socket server). */
export function roomSize(room) {
  if (!hasIo()) return 0;
  try {
    return getIo().sockets.adapter.rooms.get(room)?.size ?? 0;
  } catch {
    return 0;
  }
}
