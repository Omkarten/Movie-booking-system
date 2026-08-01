/**
 * SilverScreen API client.
 *
 * This module used to be ~650 lines of hardcoded movies plus a simulated
 * in-memory Redis. It is now a REAL client for the Express backend, but the
 * exported `apiService` surface is byte-for-byte compatible with the mock:
 * same method names, same parameter order, same return shapes. Every page and
 * component in `src/pages` and `src/components` keeps working untouched, which
 * is why this file is essentially one big adapter layer.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * WHY AN ADAPTER LAYER AT ALL
 * ─────────────────────────────────────────────────────────────────────────────
 * The UI was written against the mock's vocabulary and cannot be changed:
 *
 *   - ids are STRINGS, because they round-trip through URL query params
 *     (`/shows?movie=12`, `/seats?show=34`) and the pages compare them with
 *     `===` against the raw param value. The backend uses integers.
 *   - seats are addressed by LABEL ("A4"), because that is what the seat grid,
 *     the ticket modal and the `?seats=A4,A5` URL carry. The backend addresses
 *     seats by `show_seats.id` and will silently lock the wrong chair if given
 *     anything else.
 *   - `genre` is one "A / B / C" string, `duration` is "3h 00m", `rating` is a
 *     string — the components render these values directly.
 *
 * So: backend shapes go in, mock shapes come out. Each mapping below says why.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * THE 7-API CAP
 * ─────────────────────────────────────────────────────────────────────────────
 * The assignment allows exactly seven endpoints and all seven exist. There is
 * no "list my bookings" endpoint and no "redis stats" endpoint, and adding one
 * would violate the spec. Both are therefore reconstructed on the client:
 *
 *   - `getUserBookings()` is backed by a localStorage journal of bookings made
 *     in this browser (see LOCAL BOOKING JOURNAL below).
 *   - `getRedisStats()` / `purgeRedisCache()` are a derived telemetry VIEW built
 *     from data we already receive: `meta.cached` on every response, and the
 *     `lock_id` / `expires_at` / `ttl_seconds` / `summary.locked` of live holds.
 */

import axios from 'axios';
import { io } from 'socket.io-client';

/* ══════════════════════════════════════════════════════════════════════════
 * 1. CONFIGURATION
 * ════════════════════════════════════════════════════════════════════════ */

/**
 * Base URL of the Express API.
 *
 * Default `http://localhost:4000` matches the backend's own default port, so
 * the app works with zero configuration. Setting `VITE_API_BASE_URL=""` makes
 * every request relative, which routes them through the Vite dev proxy
 * configured in `vite.config.js` (useful behind a reverse proxy, or to dodge
 * CORS entirely). See `.env.example`.
 */
const API_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL === undefined
    ? 'http://localhost:4000'
    : import.meta.env.VITE_API_BASE_URL;

/** Socket.IO lives on the same origin as the API. */
const SOCKET_URL =
  API_BASE_URL || (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:4000');

/** How long a mapped catalog snapshot is reused before refetching API #1. */
const CATALOG_SNAPSHOT_TTL_MS = 60_000;

const http = axios.create({
  baseURL: `${API_BASE_URL}/api`,
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json' },
});

/* ══════════════════════════════════════════════════════════════════════════
 * 2. ENVELOPE + ERROR HANDLING
 *
 * Every backend response is `{ success, data, meta }`; every failure is
 * `{ success: false, error: { code, message, details? } }`. `request()` unwraps
 * the success envelope and turns the failure envelope into an Error carrying
 * `.code` / `.status` / `.details`, so callers can map a 409 onto the exact
 * `conflictDetails` shape the UI expects.
 * ════════════════════════════════════════════════════════════════════════ */

class ApiClientError extends Error {
  constructor({ code, message, details, status }) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code || 'NETWORK_ERROR';
    this.details = details;
    this.status = status ?? 0;
  }
}

function toClientError(err) {
  const envelope = err?.response?.data?.error;
  if (envelope) {
    return new ApiClientError({
      code: envelope.code,
      message: envelope.message,
      details: envelope.details,
      status: err.response.status,
    });
  }
  return new ApiClientError({
    code: 'NETWORK_ERROR',
    message:
      err?.message === 'Network Error'
        ? 'Cannot reach the SilverScreen API. Is the backend running on ' + (API_BASE_URL || 'this origin') + '?'
        : err?.message || 'Unknown network failure',
    status: err?.response?.status ?? 0,
  });
}

async function request(config) {
  try {
    const res = await http.request(config);
    return res.data ?? {};
  } catch (err) {
    throw toClientError(err);
  }
}

/* ══════════════════════════════════════════════════════════════════════════
 * 3. ID TRANSLATION
 * ════════════════════════════════════════════════════════════════════════ */

/**
 * The UI's user switcher hardcodes the session strings "user_101" / "user_102"
 * (Navbar.jsx `<select>`); the backend seeds integer user ids starting at 1.
 * The two are mapped by offset so the switcher keeps working untouched.
 */
const USER_ID_OFFSET = 100;

export function toBackendUserId(uiUserId) {
  if (typeof uiUserId === 'number') return uiUserId;
  const digits = /(\d+)\s*$/.exec(String(uiUserId ?? ''));
  if (!digits) return 1;
  const n = Number(digits[1]);
  return n > USER_ID_OFFSET ? n - USER_ID_OFFSET : n;
}

export function toUiUserId(backendUserId) {
  return `user_${USER_ID_OFFSET + Number(backendUserId)}`;
}

