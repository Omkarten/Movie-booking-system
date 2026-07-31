import { asyncHandler } from '../middleware/errorHandler.js';
import { lockSeats, createBooking, cancelBooking } from '../services/booking.service.js';

/**
 * Controllers stay thin on purpose: translate the already-validated request into
 * a service call, then shape the response envelope. Every business rule lives in
 * booking.service.js and every concurrency rule in lock.service.js.
 *
 * Reminder on the contract: `seat_ids` in these request bodies are
 * `show_seats.id` values (the per-show seat instances from API 2's seat map),
 * NOT `seats.id` physical chair ids.
 */

/** API 3 — POST /api/seats/lock */
export const lockSeatsHandler = asyncHandler(async (req, res) => {
  const { show_id: showId, seat_ids: seatIds, user_id: userId } = req.body;

  const data = await lockSeats({ showId, seatIds, userId });

  res.status(201).json({
    success: true,
    data,
    meta: {
      seat_count: data.seat_count,
      expires_at: data.expires_at,
      // Spelled out because it is the client's cue to run a countdown and stop
      // the user from paying against a hold that has already lapsed.
      note: 'Complete POST /api/bookings with this lock_id before expires_at, or the seats are released.',
    },
  });
});

/** API 4 — POST /api/bookings */
export const createBookingHandler = asyncHandler(async (req, res) => {
  const { user_id: userId, show_id: showId, seat_ids: seatIds, lock_id: lockId } = req.body;

  const booking = await createBooking({ userId, showId, seatIds, lockId });

  res.status(201).json({
    success: true,
    data: booking,
    meta: { lock_released: true, event_published: 'booking.confirmed' },
  });
});

/** API 5 — POST /api/bookings/:bookingId/cancel */
export const cancelBookingHandler = asyncHandler(async (req, res) => {
  const result = await cancelBooking(req.params.bookingId);

  res.json({
    success: true,
    data: {
      booking: result.booking,
      refund_amount: result.refund_amount,
      refund_percent: result.refund_percent,
      hours_until_show: result.hours_until_show,
    },
    meta: {
      policy_applied: result.policy_applied,
      released_seat_ids: result.released_seat_ids,
      event_published: 'booking.cancelled',
    },
  });
});
