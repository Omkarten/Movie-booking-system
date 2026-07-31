import { z } from 'zod';

/**
 * API 6 input. The spec calls the field `booking_id`; it arrives as a path
 * param string, so it is coerced here and the controller only ever sees a
 * number.
 */
export const confirmationEventParamsSchema = z.object({
  bookingId: z.coerce.number().int().positive('bookingId must be a positive integer'),
});
