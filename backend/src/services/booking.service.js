import { randomUUID } from 'node:crypto';

import { env } from '../config/env.js';
import { withTransaction } from '../config/db.js';
import { keys, invalidate } from '../utils/cache.js';
import { ApiError } from '../utils/ApiError.js';
import { findShowById, listShowSeats, lockShowSeatsForUpdate, markShowSeats } from '../models/show.model.js';
import {
  insertBooking,
  insertBookingSeats,
  findBookingById,
  cancelBookingRow,
  deactivateBookingSeats,
  userExists,
} from '../models/booking.model.js';
import { acquireSeatLocks, verifyLocks, releaseLocks } from './lock.service.js';
import { publishBookingEvent } from './event.service.js';

/**
 * APIs 3, 4 and 5 — the lock -> book -> release flow.
 *
 * `seat_ids` IN THE PUBLIC API MEANS `show_seats.id`, NOT `seats.id`.
 * `seats` rows are the physical chairs wired to a screen and shared by every
 * screening on it; `show_seats` rows are the per-show instances that actually
 * carry availability and price. Clients get these ids from API 2's seat map,
 * where the field is spelled `show_seat_id`. The public name is the shorter
 * `seat_ids` for the frontend's sake, so the mapping is stated here once:
 *
 *     request.seat_ids[i]  ===  show_seats.id  ===  seatMap...seats[].show_seat_id
 *
 * Passing a physical `seats.id` here will either 404 as "not part of this show"
 * or, worse in a system without this note, silently address the wrong row.
 */

/**
 * Refund tiers, most generous first; the first whose `matches` holds wins.
 * The boundaries are explicit predicates rather than a shared comparison because
 * the two ends behave differently: 24h exactly falls in the 50% band ("MORE than
 * 24 hours" is required for a full refund), while 2h exactly is still cancellable
 * (the cutoff is "UNDER 2 hours").
 */
const REFUND_POLICY = [
  { matches: (h) => h > 24, percent: 100, label: 'More than 24 hours before showtime' },
  { matches: (h) => h >= 2, percent: 50, label: 'Between 2 and 24 hours before showtime' },
];
const CANCELLATION_CUTOFF_HOURS = 2;

const money = (n) => Math.round(Number(n) * 100) / 100;

/**
 * Human-readable, collision-resistant booking reference: `MBS-` plus 8 base36
 * characters carrying 40 bits of randomness from a v4 UUID. `bookings.reference`
 * is UNIQUE, so the database is the final arbiter if two ever coincide.
 */
function generateReference() {
  const bits = Number.parseInt(randomUUID().replace(/-/g, '').slice(0, 10), 16);
  return `MBS-${bits.toString(36).toUpperCase().padStart(8, '0')}`;
}

/**
 * Runs post-commit side effects (lock release, cache invalidation, event
 * publish) without letting them fail the request. By the time these run the
 * booking is already durably committed, so throwing here would report a failure
 * for work that actually succeeded — the client would retry and double-book.
 */
async function afterCommit(label, fn) {
  try {
    await fn();
  } catch (err) {
    console.error(`[booking] post-commit step "${label}" failed:`, err.message);
  }
}

/**
 * Both writes change what API 1 and API 2 report, so both keys must go. The
 * catalog is cached per category shelf, and a seat count moving changes every
 * shelf the movie could appear on, so all catalog variants are dropped.
 */
function bustSeatCaches(showId) {
  return invalidate(keys.showSeats(showId), ...keys.catalogAll());
}

function assertShowIsBookable(show, showId) {
  if (!show) throw ApiError.notFound(`Show ${showId} not found`);
  if (show.status !== 'scheduled') {
    throw ApiError.conflict(`Show ${showId} is not open for booking`, { show_status: show.status });
  }
  if (new Date(show.starts_at).getTime() <= Date.now()) {
    throw ApiError.gone('Show has already started', { starts_at: show.starts_at });
  }
}

/* ------------------------------------------------------------------ *
 * API 3 — POST /api/seats/lock
 * ------------------------------------------------------------------ */

/**
 * Hold seats for `env.seatLockTtl` seconds while the user checks out.
 *
 * Validation runs against Postgres before Redis is touched, so a request for a
 * seat that does not exist, belongs to another show, or is already sold gets a
 * precise error instead of a lock on a meaningless key.
 */
