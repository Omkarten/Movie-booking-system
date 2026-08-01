import { asyncHandler } from '../middleware/errorHandler.js';
import { ApiError } from '../utils/ApiError.js';
import { keys } from '../utils/cache.js';
import { findBookingById } from '../models/booking.model.js';
import { publishBookingEvent, roomSize, socketEventFor } from '../services/event.service.js';

/**
 * API 6 — POST /api/bookings/:bookingId/confirmation-event
 *
 * Builds the full confirmation payload and pushes it onto the Redis bus, from
 * where every API instance fans it out to its own websockets. Because it reads
 * the booking rather than mutating it, it is idempotent: calling it again is a
 * legitimate "resend my confirmation" for a client that missed the live event.
 */
export const emitBookingConfirmation = asyncHandler(async (req, res) => {
  const { bookingId } = req.params;

  const booking = await findBookingById(bookingId);
  if (!booking) throw ApiError.notFound(`Booking ${bookingId} not found`);

  // A cancelled booking has no confirmation to announce — replaying one would
  // tell the user their seats are still held when they are back on sale.
  if (booking.status !== 'confirmed') {
    throw ApiError.conflict(`Booking ${bookingId} is ${booking.status}, only confirmed bookings can be announced`, {
      booking_id: booking.id,
      status: booking.status,
    });
  }

  const seats = Array.isArray(booking.seats) ? booking.seats : [];

  const confirmation = {
    booking_id: booking.id,
    reference: booking.reference,
    status: booking.status,
    user_id: booking.user_id,
    show_id: booking.show_id,
    movie_title: booking.movie_title,
    theater_name: booking.theater_name,
    screen_name: booking.screen_name,
    starts_at: booking.starts_at,
    seat_labels: seats.map((seat) => seat.label),
    seats,
    seat_count: seats.length,
    total_amount: booking.total_amount,
    booked_at: booking.created_at,
  };

  const event = await publishBookingEvent({
    type: 'booking.confirmed',
    bookingId: booking.id,
    userId: booking.user_id,
    showId: booking.show_id,
    payload: confirmation,
  });

  const userRoom = `user:${booking.user_id}`;

  res.json({
    success: true,
    data: {
      event_id: event.eventId,
      type: event.type,
      emitted_at: event.emittedAt,
      channel: keys.bookingChannel(),
      socket_event: socketEventFor(event.type),
      confirmation,
    },
    // Telemetry so the caller can tell whether anyone was actually listening:
    // `listeners` counts sockets in the room on THIS node, `redis_subscribers`
    // counts the API instances that received the message.
    meta: {
      delivery: {
        published: event.published,
        room: userRoom,
        listeners: roomSize(userRoom),
        redis_subscribers: event.redisSubscribers,
        ...(event.publishError ? { publish_error: event.publishError } : {}),
      },
      idempotent: true,
    },
  });
});
