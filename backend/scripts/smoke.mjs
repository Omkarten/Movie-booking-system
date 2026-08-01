/**
 * End-to-end smoke test for all 7 APIs. Requires the server to be running
 * (`npm run dev`) against a seeded database (`npm run db:seed`).
 *
 *   node scripts/smoke.mjs
 *
 * Walks the real booking lifecycle: browse -> seat map -> lock -> book ->
 * confirmation event -> cancel -> recommendations, asserting the state changes
 * that matter (seat flips to locked, then booked, then back to available) and
 * that the Socket.IO confirmation actually reaches a subscribed client.
 */
import { io as ioClient } from 'socket.io-client';

const BASE = process.env.SMOKE_BASE_URL ?? 'http://localhost:4000';
const USER_ID = Number(process.env.SMOKE_USER_ID ?? 1);

let passed = 0;
let failed = 0;

function check(label, condition, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`  ✓ ${label}`);
  } else {
    failed += 1;
    console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

async function api(method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* non-JSON error page */
  }
  return { status: res.status, body: json };
}

function heading(text) {
  console.log(`\n── ${text}`);
}

async function main() {
  console.log(`Smoke testing ${BASE} as user ${USER_ID}`);

  heading('health');
  const health = await api('GET', '/health');
  if (health.status !== 200) {
    console.error(`Server not reachable at ${BASE}. Start it with: npm run dev`);
    process.exit(1);
  }
  check('GET /health returns ok', health.body?.success === true);

  heading('API 1 — GET /api/movies');
  const first = await api('GET', '/api/movies');
  check('200 OK', first.status === 200, `got ${first.status}`);
  const movies = Array.isArray(first.body?.data) ? first.body.data : (first.body?.data?.movies ?? []);
  check('returns movies', movies.length > 0, `count=${movies.length}`);
  check('movies carry nested shows', movies.some((m) => (m.shows ?? []).length > 0));

  check('movies carry director/cast/category', movies.every(
    (m) => typeof m.director === 'string' && Array.isArray(m.cast) && typeof m.category === 'string',
  ), `sample=${JSON.stringify({ director: movies[0]?.director, cast: movies[0]?.cast, category: movies[0]?.category })}`);

  const second = await api('GET', '/api/movies');
  check('second call served from Redis cache', second.body?.meta?.cached === true,
    `meta=${JSON.stringify(second.body?.meta)}`);

  // The category filter runs in SQL against its own cache key, so it needs its
  // own round trip rather than riding on the unfiltered payload above.
  const classics = await api('GET', '/api/movies?category=TIMELESS_CLASSIC');
  const classicList = Array.isArray(classics.body?.data) ? classics.body.data : [];
  check('?category= filters the shelf', classics.status === 200 && classicList.length > 0
    && classicList.every((m) => m.category === 'TIMELESS_CLASSIC'),
    `status=${classics.status} count=${classicList.length}`);
  check('non-NOW_SHOWING shelves are not bookable', classicList.every((m) => (m.shows ?? []).length === 0));

  const upcoming = await api('GET', '/api/movies?category=NOW_SHOWING');
  const nowShowing = Array.isArray(upcoming.body?.data) ? upcoming.body.data : [];
  check('NOW_SHOWING shelf has showtimes', nowShowing.length > 0
    && nowShowing.every((m) => (m.shows ?? []).length > 0), `count=${nowShowing.length}`);

  const badShelf = await api('GET', '/api/movies?category=TOP_RATED');
  check('unknown category is rejected, not silently empty', badShelf.status === 400,
    `got ${badShelf.status}`);

  const showId = movies.flatMap((m) => m.shows ?? []).find((s) => Number(s.available_seats) > 3)?.id;
  if (!showId) {
    console.error('No show with spare seats found — run `npm run db:seed` first.');
    process.exit(1);
  }
  console.log(`  using show_id=${showId}`);

  heading('API 2 — GET /api/shows/:showId/seats');
  const seatsRes = await api('GET', `/api/shows/${showId}/seats`);
  check('200 OK', seatsRes.status === 200, `got ${seatsRes.status}`);
  const rows = seatsRes.body?.data?.rows ?? [];
  check('seat map grouped into rows', rows.length > 0);
  const available = rows.flatMap((r) => r.seats).filter((s) => s.status === 'available');
  check('has available seats', available.length >= 2, `available=${available.length}`);
  const missing = await api('GET', '/api/shows/99999999/seats');
  check('unknown show -> 404', missing.status === 404, `got ${missing.status}`);

  const seatIds = available.slice(0, 2).map((s) => s.show_seat_id);
  console.log(`  locking seat ids ${seatIds.join(', ')}`);

  heading('API 3 — POST /api/seats/lock');
  const lockRes = await api('POST', '/api/seats/lock', { show_id: showId, seat_ids: seatIds, user_id: USER_ID });
  // 201: the hold is a newly created resource with its own id and lifetime.
  check('201 Created', lockRes.status === 201, `got ${lockRes.status}`);
  const lockId = lockRes.body?.data?.lock_id;
  check('returns a lock_id', Boolean(lockId));
  check('returns an expiry', Boolean(lockRes.body?.data?.expires_at));

  const conflict = await api('POST', '/api/seats/lock', { show_id: showId, seat_ids: seatIds, user_id: USER_ID });
  check('re-locking held seats -> 409', conflict.status === 409, `got ${conflict.status}`);

  const afterLock = await api('GET', `/api/shows/${showId}/seats`);
  const lockedNow = (afterLock.body?.data?.rows ?? []).flatMap((r) => r.seats)
    .filter((s) => seatIds.includes(s.show_seat_id));
  check('seat map now reports seats as locked', lockedNow.every((s) => s.status === 'locked'),
    lockedNow.map((s) => s.status).join(','));

  const badLock = await api('POST', '/api/seats/lock', { show_id: showId, seat_ids: [], user_id: USER_ID });
  check('empty seat_ids rejected by validation -> 400', badLock.status === 400, `got ${badLock.status}`);

  heading('socket subscribe (for API 6)');
  const socket = ioClient(BASE, { transports: ['websocket'], reconnection: false });
  const confirmationSeen = new Promise((resolve) => {
    socket.on('booking:confirmed', resolve);
    setTimeout(() => resolve(null), 6000);
  });
  await new Promise((resolve) => {
    socket.on('connect', resolve);
    setTimeout(resolve, 3000);
  });
  socket.emit('subscribe:user', USER_ID);
  check('socket connected', socket.connected);

  heading('API 4 — POST /api/bookings');
  const noLock = await api('POST', '/api/bookings', { user_id: USER_ID, show_id: showId, seat_ids: seatIds });
  check('booking without lock_id -> 400', noLock.status === 400, `got ${noLock.status}`);

  const bogus = await api('POST', '/api/bookings', {
    user_id: USER_ID, show_id: showId, seat_ids: seatIds, lock_id: '00000000-0000-4000-8000-000000000000',
  });
  check('booking with a bogus lock_id is refused', bogus.status === 410 || bogus.status === 409,
    `got ${bogus.status}`);

  const booking = await api('POST', '/api/bookings', {
    user_id: USER_ID, show_id: showId, seat_ids: seatIds, lock_id: lockId,
  });
  check('201/200 OK', booking.status === 201 || booking.status === 200, JSON.stringify(booking.body));
  const bookingId = booking.body?.data?.booking?.id ?? booking.body?.data?.id;
  check('returns a booking id', Boolean(bookingId));
  check('booking is confirmed',
    (booking.body?.data?.booking?.status ?? booking.body?.data?.status) === 'confirmed');

  const afterBooking = await api('GET', `/api/shows/${showId}/seats`);
  const bookedNow = (afterBooking.body?.data?.rows ?? []).flatMap((r) => r.seats)
    .filter((s) => seatIds.includes(s.show_seat_id));
  check('seats now booked (cache was invalidated)', bookedNow.every((s) => s.status === 'booked'),
    bookedNow.map((s) => s.status).join(','));

  heading('API 6 — POST /api/bookings/:id/confirmation-event');
  const event = await api('POST', `/api/bookings/${bookingId}/confirmation-event`);
  check('200 OK', event.status === 200, JSON.stringify(event.body));
  const delivered = await confirmationSeen;
  check('confirmation received over Socket.IO', delivered !== null,
    'no booking:confirmed frame within 6s');
  socket.close();

  heading('API 5 — POST /api/bookings/:id/cancel');
  const cancel = await api('POST', `/api/bookings/${bookingId}/cancel`);
  check('200 OK', cancel.status === 200, JSON.stringify(cancel.body));
  check('status is cancelled',
    (cancel.body?.data?.booking?.status ?? cancel.body?.data?.status) === 'cancelled');
  check('refund was computed', cancel.body?.data?.refund_amount !== undefined);

  const doubleCancel = await api('POST', `/api/bookings/${bookingId}/cancel`);
  check('double cancel -> 409', doubleCancel.status === 409, `got ${doubleCancel.status}`);

  const afterCancel = await api('GET', `/api/shows/${showId}/seats`);
  const freedNow = (afterCancel.body?.data?.rows ?? []).flatMap((r) => r.seats)
    .filter((s) => seatIds.includes(s.show_seat_id));
  check('seats released back to available', freedNow.every((s) => s.status === 'available'),
    freedNow.map((s) => s.status).join(','));

  heading('API 7 — GET /api/recommendations/:userId');
  const recs = await api('GET', `/api/recommendations/${USER_ID}`);
  check('200 OK', recs.status === 200, JSON.stringify(recs.body)?.slice(0, 200));
  const items = recs.body?.data?.recommendations ?? recs.body?.data?.movies ?? [];
  check('returns recommendations', items.length > 0, `count=${items.length}`);
  check('each recommendation is explainable',
    items.every((r) => r.reason !== undefined || r.signals !== undefined));
  const unknownUser = await api('GET', '/api/recommendations/99999999');
  check('unknown user -> 404', unknownUser.status === 404, `got ${unknownUser.status}`);

  console.log(`\n${'='.repeat(48)}`);
  console.log(`passed: ${passed}   failed: ${failed}`);
  console.log('='.repeat(48));
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('\nsmoke run crashed:', err);
  process.exit(1);
});