export async function lockSeats({ showId, seatIds, userId }) {
  if (!(await userExists(userId))) throw ApiError.notFound(`User ${userId} not found`);

  const show = await findShowById(showId);
  assertShowIsBookable(show, showId);

  // Deliberately NOT the cached seat map: availability drives a write here, and
  // the cache may be up to `cacheTtlSeats` seconds stale.
  const seatRows = await listShowSeats(showId);
  const byId = new Map(seatRows.map((row) => [Number(row.show_seat_id), row]));

  const unknown = seatIds.filter((id) => !byId.has(id));
  if (unknown.length > 0) {
    throw ApiError.notFound('Some seats do not belong to this show', { show_id: showId, seat_ids: unknown });
  }

  const alreadySold = seatIds.filter((id) => byId.get(id).status !== 'available');
  if (alreadySold.length > 0) {
    throw ApiError.conflict('Some seats are already booked', { seat_ids: alreadySold });
  }

  // Throws 409 with the colliding seat ids if anyone else holds any of them.
  const lock = await acquireSeatLocks({ showId, showSeatIds: seatIds, userId, ttlSeconds: env.seatLockTtl });

  const seats = seatIds.map((id) => {
    const row = byId.get(id);
    return {
      show_seat_id: id,
      label: `${row.row_label}${row.seat_number}`,
      seat_type: row.seat_type,
      price: Number(row.price),
    };
  });

  return {
    lock_id: lock.lockId,
    show_id: showId,
    user_id: userId,
    seats,
    seat_count: seats.length,
    // Provisional: the authoritative total is recomputed from the FOR UPDATE
    // snapshot at booking time, so a price change mid-hold cannot be exploited.
    provisional_total: money(seats.reduce((sum, s) => sum + s.price, 0)),
    expires_at: lock.expiresAt,
    ttl_seconds: lock.ttlSeconds,
  };
}

/* ------------------------------------------------------------------ *
 * API 4 — POST /api/bookings
 * ------------------------------------------------------------------ */

/**
 * Turn a live hold into a booking.
 *
 * The ordering below is the design, not incidental:
 *   1. verifyLocks first — one Redis round trip rejects an expired or foreign
 *      hold before a Postgres connection, a transaction and row locks are spent
 *      on a request that cannot succeed.
 *   2. SELECT ... FOR UPDATE inside the transaction — Redis holds are advisory
 *      and can expire mid-flight, so the row locks are the real serialisation
 *      point. Two bookings that somehow both got past step 1 queue here, and the
 *      loser sees status = 'booked' rather than a stale 'available'.
 *   3. Release, invalidate and publish only AFTER commit. Releasing before the
 *      commit would open a window where the seats look free but are about to be
 *      taken; publishing before it would announce a booking a rollback could
 *      still erase.
 */
export async function createBooking({ userId, showId, seatIds, lockId }) {
  // 1. Fail fast: does this caller still hold these exact seats?
  await verifyLocks({ lockId, showId, showSeatIds: seatIds, userId });

  // The hold may have been taken up to a full TTL ago; re-check the show has not
  // started in the meantime.
  const show = await findShowById(showId);
  assertShowIsBookable(show, showId);

  // 2. The durable part.
  let booking;
  try {
    booking = await withTransaction(async (client) => {
      const rows = await lockShowSeatsForUpdate(client, showId, seatIds);

      if (rows.length !== seatIds.length) {
        const found = new Set(rows.map((r) => Number(r.show_seat_id)));
        throw ApiError.notFound('Some seats do not belong to this show', {
          seat_ids: seatIds.filter((id) => !found.has(id)),
        });
      }

      const taken = rows.filter((r) => r.status !== 'available');
      if (taken.length > 0) {
        throw ApiError.conflict('Some seats were booked before your request completed', {
          seat_ids: taken.map((r) => Number(r.show_seat_id)),
        });
      }

      const totalAmount = money(rows.reduce((sum, r) => sum + Number(r.price), 0));

      const inserted = await insertBooking(client, {
        reference: generateReference(),
        userId,
        showId,
        totalAmount,
      });

      await insertBookingSeats(
        client,
        inserted.id,
        rows.map((r) => ({ show_seat_id: Number(r.show_seat_id), price: Number(r.price) })),
      );

      await markShowSeats(client, seatIds, 'booked');

      return inserted;
    });
  } catch (err) {
    // The partial unique index is the last line of defence against a double
    // booking. If it ever fires, the row locks were bypassed somehow — report it
    // as the conflict it is rather than a 500.
    if (err?.code === '23505' && err.constraint === 'booking_seats_one_active_per_seat') {
      throw ApiError.conflict('Some seats were booked before your request completed', { seat_ids: seatIds });
    }
    if (err?.code === '23505' && err.constraint === 'bookings_reference_key') {
      throw ApiError.conflict('Booking reference collision, please retry');
    }
    throw err;
  }

  // 3-5. Committed. Nothing past this point may fail the request.
  await afterCommit('release locks', () => releaseLocks({ lockId, showId, showSeatIds: seatIds }));
  await afterCommit('invalidate caches', () => bustSeatCaches(showId));

  const full = await findBookingById(booking.id);

  await afterCommit('publish booking.confirmed', () =>
    publishBookingEvent({
      type: 'booking.confirmed',
      bookingId: booking.id,
      userId,
      showId,
      payload: {
        reference: booking.reference,
        status: booking.status,
        total_amount: Number(booking.total_amount),
        seat_ids: seatIds,
        seats: full?.seats ?? [],
        movie_title: show.movie_title,
        theater_name: show.theater_name,
        screen_name: show.screen_name,
        starts_at: show.starts_at,
        created_at: booking.created_at,
      },
    }),
  );

  return full ?? booking;
}