/** URL params are strings; the backend wants ints. `null` when unusable. */
function toNumericId(value) {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/* ══════════════════════════════════════════════════════════════════════════
 * 4. DISPLAY FORMATTERS
 *
 * The mock stored these already-formatted, and the components render them
 * verbatim (`{movie.duration}`, `{movie.rating}`), so the formatting has to
 * happen here rather than in JSX.
 * ════════════════════════════════════════════════════════════════════════ */

/** 180 → "3h 00m" (the mock's exact format). */
function formatDuration(minutes) {
  const total = Number(minutes);
  if (!Number.isFinite(total) || total <= 0) return '—';
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

/** 8.6 → "8.6". The UI prints `movie.rating` raw, mock produced toFixed(1). */
function formatRating(rating) {
  const n = Number(rating);
  return Number.isFinite(n) ? n.toFixed(1) : '—';
}

/** ISO timestamp → "08:00 PM" in the viewer's locale/timezone. */
function formatShowTime(startsAt) {
  const d = new Date(startsAt);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
}

function formatReleaseDate(isoDate) {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return 'Coming Soon';
  return d.toLocaleDateString(undefined, { month: 'short', day: '2-digit', year: 'numeric' });
}

/**
 * MovieCard/MovieDetails render a "release" caption whose text depends on the
 * category bucket, exactly as the mock hardcoded it per movie.
 */
function releaseLabelFor(category, releaseDate) {
  switch (category) {
    case 'NOW_SHOWING':
      return 'In Cinemas Now';
    case 'UPCOMING':
      return `Releasing ${formatReleaseDate(releaseDate)}`;
    case 'MUST_WATCH':
      return 'Must Watch Vault';
    case 'TIMELESS_CLASSIC':
      return 'Timeless Classic';
    default:
      return 'In Cinema Vault';
  }
}

/**
 * Screen-format badge ("IMAX 3D", "Dolby Atmos", …).
 *
 * DESIGN NOTE: the backend has no `format` column — a show only knows its
 * screen and theater. Shows.jsx, MovieDetails.jsx and MovieCard.jsx all render
 * `show.format`, so a label has to be derived. The rule is:
 *
 *   1. if the screen or theater name already names a format, use it;
 *   2. otherwise hash the *screen identity* (theater + screen name) into a
 *      fixed list.
 *
 * Hashing the screen rather than the show means every showtime in "Audi 1"
 * carries the same badge for the life of the deployment — a screen does not
 * change its projector between screenings, and a per-show random label would
 * visibly flicker between renders.
 */
const FORMAT_LABELS = ['IMAX 3D', 'Dolby Atmos', '4DX 3D', '2D Digital', 'IMAX Laser'];

function deriveScreenFormat(show) {
  const screenName = show?.screen?.name ?? '';
  const theaterName = show?.theater?.name ?? '';
  const haystack = `${theaterName} ${screenName}`.toUpperCase();

  if (haystack.includes('IMAX')) return 'IMAX Laser';
  if (haystack.includes('4DX')) return '4DX 3D';
  if (haystack.includes('ATMOS') || haystack.includes('DOLBY')) return 'Dolby Atmos';

  const identity = `${theaterName}|${screenName}`;
  let hash = 0;
  for (let i = 0; i < identity.length; i += 1) {
    hash = (hash * 31 + identity.charCodeAt(i)) >>> 0;
  }
  return FORMAT_LABELS[hash % FORMAT_LABELS.length];
}

/**
 * `seat_type` → the mock's tier vocabulary. Seat.jsx and the checkout summary
 * print `seat.tier` and price directly, and the mock's tiers were VIP/Premium/
 * Standard, so the backend's regular/premium/recliner are remapped here.
 */
const SEAT_TIER_BY_TYPE = {
  premium: 'VIP',
  recliner: 'Premium',
  regular: 'Standard',
};

/* ══════════════════════════════════════════════════════════════════════════
 * 5. CLIENT-SIDE REDIS TELEMETRY
 *
 * The Redis drawer used to read the mock's fake key-space. There is no eighth
 * "GET /api/redis/stats" endpoint and there must not be one, so the drawer is
 * now fed from information the seven real endpoints already return:
 *
 *   hits/misses  ← `meta.cached` on API #1, #2 and #7 responses
 *   locks        ← `lock_id` / `expires_at` / `ttl_seconds` from API #3, plus
 *                  `summary.locked` from API #2 (holds owned by OTHER sessions,
 *                  which this browser can otherwise not see)
 *   cache keys   ← reconstructed with the backend's own key names from
 *                  `src/utils/cache.js` so the drawer shows the real key-space
 *                  layout (`cache:catalog:movies-shows`, `lock:show:1:seat:9`…)
 *
 * `getRedisStats()` and `purgeRedisCache()` stay SYNCHRONOUS because callers
 * (BookingContext, RedisMonitorDrawer) invoke them without `await`.
 * ════════════════════════════════════════════════════════════════════════ */

const telemetry = {
  stats: { hits: 0, misses: 0 },
  /** key -> { key, value, expiresAt|null, isLock, createdAt } */
  entries: new Map(),
  /** showId(string) -> last observed `summary.locked` from API #2. */
  observedLocks: new Map(),
  /**
   * Purge is a VIEW reset, not a server-side FLUSHALL — the client cannot and
   * must not flush the backend's Redis. Entries older than this stamp are
   * hidden; anything observed afterwards reappears because it is genuinely live.
   */
  purgedAt: 0,
};

function recordTelemetryKey(key, value, { ttlSeconds = null, isLock = false } = {}) {
  telemetry.entries.set(key, {
    key,
    value: String(value),
    expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : null,
    isLock,
    createdAt: Date.now(),
  });
}

function forgetTelemetryKey(key) {
  telemetry.entries.delete(key);
}

/**
 * Every enveloped response carries `meta.cached`; that boolean is the only
 * honest hit/miss signal available to a browser, so it drives the counters.
 */
function recordCacheMeta(meta, { key, snippet, ttlSeconds = null }) {
  const isHit = Boolean(meta?.cached);
  if (isHit) telemetry.stats.hits += 1;
  else telemetry.stats.misses += 1;

  recordTelemetryKey(key, `${isHit ? 'HIT' : 'MISS'} · ${snippet}`, { ttlSeconds });
  return isHit;
}

/** Live hold count without double counting: our own holds also show up in `summary.locked`. */
function liveLockCount() {
  const now = Date.now();
  const perShow = new Map();

  for (const lock of lockRegistry.values()) {
    if (lock.expiresAt <= now) continue;
    perShow.set(lock.showId, (perShow.get(lock.showId) ?? 0) + lock.showSeatIds.length);
  }
  for (const [showId, observed] of telemetry.observedLocks) {
    perShow.set(showId, Math.max(perShow.get(showId) ?? 0, observed));
  }

  let total = 0;
  for (const count of perShow.values()) total += count;
  return total;
}

/* ══════════════════════════════════════════════════════════════════════════
 * 6. EVENT BUS + SOCKET.IO
 *
 * `subscribeToEvents(cb)` must stay synchronous and return an unsubscribe
 * function (BookingContext calls it inside a `useEffect` and returns the
 * result). The socket is therefore connected lazily and the callbacks are held
 * in a local list that also receives locally synthesised events (lock acquired,
 * lock expired, cache purged) which have no server-side counterpart.
 * ════════════════════════════════════════════════════════════════════════ */

const eventSubscribers = [];

function notifySubscribers(event) {
  for (const cb of [...eventSubscribers]) {
    try {
      cb(event);
    } catch (err) {
      console.error('[api] event subscriber threw:', err);
    }
  }
}

let socket = null;
/** Dedupe keys of server events already delivered to subscribers (see `eventIdentity`). */
const seenEventIds = new Set();

/**
 * Seat labels out of an event payload. The booking/cancellation publishes carry
 * `seats: [{ show_seat_id, label, … }]`, while API #6's replay adds a flattened
 * `seat_labels`. Both are accepted so either producer renders the same toast.
 */
function labelsFromEventPayload(payload = {}) {
  if (Array.isArray(payload.seat_labels)) return payload.seat_labels;
  if (Array.isArray(payload.seats)) return payload.seats.map((s) => s?.label).filter(Boolean);
  return [];
}

/**
 * Dedupe key for a server event.
 *
 * NOT `evt.eventId`. A booking is announced TWICE by design: `createBooking`
 * publishes `booking.confirmed` itself, and `bookTickets` then replays it
 * through API #6 so a client that missed the live push still gets it. The
 * backend stamps a fresh `eventId` on every publish (`publishBookingEvent` in
 * `event.service.js`), so keying on the envelope id deduped nothing and every
 * booking raised two identical toasts.
 *
 * The stable identity is "this kind of event, for this booking". `eventId` is
 * only the fallback for a payload that carries no booking id at all.
 */
function eventIdentity(kind, evt, payload) {
  const bookingId = payload?.booking_id ?? evt?.bookingId;
  return bookingId === null || bookingId === undefined
    ? `${kind}:event:${evt?.eventId}`
    : `${kind}:booking:${bookingId}`;
}

function isDuplicateEvent(identity) {
  if (!identity) return false;
  if (seenEventIds.has(identity)) return true;
  seenEventIds.add(identity);
  if (seenEventIds.size > 200) seenEventIds.delete(seenEventIds.values().next().value);
  return false;
}

function ensureSocket() {
  if (socket) return socket;

  socket = io(SOCKET_URL, {
    // Same-origin (proxy) mode still needs an explicit path so the Vite ws
    // proxy in vite.config.js can match it.
    path: '/socket.io',
    transports: ['websocket', 'polling'],
    reconnection: true,
  });

  socket.on('connect', () => {
    // The demo has exactly two switchable sessions (Navbar's <select>), and the
    // subscriber is registered once for the app's lifetime — before any user is
    // known. Joining both rooms keeps the toast stream working across a user
    // switch without re-wiring the socket.
    socket.emit('subscribe:user', toBackendUserId('user_101'));
    socket.emit('subscribe:user', toBackendUserId('user_102'));
    for (const showId of subscribedShowRooms) socket.emit('subscribe:show', showId);
  });

  socket.on('booking:confirmed', (evt) => {
    const payload = evt?.payload ?? {};
    if (isDuplicateEvent(eventIdentity('confirmed', evt, payload))) return;
    const labels = labelsFromEventPayload(payload);
    markLocalBookingStatus(payload.booking_id ?? evt?.bookingId, 'CONFIRMED');
    notifySubscribers({
      type: 'BOOKING_CONFIRMED_EVENT',
      bookingId: payload.reference ?? evt?.bookingId,
      userId: toUiUserId(evt?.userId ?? payload.user_id),
      movieTitle: payload.movie_title ?? 'your movie',
      seats: labels,
      message: `🎉 Real-Time Event: Booking #${payload.reference ?? evt?.bookingId} Confirmed for ${
        payload.movie_title ?? 'your movie'
      } (${labels.join(', ')})!`,
      timestamp: evt?.emittedAt ?? new Date().toISOString(),
    });
  });

  socket.on('booking:cancelled', (evt) => {
    const payload = evt?.payload ?? {};
    if (isDuplicateEvent(eventIdentity('cancelled', evt, payload))) return;
    const labels = labelsFromEventPayload(payload);
    markLocalBookingStatus(payload.booking_id ?? evt?.bookingId, 'CANCELLED');
    notifySubscribers({
      type: 'BOOKING_CANCELLED_EVENT',
      bookingId: payload.reference ?? evt?.bookingId,
      userId: toUiUserId(evt?.userId ?? payload.user_id),
      seatsReleased: labels,
      message: `Booking #${payload.reference ?? evt?.bookingId} cancelled. Seats ${labels.join(', ')} released!`,
      timestamp: evt?.emittedAt ?? new Date().toISOString(),
    });
  });

  socket.on('seats:updated', (evt) => {
    // No mock event corresponds to this, so nothing is pushed to the UI. It is
    // still useful: it invalidates the label index so the next seat fetch
    // rebuilds its label -> show_seat_id map from fresh data.
    const showId = String(evt?.show_id ?? '');
    if (showId) seatIndexByShow.delete(showId);
  });

  return socket;
}

/** Show rooms we want to be in; replayed after every reconnect. */
const subscribedShowRooms = new Set();

function joinShowRoom(showId) {
  if (!showId) return;
  subscribedShowRooms.add(showId);
  const s = ensureSocket();
  if (s.connected) s.emit('subscribe:show', showId);
}

/* ══════════════════════════════════════════════════════════════════════════
 * 7. SEAT HOLDS (API #3) — LOCK REGISTRY
 *
 * `POST /api/bookings` REQUIRES the `lock_id` returned by `POST /api/seats/lock`,
 * but the UI's `bookTickets(userId, showId, seatIds)` signature has no room for
 * it: SeatSelection locks the seats, then navigates to /booking, which only
 * carries `?show=&seats=` in the URL. The lock therefore has to survive that
 * navigation here, keyed by show + session user.
 * ════════════════════════════════════════════════════════════════════════ */

/** `${showId}::${uiUserId}` -> { lockId, showId, uiUserId, labels, showSeatIds, expiresAt, ttlSeconds } */
const lockRegistry = new Map();

const lockKeyFor = (showId, uiUserId) => `${showId}::${uiUserId}`;

/**
 * Expiry sweep. Holds live in Redis under a TTL: when it lapses the seats are
 * released server-side with no notification, so the client mirrors the same
 * deadline to drop the stale `lock_id` and warn the user (the mock's
 * REDIS_LOCK_EXPIRED toast).
 */
function sweepExpiredLocks() {
  const now = Date.now();
  for (const [registryKey, lock] of lockRegistry) {
    if (lock.expiresAt > now) continue;
    lockRegistry.delete(registryKey);

    for (const showSeatId of lock.showSeatIds) {
      forgetTelemetryKey(`lock:show:${lock.showId}:seat:${showSeatId}`);
    }
    forgetTelemetryKey(`lockgroup:${lock.lockId}`);

    notifySubscribers({
      type: 'REDIS_LOCK_EXPIRED',
      message: `Redis key lockgroup:${lock.lockId} expired! Seats ${lock.labels.join(', ')} unlocked.`,
      timestamp: new Date().toISOString(),
    });
  }
}

setInterval(sweepExpiredLocks, 1000);

/* ══════════════════════════════════════════════════════════════════════════
 * 8. LOCAL BOOKING JOURNAL
 *
 * ⚠️ LIMITATION, BY DESIGN. The assignment caps the backend at seven endpoints
 * and none of them is "list my bookings" — the backend can create, cancel and
 * re-announce a booking, but never enumerate them. `getUserBookings()` must
 * still return a bare array (MyBookings.jsx and Navbar.jsx consume it directly),
 * so this browser journals the bookings IT created into localStorage and keeps
 * their status in sync via API #5 and the `booking:cancelled` socket event.
 *
 * Consequences to be aware of:
 *   - bookings made in another browser/device/incognito window are invisible;
 *   - clearing site data loses the ticket list (the booking itself survives in
 *     Postgres and its reference is still valid at the counter);
 *   - a cancellation performed elsewhere is only reflected if this tab is open
 *     and receives the socket event.
 * ════════════════════════════════════════════════════════════════════════ */

const BOOKINGS_STORAGE_KEY = 'silverscreen.bookings.v1';

function readJournal() {
  try {
    const raw = window.localStorage.getItem(BOOKINGS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeJournal(bookings) {
  try {
    window.localStorage.setItem(BOOKINGS_STORAGE_KEY, JSON.stringify(bookings));
  } catch (err) {
    console.warn('[api] could not persist bookings journal:', err?.message);
  }
}

function addToJournal(booking) {
  const bookings = readJournal().filter((b) => b.backendId !== booking.backendId);
  bookings.unshift(booking);
  writeJournal(bookings);
}

function markLocalBookingStatus(backendId, status, extra = {}) {
  if (backendId === null || backendId === undefined) return;
  const bookings = readJournal();
  let touched = false;
  for (const booking of bookings) {
    if (String(booking.backendId) !== String(backendId)) continue;
    if (booking.status !== status) touched = true;
    booking.status = status;
    Object.assign(booking, extra);
  }
  if (touched) writeJournal(bookings);
}

function findJournalEntry(idOrReference) {
  const needle = String(idOrReference);
  return readJournal().find((b) => String(b.id) === needle || String(b.backendId) === needle) ?? null;
}

/* ══════════════════════════════════════════════════════════════════════════
 * 9. CATALOG ADAPTERS (API #1)
 * ════════════════════════════════════════════════════════════════════════ */

/**
 * `movie.category` is authoritative when the backend supplies it. Until it
 * ships, the bucket is inferred so the Home page's four sections are never
 * empty: anything with upcoming shows is playing now, anything with a future
 * release date is upcoming, everything else lands in the vault.
 */
function categoryFor(raw) {
  if (raw.category) return raw.category;
  if (Array.isArray(raw.shows) && raw.shows.length > 0) return 'NOW_SHOWING';
  const release = new Date(raw.release_date);
  if (!Number.isNaN(release.getTime()) && release.getTime() > Date.now()) return 'UPCOMING';
  return 'MUST_WATCH';
}

function mapShow(rawShow) {
  return {
    // STRING: Shows.jsx navigates to `/seats?show=${show.id}` and SeatSelection
    // reads it back out of the query string.
    id: String(rawShow.id),
    time: formatShowTime(rawShow.starts_at),
    format: deriveScreenFormat(rawShow),
    screen: rawShow.screen?.name ?? 'Screen',
    price: Math.round(Number(rawShow.base_price) || 0),

    // Extra fields the mock never had. Harmless to the UI (nothing iterates the
    // keys), and needed internally for booking records and telemetry.
    startsAt: rawShow.starts_at,
    theater: rawShow.theater?.name ?? '',
    city: rawShow.theater?.city ?? '',
    availableSeats: rawShow.available_seats,
    totalSeats: rawShow.total_seats,
    bookingStatus: rawShow.booking_status,
  };
}

function mapMovie(rawMovie) {
  const genres = Array.isArray(rawMovie.genres) ? rawMovie.genres : [];
  const category = categoryFor(rawMovie);

  return {
    // STRING: `/shows?movie=<id>` and `/movie/:movieId` compare with `===`
    // against the raw route value, which is always a string.
    id: String(rawMovie.id),
    title: rawMovie.title,
    // STRING: rendered raw as `{movie.rating}`.
    rating: formatRating(rawMovie.rating),
    // "A / B / C": MovieDetails does `movie.genre.split("/")[0].trim()`.
    genre: genres.join(' / ') || 'Cinema',
    duration: formatDuration(rawMovie.duration_min),
    director: rawMovie.director || 'SilverScreen Studios',
    status: category,
    releaseDate: releaseLabelFor(category, rawMovie.release_date),
    isBookable: category === 'NOW_SHOWING',
    // The backend has one image per movie; the mock used the same URL for both.
    banner: rawMovie.poster_url,
    poster: rawMovie.poster_url,
    cast: Array.isArray(rawMovie.cast) ? rawMovie.cast : [],
    description: rawMovie.description ?? '',
    shows: Array.isArray(rawMovie.shows) ? rawMovie.shows.map(mapShow) : [],

    // Extras, unused by the current UI.
    language: rawMovie.language,
    showCount: rawMovie.show_count,
    totalAvailableSeats: rawMovie.total_available_seats,
  };
}

/**
 * Catalog snapshot.
 *
 * Several methods need the whole catalog (movie details, related titles, the
 * movie behind a recommendation, the show behind a booking). Refetching API #1
 * for each of them would hammer the endpoint, so one in-flight promise is
 * shared and the mapped result is reused for a short window. The backend's own
 * Redis cache is still the source of truth for freshness — this only collapses
 * duplicate calls made within the same page render.
 */
const catalogSnapshot = { movies: [], fetchedAt: 0, cacheHit: false, inFlight: null };

async function loadCatalog({ force = false } = {}) {
  const isFresh = Date.now() - catalogSnapshot.fetchedAt < CATALOG_SNAPSHOT_TTL_MS;
  if (!force && isFresh && catalogSnapshot.movies.length > 0) return catalogSnapshot;
  if (catalogSnapshot.inFlight) return catalogSnapshot.inFlight;

  catalogSnapshot.inFlight = (async () => {
    try {
      const body = await request({ method: 'get', url: '/movies' });
      const movies = Array.isArray(body.data) ? body.data.map(mapMovie) : [];

      catalogSnapshot.cacheHit = recordCacheMeta(body.meta, {
        key: 'cache:catalog:movies-shows',
        snippet: `${movies.length} movies · ${body.meta?.count ?? movies.length} after filters`,
      });
      catalogSnapshot.movies = movies;
      catalogSnapshot.fetchedAt = Date.now();
      return catalogSnapshot;
    } finally {
      catalogSnapshot.inFlight = null;
    }
  })();

  return catalogSnapshot.inFlight;
}

/** Remaining life of the CLIENT snapshot — API #1's meta does not publish the server TTL. */
function catalogTtlRemaining() {
  const remaining = CATALOG_SNAPSHOT_TTL_MS - (Date.now() - catalogSnapshot.fetchedAt);
  return Math.max(0, Math.round(remaining / 1000));
}

/**
 * `/seats?show=…` and `/booking?show=…` default to the mock's old `"s101"` when
 * the param is missing, which is not a backend id. Rather than 404, fall back to
 * the first bookable showtime in the catalog so a bare URL still renders.
 */
async function resolveShowId(showId) {
  const numeric = toNumericId(showId);
  if (numeric) return numeric;

  const { movies } = await loadCatalog();
  for (const movie of movies) {
    if (movie.shows.length > 0) return toNumericId(movie.shows[0].id);
  }
  return null;
}

/* ══════════════════════════════════════════════════════════════════════════
 * 10. SEAT MAP ADAPTERS (API #2)
 *
 * `seat_ids` in API #3 and #4 are `show_seats.id` — the per-show seat instance,
 * NOT the physical `seats.id`. The UI only ever speaks in labels ("A4"), so the
 * mapping is captured here on every seat fetch and consulted before every lock
 * or booking call. Sending the wrong id would lock the same chair across
 * unrelated screenings.
 * ════════════════════════════════════════════════════════════════════════ */

/** showId(string) -> { byLabel: Map<label, showSeatId>, byShowSeatId: Map<id, label>, show } */
const seatIndexByShow = new Map();

/** Sentinel owner for a hold this browser did not take, so Seat.jsx paints it red. */
const FOREIGN_LOCK_OWNER = 'another_session';

function ownedLabelsForShow(showId) {
  const owned = new Map(); // label -> uiUserId
  const now = Date.now();
  for (const lock of lockRegistry.values()) {
    if (lock.showId !== String(showId) || lock.expiresAt <= now) continue;
    for (const label of lock.labels) owned.set(label, lock.uiUserId);
  }
  return owned;
}

function emptySeatResult(showId, message) {
  return {
    showId,
    seats: [],
    source: 'UNAVAILABLE',
    cacheHit: false,
    summary: { total: 0, available: 0, locked: 0, booked: 0 },
    error: message,
  };
}

/* ══════════════════════════════════════════════════════════════════════════
 * 11. RECOMMENDATION ADAPTERS (API #7)
 * ════════════════════════════════════════════════════════════════════════ */

const SIGNAL_TAGS = {
  collaborative: 'Crowd Favorite',
  genre: 'Matches Your Taste',
  trend: 'Trending #1 Today',
  rating: 'Critically Acclaimed',
};

/**
 * The mock's `aiTag` was a hand-written blurb. The backend instead exposes four
 * weighted signals with a `contribution` each, so the tag is derived from
 * whichever signal actually drove the score — the label then always explains
 * the ranking rather than decorating it.
 */
function dominantSignal(signals = {}) {
  let bestKey = 'rating';
  let bestValue = -Infinity;
  for (const [key, signal] of Object.entries(signals)) {
    const value = Number(signal?.contribution ?? signal?.normalised ?? 0);
    if (value > bestValue) {
      bestValue = value;
      bestKey = key;
    }
  }
  return bestKey;
}

/** Used when the LLM re-ranker is off (the default) and `reason` comes back null. */
function fallbackReason(rec, signalKey) {
  const signals = rec.signals ?? {};
  switch (signalKey) {
    case 'collaborative':
      return `${signals.collaborative?.peer_count ?? 0} moviegoers with booking history like yours also booked this.`;
    case 'genre': {
      const matched = signals.genre?.matched_genres ?? [];
      return matched.length
        ? `Matches your taste for ${matched.join(', ')} based on what you have booked before.`
        : 'Matches the genres you book most often.';
    }
    case 'trend':
      return `High recent booking volume — trend score ${Math.round(signals.trend?.trend_score ?? 0)} across SilverScreen theaters.`;
    default:
      return `Rated ${formatRating(rec.rating)} by audiences, one of the highest in the current catalog.`;
  }
}

/** A recommendation whose movie is not in the catalog snapshot still has to render. */
function movieFromRecommendation(rec) {
  return mapMovie({
    id: rec.movie_id,
    title: rec.title,
    description: rec.description,
    genres: rec.genres,
    language: rec.language,
    duration_min: null,
    rating: rec.rating,
    poster_url: rec.poster_url,
    release_date: null,
    shows: [],
  });
}

/* ══════════════════════════════════════════════════════════════════════════
 * 12. PUBLIC API — shapes identical to the former mock
 * ════════════════════════════════════════════════════════════════════════ */

export const apiService = {
  /**
   * API #1 — catalog. Search, category filtering and sorting stay CLIENT-side
   * (as in the mock) because the UI's `categorized` buckets must always show the
   * full catalog even while a search is narrowing `data`, and the backend's
   * filters are city/language/genre/date rather than free text.
   */
  async getMoviesAndShows(query = '', category = 'ALL', sortBy = 'rating') {
    let movies = [];
    let cacheHit = false;
    let error = null;

    try {
      const snapshot = await loadCatalog();
      movies = snapshot.movies;
      cacheHit = snapshot.cacheHit;
    } catch (err) {
      error = err.message;
      console.error('[api] getMoviesAndShows failed:', err.code, err.message);
    }

    const categorized = {
      nowShowing: movies.filter((m) => m.status === 'NOW_SHOWING'),
      upcoming: movies.filter((m) => m.status === 'UPCOMING'),
      mustWatch: movies.filter((m) => m.status === 'MUST_WATCH'),
      timelessClassics: movies.filter((m) => m.status === 'TIMELESS_CLASSIC'),
      // The backend has no TOP_RATED category. Home.jsx only uses this bucket as
      // the hero-carousel fallback when nothing is showing, so it is filled with
      // the highest-rated titles instead of being left permanently empty.
      topRated: [...movies].sort((a, b) => Number(b.rating) - Number(a.rating)).slice(0, 8),
    };

    let result = [...movies];

    const q = query.trim().toLowerCase();
    if (q !== '') {
      result = result.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.genre.toLowerCase().includes(q) ||
          m.director.toLowerCase().includes(q),
      );
    }

    // Case-insensitive on purpose: Navbar.jsx passes "All" while Home.jsx passes
    // "ALL". Under the mock's exact `!==` comparison "All" matched no movie's
    // status and the search dropdown always came back empty. Comparing
    // case-insensitively fixes that without touching the component.
    const wantedCategory = String(category ?? 'ALL').toUpperCase();
    if (wantedCategory !== 'ALL') {
      result = result.filter((m) => m.status.toUpperCase() === wantedCategory);
    }

    if (sortBy === 'rating') {
      result.sort((a, b) => Number(b.rating) - Number(a.rating));
    } else if (sortBy === 'title') {
      result.sort((a, b) => a.title.localeCompare(b.title));
    }

    return {
      data: result,
      categorized,
      totalCount: movies.length,
      filteredCount: result.length,
      source: cacheHit ? 'REDIS_CACHE' : 'DATABASE',
      cacheHit,
      ttlRemaining: catalogTtlRemaining(),
      ...(error ? { error } : {}),
    };
  },

  /**
   * Movie details. Derived from the same catalog payload rather than a dedicated
   * endpoint — adding one would be an eighth API.
   */
  async getMovieDetails(movieId) {
    try {
      const { movies } = await loadCatalog();
      if (movies.length === 0) return { movie: null, related: [] };

      const movie = movies.find((m) => m.id === String(movieId)) ?? movies[0];
      const primaryGenre = movie.genre.split('/')[0].trim();
      const related = movies
        .filter((m) => m.id !== movie.id && m.genre.includes(primaryGenre))
        .slice(0, 4);

      return { movie, related };
    } catch (err) {
      console.error('[api] getMovieDetails failed:', err.code, err.message);
      return { movie: null, related: [] };
    }
  },

  /**
   * API #2 — seat map. Flattens the backend's `rows[]` grouping into the flat
   * array the seat grid iterates, and records the label -> show_seat_id index
   * that every subsequent lock/booking call depends on.
   */
  async getAvailableSeats(showId) {
    const numericShowId = await resolveShowId(showId);
    if (!numericShowId) return emptySeatResult(showId, 'No bookable show could be resolved.');

    try {
      const body = await request({ method: 'get', url: `/shows/${numericShowId}/seats` });
      const data = body.data ?? {};
      const rows = Array.isArray(data.rows) ? data.rows : [];

      const byLabel = new Map();
      const byShowSeatId = new Map();
      const ownedLabels = ownedLabelsForShow(showId);

      const seats = [];
      for (const row of rows) {
        for (const seat of row.seats ?? []) {
          byLabel.set(seat.label, seat.show_seat_id);
          byShowSeatId.set(seat.show_seat_id, seat.label);

          seats.push({
            // `id` is the LABEL, not a database id: the whole UI (selection
            // state, `?seats=A4,A5`, the ticket pass) is keyed by label.
            id: seat.label,
            row: seat.row,
            number: seat.seat_number,
            tier: SEAT_TIER_BY_TYPE[seat.seat_type] ?? 'Standard',
            price: Math.round(Number(seat.price) || 0),
            status: seat.status,
            // The backend deliberately does not disclose WHO holds a lock. Seat.jsx
            // needs an owner to distinguish "mine" (green) from "someone else's"
            // (red), so our own registry answers for our holds and everything else
            // gets a sentinel owner.
            lockedBy:
              seat.status === 'locked' ? (ownedLabels.get(seat.label) ?? FOREIGN_LOCK_OWNER) : null,
            showSeatId: seat.show_seat_id,
          });
        }
      }

      seatIndexByShow.set(String(showId), { byLabel, byShowSeatId, show: data.show ?? null });
      telemetry.observedLocks.set(String(showId), Number(data.summary?.locked ?? 0));
      joinShowRoom(numericShowId);

      const cacheHit = recordCacheMeta(body.meta, {
        key: `cache:show:${numericShowId}:seats`,
        snippet: `${data.summary?.available ?? 0} free / ${data.summary?.total ?? 0} seats`,
      });

      return {
        showId,
        seats,
        source: cacheHit ? 'REDIS_CACHE' : 'DATABASE',
        cacheHit,
        summary: data.summary ?? { total: 0, available: 0, locked: 0, booked: 0 },
        show: data.show ?? null,
      };
    } catch (err) {
      console.error('[api] getAvailableSeats failed:', err.code, err.message);
      return emptySeatResult(showId, err.message);
    }
  },

  /**
   * API #3 — acquire seat holds.
   *
   * `ttlSeconds` is accepted for signature compatibility but NOT sent: the hold
   * lifetime is a server-side policy (`LOCK_TTL_SECONDS`) and the backend does
   * not take it from the client. The real TTL comes back in the response and is
   * what the UI's countdown uses.
   */
  async lockSeats(showId, seatIds = [], userId = 'user_101', ttlSeconds = 600) {
    const numericShowId = await resolveShowId(showId);
    if (!numericShowId) {
      return {
        success: false,
        statusCode: 400,
        error: 'SHOW_NOT_FOUND',
        message: `Could not resolve show ${showId}.`,
        conflictDetails: { seatId: seatIds[0], reason: 'SHOW_NOT_FOUND' },
      };
    }

    // The label index is populated by getAvailableSeats; a deep link straight to
    // checkout may not have it yet, so fetch the seat map first.
    if (!seatIndexByShow.has(String(showId))) {
      await apiService.getAvailableSeats(showId);
    }
    const index = seatIndexByShow.get(String(showId));

    const showSeatIds = [];
    for (const label of seatIds) {
      const showSeatId = index?.byLabel.get(label);
      if (!showSeatId) {
        return {
          success: false,
          statusCode: 409,
          error: 'SEAT_NOT_FOUND',
          message: `Seat ${label} is not part of this show's seat map anymore. Refresh and try again.`,
          conflictDetails: { seatId: label, reason: 'SEAT_NOT_IN_SHOW' },
        };
      }
      showSeatIds.push(showSeatId);
    }

    try {
      const body = await request({
        method: 'post',
        url: '/seats/lock',
        data: {
          show_id: numericShowId,
          // show_seats.id values — never seats.id.
          seat_ids: showSeatIds,
          user_id: toBackendUserId(userId),
        },
      });

      const data = body.data ?? {};
      const expiresAtMs = new Date(data.expires_at).getTime();
      const realTtl = Number(data.ttl_seconds) || ttlSeconds;
      const labels = (data.seats ?? []).map((s) => s.label);

      lockRegistry.set(lockKeyFor(String(showId), userId), {
        lockId: data.lock_id,
        showId: String(showId),
        numericShowId,
        uiUserId: userId,
        labels: labels.length ? labels : [...seatIds],
        showSeatIds,
        expiresAt: Number.isFinite(expiresAtMs) ? expiresAtMs : Date.now() + realTtl * 1000,
        ttlSeconds: realTtl,
      });

      // Mirror the backend's own Redis key names into the drawer.
      recordTelemetryKey(
        `lockgroup:${data.lock_id}`,
        JSON.stringify({ showId: numericShowId, userId: toBackendUserId(userId), showSeatIds }),
        { ttlSeconds: realTtl, isLock: true },
      );
      for (const showSeatId of showSeatIds) {
        recordTelemetryKey(`lock:show:${numericShowId}:seat:${showSeatId}`, data.lock_id, {
          ttlSeconds: realTtl,
          isLock: true,
        });
      }

      notifySubscribers({
        type: 'REDIS_LOCK_ACQUIRED',
        message: `Redis SETNX Lock Acquired: ${(labels.length ? labels : seatIds).join(', ')} locked by ${userId} (TTL: ${realTtl}s)`,
        userId,
        showId: String(showId),
        seatIds,
        timestamp: new Date().toISOString(),
      });

      return {
        success: true,
        statusCode: 201,
        message: `Successfully locked ${showSeatIds.length} seats in Redis!`,
        userId,
        showId: String(showId),
        lockedSeatIds: [...seatIds],
        ttlSeconds: realTtl,
        expiresAt: Number.isFinite(expiresAtMs) ? expiresAtMs : Date.now() + realTtl * 1000,
        lockId: data.lock_id,
        provisionalTotal: data.provisional_total,
        locks: showSeatIds.map((showSeatId, i) => ({
          lockKey: `lock:show:${numericShowId}:seat:${showSeatId}`,
          seatId: seatIds[i],
          ttlSeconds: realTtl,
        })),
      };
    } catch (err) {
      // 409 (held by someone else) / 410 (show started) / 404 (unknown seats)
      // are all folded into the mock's conflict shape, which BookingContext
      // surfaces as the "Concurrency Lock Conflict (409)" toast.
      const conflictedShowSeatIds = err.details?.seat_ids ?? [];
      const conflictedLabels = conflictedShowSeatIds
        .map((id) => index?.byShowSeatId.get(id))
        .filter(Boolean);

      return {
        success: false,
        statusCode: err.status || 409,
        error: err.code || 'CONCURRENCY_LOCK_CONFLICT',
        message: err.message,
        conflictDetails: {
          seatId: conflictedLabels[0] ?? seatIds[0],
          seatIds: conflictedLabels.length ? conflictedLabels : [...seatIds],
          lockedBy: FOREIGN_LOCK_OWNER,
          reason: err.code,
          details: err.details,
        },
      };
    }
  },

  /**
   * API #4 — book. Sends the `lock_id` retained by `lockSeats`; without a live
   * hold the backend rejects the request, so a missing registry entry is
   * reported with the mock's lock-validation failure shape rather than a
   * pointless round trip.
   */
  async bookTickets(userId = 'user_101', showId, seatIds = []) {
    const hold = lockRegistry.get(lockKeyFor(String(showId), userId));
    const numericShowId = hold?.numericShowId ?? (await resolveShowId(showId));

    if (!hold || hold.expiresAt <= Date.now()) {
      return {
        success: false,
        statusCode: 400,
        error: 'INVALID_REDIS_LOCK',
        message: 'Booking failed: your Redis seat hold has expired. Please select and lock your seats again.',
        details: seatIds.map((seatId) => ({ seatId, reason: 'LOCK_EXPIRED_OR_NOT_FOUND' })),
      };
    }

    // Book exactly the seats we are holding: the backend requires the request
    // seats to match the hold exactly, and the URL's `?seats=` list can drift
    // from the hold if the user edited it by hand.
    const showSeatIds = hold.showSeatIds;

    try {
      const body = await request({
        method: 'post',
        url: '/bookings',
        data: {
          user_id: toBackendUserId(userId),
          show_id: numericShowId,
          seat_ids: showSeatIds,
          lock_id: hold.lockId,
        },
      });

      const data = body.data ?? {};
      const labels = (data.seats ?? []).map((s) => s.label);

      const booking = {
        // The human-facing reference ("MBS-…") is what the ticket pass and
        // MyBookings display, so it takes the `id` slot the mock used for
        // "BK-849102". The numeric id needed by APIs #5/#6 rides along.
        id: data.reference ?? String(data.id),
        backendId: data.id,
        userId,
        showId: String(showId),
        movieTitle: data.movie_title ?? '',
        showTime: formatShowTime(data.starts_at),
        screen: `${data.screen_name ?? 'Screen'} (${data.theater_name ?? ''})`.replace(' ()', ''),
        seats: labels.length ? labels : [...hold.labels],
        totalAmount: Math.round(Number(data.total_amount) || 0),
        bookingTime: data.created_at ?? new Date().toISOString(),
        status: data.status === 'confirmed' ? 'CONFIRMED' : String(data.status ?? '').toUpperCase(),
      };

      addToJournal(booking);

      // The hold is consumed by a successful booking (the backend releases it
      // after commit), so drop it and its telemetry keys immediately.
      lockRegistry.delete(lockKeyFor(String(showId), userId));
      forgetTelemetryKey(`lockgroup:${hold.lockId}`);
      for (const showSeatId of showSeatIds) {
        forgetTelemetryKey(`lock:show:${numericShowId}:seat:${showSeatId}`);
      }
      seatIndexByShow.delete(String(showId));

      // API #6 — re-announce the confirmation on the real-time bus. Fire and
      // forget: the booking is already durable and the socket event from the
      // booking itself may well have arrived first (duplicates are deduped by
      // event id in the socket handler).
      request({ method: 'post', url: `/bookings/${data.id}/confirmation-event` }).catch((err) =>
        console.warn('[api] confirmation-event replay failed:', err.code, err.message),
      );

      return {
        success: true,
        statusCode: 201,
        booking,
        message: 'Booking confirmed successfully and Redis locks released!',
      };
    } catch (err) {
      console.error('[api] bookTickets failed:', err.code, err.message);
      return {
        success: false,
        statusCode: err.status || 400,
        error: err.code || 'BOOKING_FAILED',
        message: err.message,
        details: err.details,
      };
    }
  },

  /**
   * API #5 — cancel. The UI passes the booking reference it rendered, so the
   * numeric id is looked up in the local journal first.
   */
  async cancelBooking(bookingId) {
    const entry = findJournalEntry(bookingId);
    const numericId = entry?.backendId ?? toNumericId(bookingId);

    if (!numericId) {
      return {
        success: false,
        error: 'BOOKING_NOT_FOUND',
        message: `No booking found with ID ${bookingId} in this browser's ticket wallet.`,
      };
    }

    try {
      const body = await request({ method: 'post', url: `/bookings/${numericId}/cancel` });
      const data = body.data ?? {};
      const labels = (data.booking?.seats ?? []).map((s) => s.label);
      const releasedSeats = labels.length ? labels : (entry?.seats ?? []);

      markLocalBookingStatus(numericId, 'CANCELLED', {
        refundAmount: data.refund_amount,
        refundPercent: data.refund_percent,
      });

      // Freed seats change the seat map, so drop the stale label index.
      if (entry?.showId) seatIndexByShow.delete(String(entry.showId));

      return {
        success: true,
        bookingId,
        status: 'CANCELLED',
        releasedSeats,
        refundAmount: data.refund_amount,
        refundPercent: data.refund_percent,
        message: `Booking #${bookingId} cancelled. Seats ${releasedSeats.join(', ')} released — refund ₹${
          data.refund_amount ?? 0
        } (${data.refund_percent ?? 0}%).`,
      };
    } catch (err) {
      // 422 = inside the no-refund window; 409 = already cancelled.
      console.error('[api] cancelBooking failed:', err.code, err.message);
      return { success: false, error: err.code, message: err.message, details: err.details };
    }
  },

  /**
   * Real-time events. Synchronous by contract (BookingContext returns the result
   * straight from a `useEffect`), so the Socket.IO connection is opened lazily
   * and the callback list is local.
   */
  subscribeToEvents(callback) {
    ensureSocket();
    eventSubscribers.push(callback);
    return () => {
      const idx = eventSubscribers.indexOf(callback);
      if (idx !== -1) eventSubscribers.splice(idx, 1);
    };
  },

  /** API #7 — AI recommendations. */
  async getAIRecommendations(userId = 'user_101') {
    const backendUserId = toBackendUserId(userId);
    const analyzedBookingsCount = readJournal().filter(
      (b) => b.userId === userId && b.status === 'CONFIRMED',
    ).length;

    try {
      const [body, { movies }] = await Promise.all([
        request({ method: 'get', url: `/recommendations/${backendUserId}`, params: { limit: 6 } }),
        loadCatalog().catch(() => ({ movies: [] })),
      ]);

      const data = body.data ?? {};
      const meta = body.meta ?? {};
      const byId = new Map(movies.map((m) => [m.id, m]));

      recordCacheMeta(meta, {
        key: `cache:recommendations:user:${backendUserId}`,
        snippet: `${data.count ?? 0} picks · ${data.strategy ?? 'hybrid'}`,
        ttlSeconds: meta.ttl_seconds ?? null,
      });

      const recommendations = (data.recommendations ?? []).map((rec) => {
        const signalKey = dominantSignal(rec.signals);
        return {
          // A FULL mapped movie: the card renders `movie.banner`, `movie.poster`,
          // `movie.genre`, `movie.rating` and links to `/shows?movie=<id>`.
          movie: byId.get(String(rec.movie_id)) ?? movieFromRecommendation(rec),
          matchPercentage: Math.round(Number(rec.score ?? 0) * 100),
          aiTag: SIGNAL_TAGS[signalKey] ?? 'Recommended For You',
          reason: rec.reason ?? fallbackReason(rec, signalKey),
          trendingCount: Math.round(Number(rec.signals?.trend?.trend_score ?? 0)),
        };
      });

      return {
        userId,
        analyzedBookingsCount,
        recommendations,
        // Surfaces the real state of the LLM re-ranker. With no ANTHROPIC_API_KEY
        // (the default) the backend still returns the algorithmic ranking and
        // reports why, which is what gets shown instead of a fake model version.
        aiModelVersion: meta.ai_enabled
          ? `Claude ${meta.ai_model}`
          : `SilverScreen-Hybrid (${meta.ai_fallback_reason ?? 'algorithmic'})`,
        strategy: data.strategy,
        weights: meta.weights,
      };
    } catch (err) {
      console.error('[api] getAIRecommendations failed:', err.code, err.message);
      return {
        userId,
        analyzedBookingsCount,
        recommendations: [],
        aiModelVersion: 'unavailable',
      };
    }
  },

  /**
   * Derived Redis telemetry — NOT a backend call (see section 5). Synchronous:
   * BookingContext and RedisMonitorDrawer call it without `await`.
   */
  getRedisStats() {
    const now = Date.now();
    const activeKeys = [];

    for (const entry of telemetry.entries.values()) {
      if (entry.createdAt < telemetry.purgedAt) continue;
      const ttlSeconds = entry.expiresAt ? Math.round((entry.expiresAt - now) / 1000) : 0;
      // An expired lock key is dropped by the 1s sweep; skip it in the meantime
      // so the drawer never shows a hold that is already gone.
      if (entry.isLock && entry.expiresAt && ttlSeconds <= 0) continue;

      activeKeys.push({
        key: entry.key,
        valueSnippet: entry.value.slice(0, 45) + (entry.value.length > 45 ? '...' : ''),
        ttlSeconds: Math.max(0, ttlSeconds),
        isLock: entry.isLock,
      });
    }

    // Holds taken by other sessions are only visible as a COUNT (API #2's
    // `summary.locked`), never as individual keys, so they get one aggregate row.
    for (const [showId, observed] of telemetry.observedLocks) {
      if (observed <= 0) continue;
      const ownHere = [...lockRegistry.values()]
        .filter((l) => l.showId === showId && l.expiresAt > now)
        .reduce((sum, l) => sum + l.showSeatIds.length, 0);
      const foreign = observed - ownHere;
      if (foreign <= 0) continue;

      activeKeys.push({
        key: `lock:show:${showId}:seat:* (other sessions)`,
        valueSnippet: `${foreign} seat(s) held by another user`,
        ttlSeconds: 0,
        isLock: true,
      });
    }

    return {
      stats: { hits: telemetry.stats.hits, misses: telemetry.stats.misses, locksCount: liveLockCount() },
      activeKeys,
    };
  },

  /**
   * Resets the CLIENT telemetry view. It cannot and must not flush the server's
   * Redis — no endpoint exists for that and adding one would be an eighth API.
   * Live holds this browser owns keep working (their `lock_id` is still valid
   * for checkout); they simply stop being listed until observed again.
   */
  purgeRedisCache() {
    telemetry.purgedAt = Date.now();
    telemetry.stats.hits = 0;
    telemetry.stats.misses = 0;
    telemetry.entries.clear();
    telemetry.observedLocks.clear();
    // Force API #1 to be re-fetched so the counters start from a real request.
    catalogSnapshot.fetchedAt = 0;

    notifySubscribers({
      type: 'REDIS_PURGED',
      message: 'Client Redis telemetry view reset. Server-side cache and locks are untouched.',
      timestamp: new Date().toISOString(),
    });

    return { success: true };
  },

  /**
   * Bookings made in THIS browser (see section 8). Returns a bare array — not an
   * envelope — because MyBookings.jsx and Navbar.jsx consume it directly.
   */
  async getUserBookings(userId = 'user_101') {
    return readJournal().filter((b) => b.userId === userId);
  },
};

export default apiService;
