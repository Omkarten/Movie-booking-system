import { z } from 'zod';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * `Date.parse` silently rolls overflow over (2026-02-31 becomes 2026-03-03), so
 * a real-date check has to compare the parsed components back to the input.
 */
function isRealDate(value) {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/**
 * Catalog filters — every one of them optional. `z.object` strips unknown keys,
 * so stray query params from the frontend never reach the service.
 */
export const listMoviesQuerySchema = z.object({
  city: z.string().trim().min(1).max(80).optional(),
  language: z.string().trim().min(1).max(60).optional(),
  genre: z.string().trim().min(1).max(60).optional(),
  date: z
    .string()
    .trim()
    .regex(ISO_DATE, 'date must be in YYYY-MM-DD format')
    // Rejects well-shaped but impossible dates such as 2026-02-31.
    .refine(isRealDate, 'date is not a real calendar date')
    .optional(),
});

export const showSeatsParamsSchema = z.object({
  // Path params arrive as strings; coerce so the service and SQL see a number
  // and the Redis lock overlay can compare ids without type juggling.
  showId: z.coerce.number().int().positive('showId must be a positive integer'),
});
