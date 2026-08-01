import { env } from '../config/env.js';
import { keys, cached } from '../utils/cache.js';
import { listMoviesWithShows } from '../models/movie.model.js';

/** Below this share of seats remaining a show is flagged as filling fast. */
const FILLING_FAST_RATIO = 0.2;

function bookingStatusFor(show) {
  const total = Number(show.total_seats ?? 0);
  const available = Number(show.available_seats ?? 0);
  if (available <= 0) return 'sold_out';
  if (total > 0 && available / total < FILLING_FAST_RATIO) return 'filling_fast';
  return 'available';
}

/**
 * Derived availability is computed inside the cache loader on purpose: it is a
 * pure function of the seat counts in the same snapshot, so caching the two
 * apart could only let them disagree.
 */
function withDerivedAvailability(movie) {
  const shows = (movie.shows ?? []).map((show) => ({ ...show, booking_status: bookingStatusFor(show) }));
  return { ...movie, shows, ...showAggregates(shows) };
}

function showAggregates(shows) {
  return {
    show_count: shows.length,
    total_available_seats: shows.reduce((sum, show) => sum + Number(show.available_seats ?? 0), 0),
  };
}

/**
 * Calendar date of a show as a user in the database's timezone would read it.
 * Postgres renders timestamptz already offset to the session timezone, so the
 * leading YYYY-MM-DD of the serialised value is the right thing to compare.
 * Falls back to parsing for anything that is not an ISO-ish string.
 */
function showDateKey(startsAt) {
  if (startsAt === null || startsAt === undefined) return null;
  const raw = typeof startsAt === 'string' ? startsAt : String(startsAt);
  const iso = /^(\d{4}-\d{2}-\d{2})/.exec(raw);
  if (iso) return iso[1];
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

const eq = (a, b) => String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase();

/** Movie-level filters: they keep or drop the whole movie. */
function movieMatches(movie, { language, genre }) {
  if (language && !eq(movie.language, language)) return false;
  if (genre && !(movie.genres ?? []).some((g) => eq(g, genre))) return false;
  return true;
}

/** Show-level filters: they prune the nested `shows` array. */
function showMatches(show, { city, date }) {
  if (city && !eq(show.theater?.city, city)) return false;
  if (date && showDateKey(show.starts_at) !== date) return false;
  return true;
}

/**
 * API 1 — every movie with its upcoming shows.
 *
 * city/language/genre/date are applied in memory over ONE cached payload:
 * keying the cache on those combinations would fragment it into a
 * combinatorial number of entries — worse hit rate, and invalidation on
 * booking/cancellation could no longer be expressed as a small key list.
 *
 * `category` is the exception, and is pushed into SQL instead. It partitions
 * the catalog (exactly one value per movie, four values total), so it yields a
 * fixed five cache entries rather than a combinatorial fan-out, and the
 * database can serve a shelf from an index instead of the API materialising all
 * ~85 movies with their shows just to throw most of them away.
 */
export async function getCatalog(filters = {}) {
  const category = filters.category ?? null;

  const { data, cached: isCached } = await cached(keys.catalog(category), env.cacheTtlCatalog, async () => {
    const movies = await listMoviesWithShows({ category });
    return movies.map(withDerivedAvailability);
  });

  // city/date select individual showtimes, so they rewrite each movie's `shows`
  // array; language/genre only ever accept or reject a movie as a whole.
  const prunesShows = Boolean(filters.city || filters.date);

  const movies = [];
  for (const movie of data) {
    if (!movieMatches(movie, filters)) continue;

    if (!prunesShows) {
      movies.push(movie);
      continue;
    }

    const shows = (movie.shows ?? []).filter((show) => showMatches(show, filters));
    // A movie whose every showtime was filtered out is not playing under these
    // criteria at all, so it drops out rather than appearing with an empty list.
    if (shows.length === 0) continue;

    movies.push({ ...movie, shows, ...showAggregates(shows) });
  }

  return {
    data: movies,
    meta: { cached: isCached, count: movies.length, filters: { ...filters } },
  };
}
