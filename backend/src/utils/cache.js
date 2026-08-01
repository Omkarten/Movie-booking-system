import { redis } from '../config/redis.js';
import { MOVIE_CATEGORIES } from './constants.js';

/**
 * Single source of truth for every Redis key the app touches. Keeping them here
 * is what makes invalidation reviewable: if a write path forgets to bust a key,
 * it is visible against this list.
 */
export const keys = {
  /**
   * The catalog is filtered by category in SQL, so it needs one entry per shelf
   * plus the unfiltered one — five keys, a fixed set, not the combinatorial
   * explosion that keying on city/language/genre/date would produce. Those four
   * stay in-memory filters over the same cached payload.
   */
  catalog: (category = null) =>
    category ? `cache:catalog:movies-shows:${category}` : 'cache:catalog:movies-shows',
  /** Every catalog variant a booking or cancellation has to invalidate. */
  catalogAll: () => [keys.catalog(), ...MOVIE_CATEGORIES.map((c) => keys.catalog(c))],
  showSeats: (showId) => `cache:show:${showId}:seats`,
  seatLock: (showId, showSeatId) => `lock:show:${showId}:seat:${showSeatId}`,
  lockGroup: (lockId) => `lockgroup:${lockId}`,
  recommendations: (userId) => `cache:recommendations:user:${userId}`,
  trendingWindow: () => 'cache:recommendations:trending',
  bookingChannel: () => 'events:booking',
};

/**
 * Read-through cache. On a miss it runs `loader`, stores the result and returns
 * it. Redis failures are logged and swallowed: a cache outage degrades latency,
 * it must not take the API down.
 */
export async function cached(key, ttlSeconds, loader) {
  try {
    const hit = await redis.get(key);
    if (hit !== null) return { data: JSON.parse(hit), cached: true };
  } catch (err) {
    console.error(`[cache] read failed for ${key}:`, err.message);
  }

  const data = await loader();

  try {
    await redis.set(key, JSON.stringify(data), 'EX', ttlSeconds);
  } catch (err) {
    console.error(`[cache] write failed for ${key}:`, err.message);
  }

  return { data, cached: false };
}

/** Best-effort invalidation. Never throws — callers are inside write paths. */
export async function invalidate(...keyList) {
  if (keyList.length === 0) return;
  try {
    await redis.del(...keyList);
  } catch (err) {
    console.error('[cache] invalidate failed:', err.message);
  }
}
