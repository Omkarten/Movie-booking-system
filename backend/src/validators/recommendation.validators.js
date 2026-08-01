import { z } from 'zod';

export const recommendationParamsSchema = z.object({
  userId: z.coerce.number().int().positive('userId must be a positive integer'),
});

/**
 * `limit` only trims the cached list, it never widens the work done — so it is
 * capped to keep a caller from asking for an unbounded payload.
 */
export const recommendationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(10).optional().default(10),
});
