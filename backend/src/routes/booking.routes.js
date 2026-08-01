import { Router } from 'express';

import { validate } from '../middleware/validate.js';
import {
  lockSeatsBodySchema,
  createBookingBodySchema,
  cancelBookingParamsSchema,
} from '../validators/booking.validators.js';
import { lockSeatsHandler, createBookingHandler, cancelBookingHandler } from '../controllers/booking.controller.js';

const router = Router();

/**
 * APIs 3-5, the booking core. They are meant to be called in this order:
 *
 *   POST /api/seats/lock            -> lock_id + expires_at   (Redis hold, TTL)
 *   POST /api/bookings              -> booking                (verify hold, then commit)
 *   POST /api/bookings/:id/cancel   -> refund                 (release seats back)
 *
 * `seat_ids` throughout is a list of `show_seats.id` values — the per-show seat
 * instances returned as `show_seat_id` by GET /api/shows/:showId/seats — not
 * physical `seats.id` chair ids.
 */

// API 3 - hold seats atomically for SEAT_LOCK_TTL seconds (all-or-nothing).
router.post('/seats/lock', validate({ body: lockSeatsBodySchema }), lockSeatsHandler);

// API 4 - convert a live hold into a booking (SELECT ... FOR UPDATE + event publish).
router.post('/bookings', validate({ body: createBookingBodySchema }), createBookingHandler);

// API 5 - cancel with a time-based refund policy and release the seats for resale.
router.post('/bookings/:bookingId/cancel', validate({ params: cancelBookingParamsSchema }), cancelBookingHandler);

export default router;
