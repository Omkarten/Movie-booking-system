/**
 * INTEGRATION test for the real adapter against the REAL Express backend.
 *
 * Nothing here is mocked: `apiService` is imported as the app imports it, axios
 * performs real XHR (jsdom) requests against http://localhost:4000/api and
 * socket.io-client opens a real websocket. The backend must be running and
 * seeded (`sudo docker compose up -d && npm run db:seed && npm run dev`).
 *
 * The suite is SEQUENTIAL and stateful on purpose: the lock -> book -> cancel
 * flow only means something in order, and each test hands the next one the ids
 * it discovered. Everything it creates (locks, bookings) is consumed or
 * cancelled before the suite ends so a re-run starts from the same state.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import axios from 'axios';

import apiService from './api.js';

const API_ORIGIN = 'http://localhost:4000';
const CATEGORIES = ['NOW_SHOWING', 'UPCOMING', 'MUST_WATCH', 'TIMELESS_CLASSIC'];

/** Raw backend payload, used to cross-check the mapping rather than to replace it. */
let rawMovies = [];

/** Discovered by the catalog test and reused downstream. */
const ctx = {
  nowShowingMovie: null,
  showId: null,
  seats: [],
  bookingId: null,
  extraBookingIds: [],
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Cancel a booking straight through the API, bypassing the journal (cleanup only). */
async function forceCancel(backendId) {
  try {
    await axios.post(`${API_ORIGIN}/api/bookings/${backendId}/cancel`);
  } catch {
    /* already cancelled / never created — nothing to undo */
  }
}

beforeAll(async () => {
  const res = await axios.get(`${API_ORIGIN}/api/movies`);
  rawMovies = res.data.data;

  // Warm the BACKEND's catalog cache and then reset the CLIENT snapshot, so the
  // cacheHit assertion below measures `meta.cached` and not a cold Redis.
  await apiService.getMoviesAndShows();
  apiService.purgeRedisCache();
});

afterAll(async () => {
  for (const id of ctx.extraBookingIds) await forceCancel(id);
});

describe.sequential('api.js adapter against the live backend', () => {
  /* ────────────────────────────────────────────────────────────── 1 */
  it('getMoviesAndShows maps the catalog into the UI contract', async () => {
    const result = await apiService.getMoviesAndShows('', 'ALL', 'rating');

    expect(result).toMatchObject({
      data: expect.any(Array),
      categorized: expect.any(Object),
      totalCount: expect.any(Number),
      source: expect.any(String),
      cacheHit: expect.any(Boolean),
      ttlRemaining: expect.any(Number),
    });
    expect(result.error).toBeUndefined();
    expect(result.data.length).toBeGreaterThan(0);
    expect(result.totalCount).toBe(rawMovies.length);

    const rawById = new Map(rawMovies.map((m) => [String(m.id), m]));

    for (const movie of result.data) {
      expect(typeof movie.id).toBe('string');
      expect(typeof movie.title).toBe('string');
      expect(movie.title.length).toBeGreaterThan(0);

      expect(typeof movie.rating).toBe('string');
      expect(movie.rating).toMatch(/^\d+\.\d$/);

      expect(typeof movie.genre).toBe('string');
      expect(movie.genre.length).toBeGreaterThan(0);

      expect(movie.duration).toMatch(/^\d+h \d{2}m$/);

      expect(typeof movie.poster).toBe('string');
      expect(movie.poster.length).toBeGreaterThan(0);
      expect(typeof movie.banner).toBe('string');
      expect(movie.banner.length).toBeGreaterThan(0);

      expect(Array.isArray(movie.cast)).toBe(true);
      expect(typeof movie.director).toBe('string');
      expect(movie.director.length).toBeGreaterThan(0);

      expect(CATEGORIES).toContain(movie.status);
      expect(movie.isBookable).toBe(movie.status === 'NOW_SHOWING');

      // Cross-check the two derived strings against the raw payload.
      const raw = rawById.get(movie.id);
      expect(raw, `movie ${movie.id} missing from raw payload`).toBeTruthy();
      expect(movie.genre).toBe(raw.genres.join(' / '));
      expect(movie.rating).toBe(Number(raw.rating).toFixed(1));
    }

    // `genre` is one " / "-joined string whenever the movie has several genres.
    const multiGenre = result.data.filter((m) => rawById.get(m.id).genres.length > 1);
    expect(multiGenre.length).toBeGreaterThan(0);
    for (const movie of multiGenre) expect(movie.genre).toContain(' / ');

    expect(Object.keys(result.categorized).sort()).toEqual(
      ['mustWatch', 'nowShowing', 'timelessClassics', 'topRated', 'upcoming'].sort(),
    );
    expect(result.categorized.nowShowing.length).toBeGreaterThan(0);

    // A NOW_SHOWING movie carries real showtimes...
    // (pick the one whose first show is furthest out so the booking flow below
    // is never inside the 2h cancellation cutoff).
    const bookable = [...result.categorized.nowShowing]
      .filter((m) => m.shows.length > 0)
      .sort((a, b) => new Date(b.shows[0].startsAt) - new Date(a.shows[0].startsAt));
    expect(bookable.length).toBeGreaterThan(0);

    const nowShowing = bookable[0];
    expect(nowShowing.shows.length).toBeGreaterThan(0);
    for (const show of nowShowing.shows) {
      expect(typeof show.id).toBe('string');
      expect(typeof show.time).toBe('string');
      expect(show.time.length).toBeGreaterThan(0);
      expect(typeof show.format).toBe('string');
      expect(show.format.length).toBeGreaterThan(0);
      expect(typeof show.screen).toBe('string');
      expect(show.screen.length).toBeGreaterThan(0);
      expect(typeof show.price).toBe('number');
      expect(show.price).toBeGreaterThan(0);
    }

    // ...and an UPCOMING one carries none.
    expect(result.categorized.upcoming.length).toBeGreaterThan(0);
    for (const movie of result.categorized.upcoming) expect(movie.shows).toEqual([]);

    ctx.nowShowingMovie = nowShowing;
    ctx.showId = nowShowing.shows[0].id;

    // `meta.cached` is threaded through. `beforeAll` warmed the backend cache and
    // then reset the CLIENT snapshot, so the call above was a real round trip and
    // its `cacheHit` came from the envelope's `meta.cached`.
    expect(result.cacheHit).toBe(true);
    expect(result.source).toBe('REDIS_CACHE');

    const second = await apiService.getMoviesAndShows('', 'ALL', 'rating');
    expect(second.cacheHit).toBe(true);
    expect(second.source).toBe('REDIS_CACHE');

    // Navbar.jsx searches with the category spelled "All", not "ALL"; a
    // case-sensitive comparison would make the search dropdown always empty.
    const searched = await apiService.getMoviesAndShows(nowShowing.title, 'All', 'rating');
    expect(searched.data.length).toBeGreaterThan(0);
    expect(searched.data.some((m) => m.id === nowShowing.id)).toBe(true);
  });

  /* ────────────────────────────────────────────────────────────── 2 */
  it('getMovieDetails returns the movie plus related titles', async () => {
    const { movie, related } = await apiService.getMovieDetails(ctx.nowShowingMovie.id);

    expect(movie).toBeTruthy();
    expect(movie.id).toBe(ctx.nowShowingMovie.id);
    expect(movie.title).toBe(ctx.nowShowingMovie.title);
    expect(Array.isArray(related)).toBe(true);
    for (const other of related) expect(other.id).not.toBe(movie.id);
  });

  /* ────────────────────────────────────────────────────────────── 3 */
  it('getAvailableSeats returns a flat, label-addressed seat map', async () => {
    const result = await apiService.getAvailableSeats(ctx.showId);

    expect(result.error).toBeUndefined();
    expect(result.showId).toBe(ctx.showId);
    expect(Array.isArray(result.seats)).toBe(true);
    expect(result.seats.length).toBeGreaterThan(0);
    expect(typeof result.source).toBe('string');
    expect(typeof result.cacheHit).toBe('boolean');

    for (const seat of result.seats) {
      // A LABEL, not a numeric show_seat_id — the whole UI is keyed by label.
      expect(seat.id).toMatch(/^[A-Z]+\d+$/);
      expect(seat.row).toMatch(/^[A-Z]+$/);
      expect(typeof seat.number).toBe('number');
      expect(['VIP', 'Premium', 'Standard']).toContain(seat.tier);
      expect(typeof seat.price).toBe('number');
      expect(seat.price).toBeGreaterThan(0);
      expect(['available', 'locked', 'booked']).toContain(seat.status);
    }

    const { summary } = result;
    for (const field of ['total', 'available', 'locked', 'booked']) {
      expect(typeof summary[field]).toBe('number');
    }
    expect(summary.total).toBe(result.seats.length);
    expect(summary.available + summary.locked + summary.booked).toBe(summary.total);

    ctx.seats = result.seats;
  });

  /* ────────────────────────────────────────────────────────────── 4 */
  it('locks, books, lists and cancels — the full checkout flow', async () => {
    const free = ctx.seats.filter((s) => s.status === 'available');
    expect(free.length).toBeGreaterThanOrEqual(2);
    const [labelA, labelB] = [free[0].id, free[1].id];

    /* --- lock (API 3) --- */
    const lock = await apiService.lockSeats(ctx.showId, [labelA, labelB], 'user_101', 600);
    expect(lock.success).toBe(true);
    expect(lock.lockedSeatIds).toEqual([labelA, labelB]);
    expect(typeof lock.ttlSeconds).toBe('number');
    expect(lock.ttlSeconds).toBeGreaterThan(0);
    expect(lock.expiresAt).toBeTruthy();
    expect(new Date(lock.expiresAt).getTime()).toBeGreaterThan(Date.now());

    /* --- the hold is visible on the seat map (API 2) --- */
    const held = await apiService.getAvailableSeats(ctx.showId);
    for (const label of [labelA, labelB]) {
      const seat = held.seats.find((s) => s.id === label);
      expect(seat, `seat ${label} vanished from the map`).toBeTruthy();
      expect(seat.status).toBe('locked');
      expect(seat.lockedBy).toBe('user_101');
    }

    /* --- book (API 4): this is where lock_id retention is proven --- */
    const booked = await apiService.bookTickets('user_101', ctx.showId, [labelA, labelB]);
    expect(booked.error, `booking failed: ${booked.message}`).toBeUndefined();
    expect(booked.success).toBe(true);
    expect(booked.booking).toBeTruthy();

    const booking = booked.booking;
    expect(booking.id).toBeTruthy();
    expect(booking.seats).toEqual(expect.arrayContaining([labelA, labelB]));
    expect(typeof booking.totalAmount).toBe('number');
    expect(booking.totalAmount).toBeGreaterThan(0);
    expect(booking.status).toBe('CONFIRMED');
    ctx.extraBookingIds.push(booking.backendId);

    /* --- the journal (no backend endpoint exists) returns a bare array --- */
    const bookings = await apiService.getUserBookings('user_101');
    expect(Array.isArray(bookings)).toBe(true);
    expect(bookings.some((b) => b.id === booking.id)).toBe(true);

    /* --- cancel (API 5) --- */
    const cancelled = await apiService.cancelBooking(booking.id);
    expect(cancelled.success, `cancel failed: ${cancelled.message}`).toBe(true);
    expect(cancelled.releasedSeats).toEqual(expect.arrayContaining([labelA, labelB]));

    /* --- the seats are back on sale --- */
    const after = await apiService.getAvailableSeats(ctx.showId);
    for (const label of [labelA, labelB]) {
      const seat = after.seats.find((s) => s.id === label);
      expect(seat.status, `seat ${label} was not released`).toBe('available');
    }
  });

  /* ────────────────────────────────────────────────────────────── 5 */
  it('reports a lock conflict when another user holds the seat', async () => {
    const fresh = await apiService.getAvailableSeats(ctx.showId);
    const seat = fresh.seats.find((s) => s.status === 'available');
    expect(seat).toBeTruthy();

    const mine = await apiService.lockSeats(ctx.showId, [seat.id], 'user_101', 600);
    expect(mine.success).toBe(true);

    const theirs = await apiService.lockSeats(ctx.showId, [seat.id], 'user_102', 600);
    expect(theirs.success).toBe(false);
    expect(theirs.statusCode).toBe(409);
    expect(typeof theirs.error).toBe('string');
    expect(theirs.conflictDetails).toBeTruthy();
    expect(theirs.conflictDetails.seatId).toBe(seat.id);
    expect(theirs.conflictDetails.seatIds).toEqual([seat.id]);
    expect(theirs.conflictDetails.lockedBy).toBe('another_session');

    // Clean up: consume the hold with a booking, then cancel it so the seat is
    // free again for the next run (there is no "release lock" endpoint).
    const booked = await apiService.bookTickets('user_101', ctx.showId, [seat.id]);
    expect(booked.success).toBe(true);
    ctx.extraBookingIds.push(booked.booking.backendId);
    const cancelled = await apiService.cancelBooking(booked.booking.id);
    expect(cancelled.success).toBe(true);
  });

  /* ────────────────────────────────────────────────────────────── 6 */
  it('getAIRecommendations returns fully mapped movies with scores', async () => {
    const result = await apiService.getAIRecommendations('user_101');

    expect(result.userId).toBe('user_101');
    expect(typeof result.analyzedBookingsCount).toBe('number');
    expect(Array.isArray(result.recommendations)).toBe(true);
    expect(result.recommendations.length).toBeGreaterThan(0);
    expect(typeof result.aiModelVersion).toBe('string');
    expect(result.aiModelVersion.length).toBeGreaterThan(0);

    for (const rec of result.recommendations) {
      expect(rec.movie).toBeTruthy();
      expect(typeof rec.movie.title).toBe('string');
      expect(rec.movie.title.length).toBeGreaterThan(0);
      expect(typeof rec.movie.poster).toBe('string');
      expect(rec.movie.poster.length).toBeGreaterThan(0);
      expect(typeof rec.movie.genre).toBe('string');
      expect(rec.movie.genre.length).toBeGreaterThan(0);
      expect(rec.movie.rating).toMatch(/^\d+\.\d$/);

      expect(typeof rec.matchPercentage).toBe('number');
      expect(rec.matchPercentage).toBeGreaterThanOrEqual(0);
      expect(rec.matchPercentage).toBeLessThanOrEqual(100);

      expect(typeof rec.aiTag).toBe('string');
      expect(rec.aiTag.length).toBeGreaterThan(0);
      expect(typeof rec.reason).toBe('string');
      expect(rec.reason.length).toBeGreaterThan(0);
      expect(typeof rec.trendingCount).toBe('number');
    }
  });

  /* ────────────────────────────────────────────────────────────── 7 */
  it('getRedisStats is synchronous and reflects the traffic so far', () => {
    const telemetry = apiService.getRedisStats();

    expect(telemetry).not.toBeInstanceOf(Promise);
    expect(telemetry.stats).toBeTruthy();
    expect(typeof telemetry.stats.hits).toBe('number');
    expect(typeof telemetry.stats.misses).toBe('number');
    expect(typeof telemetry.stats.locksCount).toBe('number');
    expect(telemetry.stats.hits + telemetry.stats.misses).toBeGreaterThan(0);

    expect(Array.isArray(telemetry.activeKeys)).toBe(true);
    for (const entry of telemetry.activeKeys) {
      expect(typeof entry.key).toBe('string');
      expect(typeof entry.valueSnippet).toBe('string');
      expect(typeof entry.ttlSeconds).toBe('number');
      expect(typeof entry.isLock).toBe('boolean');
    }
  });

  /* ────────────────────────────────────────────────────────────── 8 */
  it('subscribeToEvents delivers the Socket.IO booking confirmation', async () => {
    const received = [];
    const unsubscribe = apiService.subscribeToEvents((event) => received.push(event));
    expect(typeof unsubscribe).toBe('function');

    // Give the lazily-opened socket a moment to connect and join `user:1`.
    for (let i = 0; i < 50 && received.length === 0; i += 1) await sleep(100);

    const fresh = await apiService.getAvailableSeats(ctx.showId);
    const seat = fresh.seats.find((s) => s.status === 'available');
    expect(seat).toBeTruthy();

    const lock = await apiService.lockSeats(ctx.showId, [seat.id], 'user_101', 600);
    expect(lock.success).toBe(true);

    const booked = await apiService.bookTickets('user_101', ctx.showId, [seat.id]);
    expect(booked.success).toBe(true);
    ctx.extraBookingIds.push(booked.booking.backendId);

    const deadline = Date.now() + 10_000;
    let confirmation;
    while (Date.now() < deadline) {
      confirmation = received.find(
        (e) => e.type === 'BOOKING_CONFIRMED_EVENT' && e.bookingId === booked.booking.id,
      );
      if (confirmation) break;
      await sleep(200);
    }

    expect(confirmation, 'no BOOKING_CONFIRMED_EVENT arrived within 10s').toBeTruthy();
    expect(confirmation.userId).toBe('user_101');
    expect(confirmation.seats).toEqual(expect.arrayContaining([seat.id]));
    expect(typeof confirmation.message).toBe('string');

    // The booking path publishes the event AND api.js replays it through API 6.
    // Both carry a different eventId for the same booking, so the toast stream
    // must dedupe on the booking, not on the envelope id.
    await sleep(1500);
    const duplicates = received.filter(
      (e) => e.type === 'BOOKING_CONFIRMED_EVENT' && e.bookingId === booked.booking.id,
    );
    expect(duplicates.length, 'the same confirmation was delivered twice').toBe(1);

    const cancelled = await apiService.cancelBooking(booked.booking.id);
    expect(cancelled.success).toBe(true);

    unsubscribe();
  });
});
