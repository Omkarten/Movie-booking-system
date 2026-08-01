/**
 * Domain constants that more than one layer has to agree on.
 *
 * `MOVIE_CATEGORIES` is the single source of truth for the four merchandising
 * shelves: it mirrors the CHECK constraint on `movies.category`, bounds the
 * `?category=` query filter, and enumerates the per-category catalog cache keys
 * that a booking has to invalidate. Adding a fifth value means editing
 * schema.sql too — those two lists must not drift apart.
 */
export const MOVIE_CATEGORIES = Object.freeze([
  'NOW_SHOWING',
  'UPCOMING',
  'MUST_WATCH',
  'TIMELESS_CLASSIC',
]);
