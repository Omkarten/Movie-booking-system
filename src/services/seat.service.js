import { env } from '../config/env.js';
import { keys, cached } from '../utils/cache.js';
import { ApiError } from '../utils/ApiError.js';
import { findShowById, listShowSeats } from '../models/show.model.js';
import { getLockedSeatIds } from './lock.service.js';

/**
 * API 2 — seat map for a show.
 *
 * Two sources with very different volatility are combined here:
 *
 *  - the DATABASE seat map (booked vs available) changes only on booking or
 *    cancellation, both of which invalidate `keys.showSeats(showId)`, so it is
 *    safe to cache for `cacheTtlSeats`;
 *  - live seat HOLDS live in Redis under a short TTL and change every second.
 *    They are deliberately read AFTER the cached load and never written into
 *    the cached payload — caching them would serve seats as held seconds after
 *    they expired, or as free while another user is checking out.
 */
export async function getSeatMap(showId) {
  const show = await findShowById(showId);
  if (!show) throw ApiError.notFound(`Show ${showId} not found`);

  const { data: seats, cached: isCached } = await cached(keys.showSeats(showId), env.cacheTtlSeats, () =>
    listShowSeats(showId),
  );

  const locked = await getLockedSeatIds(showId);
  const lockedIds = locked instanceof Set ? locked : new Set(locked ?? []);

  const rowsByLabel = new Map();
  const summary = { total: 0, available: 0, locked: 0, booked: 0 };

  for (const seat of seats) {
    // The database wins over Redis: a booked seat stays booked even if a stale
    // hold is still lingering on it.
    const status =
      seat.status === 'booked' ? 'booked' : lockedIds.has(seat.show_seat_id) ? 'locked' : 'available';

    summary.total += 1;
    summary[status] += 1;

    if (!rowsByLabel.has(seat.row_label)) {
      rowsByLabel.set(seat.row_label, { row: seat.row_label, seats: [] });
    }
    rowsByLabel.get(seat.row_label).seats.push({
      show_seat_id: seat.show_seat_id,
      seat_id: seat.seat_id,
      row: seat.row_label,
      seat_number: seat.seat_number,
      label: `${seat.row_label}${seat.seat_number}`,
      seat_type: seat.seat_type,
      price: seat.price,
      status,
    });
  }

  return {
    data: {
      show: {
        id: show.id,
        movie_id: show.movie_id,
        movie_title: show.movie_title,
        theater_name: show.theater_name,
        screen_name: show.screen_name,
        city: show.city,
        starts_at: show.starts_at,
        base_price: show.base_price,
        status: show.status,
      },
      rows: [...rowsByLabel.values()],
      summary,
    },
    // `locks_live` advertises that the hold overlay bypassed the cache, so a
    // `cached: true` response is still accurate about what is holdable now.
    meta: { cached: isCached, locks_live: true },
  };
}