/* ------------------------------------------------------------------ *
 * API 5 — POST /api/bookings/:bookingId/cancel
 * ------------------------------------------------------------------ */

/** Time-based refund policy — the business rule that makes this more than a status flip. */
export function resolveRefund(totalAmount, hoursUntilShow) {
  const tier = REFUND_POLICY.find((t) => t.matches(hoursUntilShow));

  if (!tier) {
    throw ApiError.unprocessable(
      `Bookings cannot be cancelled within ${CANCELLATION_CUTOFF_HOURS} hours of showtime`,
      {
        hours_until_show: Math.round(hoursUntilShow * 100) / 100,
        cutoff_hours: CANCELLATION_CUTOFF_HOURS,
        policy: [
          ...REFUND_POLICY.map((t) => ({ window: t.label, refund_percent: t.percent })),
          { window: `Under ${CANCELLATION_CUTOFF_HOURS} hours before showtime`, refund_percent: 0 },
        ],
      },
    );
  }

  return {
    refund_percent: tier.percent,
    refund_amount: money((Number(totalAmount) * tier.percent) / 100),
    policy_applied: tier.label,
  };
}

export async function cancelBooking(bookingId) {
  const existing = await findBookingById(bookingId);
  if (!existing) throw ApiError.notFound(`Booking ${bookingId} not found`);
  if (existing.status === 'cancelled') {
    throw ApiError.conflict('Booking is already cancelled', { cancelled_at: existing.cancelled_at });
  }

  // The policy runs on the exact value; only the reported figure is rounded, so
  // 1.999h cannot be rounded up into a refund it does not qualify for.
  const exactHours = (new Date(existing.starts_at).getTime() - Date.now()) / 3_600_000;
  const hoursUntilShow = Math.round(exactHours * 100) / 100;

  // Throws 422 inside the cutoff — checked before the transaction so a rejected
  // cancellation never opens one.
  const refund = resolveRefund(existing.total_amount, exactHours);

  const releasedIds = await withTransaction(async (client) => {
    // Conditional on status = 'confirmed', so of two concurrent cancellations
    // exactly one gets a row back and the other lands here as null.
    const row = await cancelBookingRow(client, bookingId);
    if (!row) throw ApiError.conflict('Booking is already cancelled');

    // REQUIRED. `booking_seats_one_active_per_seat` is a partial unique index on
    // active rows: leave these active and the seats can never be sold again,
    // even though show_seats says 'available'.
    const ids = await deactivateBookingSeats(client, bookingId);
    if (ids.length > 0) await markShowSeats(client, ids, 'available');

    return ids;
  });

  await afterCommit('invalidate caches', () => bustSeatCaches(existing.show_id));

  const full = await findBookingById(bookingId);

  await afterCommit('publish booking.cancelled', () =>
    publishBookingEvent({
      type: 'booking.cancelled',
      bookingId,
      userId: existing.user_id,
      showId: existing.show_id,
      payload: {
        reference: existing.reference,
        total_amount: Number(existing.total_amount),
        refund_amount: refund.refund_amount,
        refund_percent: refund.refund_percent,
        hours_until_show: hoursUntilShow,
        released_seat_ids: releasedIds,
        seats: existing.seats ?? [],
        movie_title: existing.movie_title,
        starts_at: existing.starts_at,
      },
    }),
  );

  return {
    booking: full,
    refund_amount: refund.refund_amount,
    refund_percent: refund.refund_percent,
    policy_applied: refund.policy_applied,
    hours_until_show: hoursUntilShow,
    released_seat_ids: releasedIds,
  };
}
