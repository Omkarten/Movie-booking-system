import { z } from 'zod';

/**
 * Validation for APIs 3, 4 and 5.
 *
 * NOTE ON `seat_ids` — the one genuinely confusing part of the contract:
 * these are `show_seats.id` values (the PER-SHOW seat instance), not `seats.id`
 * (the physical chair shared by every show on a screen). They are exactly the
 * `show_seat_id` fields returned by API 2's seat map. Anything else either 404s
 * as "not part of this show" or addresses a seat in the wrong screening.
 */

/** Hard ceiling on a single selection — matches a realistic per-booking limit. */
const MAX_SEATS_PER_BOOKING = 10;

const positiveInt = (label) =>
  z.coerce
    .number({ error: `${label} must be a positive integer` })
    .int(`${label} must be an integer`)
    .positive(`${label} must be positive`);

/**
 * Coercion is deliberate: JSON bodies from a frontend often carry ids as strings
 * (`"12"`), and `validate()` replaces req.body with the parsed output, so the
 * service and the SQL layer only ever see real numbers.
 */
const seatIdsSchema = z
  .array(positiveInt('seat_ids[]'), { error: 'seat_ids must be an array of show_seat_id values' })
  .min(1, 'Select at least one seat')
  .max(MAX_SEATS_PER_BOOKING, `You may select at most ${MAX_SEATS_PER_BOOKING} seats at a time`)
  // Duplicates would make the seat count, the total price and the Redis key set
  // disagree with each other, so reject rather than silently de-duplicate.
  .refine((ids) => new Set(ids).size === ids.length, { message: 'seat_ids must not contain duplicates' });

/** API 3 — POST /api/seats/lock */
export const lockSeatsBodySchema = z.object({
  show_id: positiveInt('show_id'),
  seat_ids: seatIdsSchema,
  user_id: positiveInt('user_id'),
});

/**
 * API 4 — POST /api/bookings
 *
 * `lock_id` is REQUIRED, not optional. Proving the caller holds a live lock
 * before writing is the entire reason the lock step exists; allowing a booking
 * without one would let a client skip API 3 and reintroduce the double-booking
 * race that the hold was built to close.
 */
export const createBookingBodySchema = z.object({
  user_id: positiveInt('user_id'),
  show_id: positiveInt('show_id'),
  seat_ids: seatIdsSchema,
  lock_id: z.uuid('lock_id must be the UUID returned by POST /api/seats/lock'),
});

/** API 5 — POST /api/bookings/:bookingId/cancel */
export const cancelBookingParamsSchema = z.object({
  // Path params arrive as strings; coerce so the service and SQL see a number.
  bookingId: positiveInt('bookingId'),
});
