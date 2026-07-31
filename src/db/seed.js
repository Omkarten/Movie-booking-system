/**
 * Drops, recreates and populates the schema. Run with `npm run db:seed`.
 *
 * The booking history it generates is not decorative: the recommendation engine
 * scores on co-booking overlap and recency, so the seed deliberately creates
 * users with distinguishable, overlapping taste clusters.
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { pool, withTransaction } from '../config/db.js';
import { redis } from '../config/redis.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const MOVIES = [
  { title: 'Interstellar Echoes', genres: ['Sci-Fi', 'Drama'], language: 'English', duration: 169, rating: 8.6, release: '2026-03-12', description: 'A crew slips through a wormhole chasing a signal that should not exist.' },
  { title: 'The Silent Ledger', genres: ['Thriller', 'Crime'], language: 'English', duration: 124, rating: 7.9, release: '2026-05-02', description: 'An auditor finds a second set of books and cannot un-see it.' },
  { title: 'Monsoon Letters', genres: ['Romance', 'Drama'], language: 'Hindi', duration: 138, rating: 8.1, release: '2026-06-19', description: 'Two strangers trade letters across a flooded city.' },
  { title: 'Neon Cascade', genres: ['Action', 'Sci-Fi'], language: 'English', duration: 141, rating: 7.4, release: '2026-07-04', description: 'A courier runs contraband memory through a vertical city.' },
  { title: 'Paper Tigers', genres: ['Comedy', 'Drama'], language: 'English', duration: 108, rating: 7.2, release: '2026-06-27', description: 'Four washed-up rivals restage the match that ruined them.' },
  { title: 'Deccan Rails', genres: ['Action', 'Thriller'], language: 'Telugu', duration: 152, rating: 8.3, release: '2026-07-18', description: 'A derailed express becomes a moving siege.' },
  { title: 'The Cartographer', genres: ['Mystery', 'Drama'], language: 'English', duration: 131, rating: 8.0, release: '2026-04-25', description: 'Every map she draws predicts a disappearance.' },
  { title: 'Kite Season', genres: ['Family', 'Comedy'], language: 'Hindi', duration: 116, rating: 7.6, release: '2026-07-11', description: 'A rooftop rivalry escalates into a neighbourhood war.' },
];

const USERS = [
  { name: 'Aarav Sharma', email: 'aarav@example.com' },
  { name: 'Diya Patel', email: 'diya@example.com' },
  { name: 'Rohan Mehta', email: 'rohan@example.com' },
  { name: 'Sara Khan', email: 'sara@example.com' },
  { name: 'Vikram Rao', email: 'vikram@example.com' },
  { name: 'Neha Iyer', email: 'neha@example.com' },
];

const THEATERS = [
  { name: 'PVR Phoenix', city: 'Mumbai', screens: ['Audi 1', 'Audi 2'] },
  { name: 'INOX Forum', city: 'Bengaluru', screens: ['Screen A'] },
];

// Taste clusters -> drives co-booking overlap for the CF recommender.
// user index -> movie indexes they have booked
const BOOKING_PLAN = [
  { user: 0, movies: [0, 3, 6] }, // sci-fi / mystery
  { user: 1, movies: [0, 3] },    // sci-fi, overlaps heavily with user 0
  { user: 2, movies: [1, 5, 6] }, // thriller
  { user: 3, movies: [2, 7] },    // hindi drama / family
  { user: 4, movies: [1, 5] },    // thriller, overlaps with user 2
  { user: 5, movies: [4, 7] },    // comedy
];

const ROWS = ['A', 'B', 'C', 'D', 'E'];
const SEATS_PER_ROW = 10;

function seatTypeFor(row) {
  if (row === 'A' || row === 'B') return 'premium';
  if (row === 'E') return 'recliner';
  return 'regular';
}

function multiplierFor(type) {
  return type === 'premium' ? 1.5 : type === 'recliner' ? 2.0 : 1.0;
}

async function seed() {
  const schemaSql = await readFile(join(__dirname, 'schema.sql'), 'utf8');

  await withTransaction(async (client) => {
    console.log('[seed] applying schema...');
    await client.query(schemaSql);

    // Users
    const userIds = [];
    for (const u of USERS) {
      const { rows } = await client.query(
        'INSERT INTO users (name, email) VALUES ($1, $2) RETURNING id',
        [u.name, u.email],
      );
      userIds.push(rows[0].id);
    }

    // Movies
    const movieIds = [];
    for (const m of MOVIES) {
      const { rows } = await client.query(
        `INSERT INTO movies (title, description, genres, language, duration_min, rating, poster_url, release_date)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [m.title, m.description, m.genres, m.language, m.duration, m.rating,
         `https://picsum.photos/seed/${encodeURIComponent(m.title)}/300/450`, m.release],
      );
      movieIds.push(rows[0].id);
    }

    // Theaters -> screens -> physical seats
    const screenIds = [];
    for (const t of THEATERS) {
      const { rows: tRows } = await client.query(
        'INSERT INTO theaters (name, city) VALUES ($1, $2) RETURNING id',
        [t.name, t.city],
      );
      for (const screenName of t.screens) {
        const { rows: sRows } = await client.query(
          'INSERT INTO screens (theater_id, name) VALUES ($1, $2) RETURNING id',
          [tRows[0].id, screenName],
        );
        const screenId = sRows[0].id;
        screenIds.push(screenId);

        for (const row of ROWS) {
          for (let n = 1; n <= SEATS_PER_ROW; n += 1) {
            const type = seatTypeFor(row);
            await client.query(
              `INSERT INTO seats (screen_id, row_label, seat_number, seat_type, price_multiplier)
               VALUES ($1, $2, $3, $4, $5)`,
              [screenId, row, n, type, multiplierFor(type)],
            );
          }
        }
      }
    }

    // Shows: next 5 days x 3 slots, round-robining movies across screens.
    const SLOT_HOURS = [11, 15, 20];
    const showIdsByMovie = new Map();
    let cursor = 0;

    for (let day = 1; day <= 5; day += 1) {
      for (const hour of SLOT_HOURS) {
        for (const screenId of screenIds) {
          const movieId = movieIds[cursor % movieIds.length];
          cursor += 1;
          const basePrice = 180 + (cursor % 4) * 40;

          const { rows } = await client.query(
            `INSERT INTO shows (movie_id, screen_id, starts_at, base_price)
             VALUES ($1, $2, (now()::date + $3::int) + ($4::text)::interval, $5)
             ON CONFLICT (screen_id, starts_at) DO NOTHING
             RETURNING id`,
            [movieId, screenId, day, `${hour} hours`, basePrice],
          );
          if (rows.length === 0) continue;

          const showId = rows[0].id;
          if (!showIdsByMovie.has(movieId)) showIdsByMovie.set(movieId, []);
          showIdsByMovie.get(movieId).push(showId);

          // Materialise per-show seats with type-adjusted pricing.
          await client.query(
            `INSERT INTO show_seats (show_id, seat_id, price)
             SELECT $1, s.id, ROUND($2::numeric * s.price_multiplier, 2)
             FROM seats s WHERE s.screen_id = $3`,
            [showId, basePrice, screenId],
          );
        }
      }
    }

    // Historical bookings, spread over the last 20 days so the recency weights
    // in the trend query have something to differentiate.
    let bookingSeq = 0;
    for (const plan of BOOKING_PLAN) {
      const userId = userIds[plan.user];
      for (const movieIdx of plan.movies) {
        const movieId = movieIds[movieIdx];
        const shows = showIdsByMovie.get(movieId);
        if (!shows || shows.length === 0) continue;

        const showId = shows[bookingSeq % shows.length];
        const seatCount = 1 + (bookingSeq % 3);
        const daysAgo = (bookingSeq * 3) % 20;
        bookingSeq += 1;

        const { rows: seatRows } = await client.query(
          `SELECT id, price FROM show_seats
           WHERE show_id = $1 AND status = 'available'
           ORDER BY id LIMIT $2`,
          [showId, seatCount],
        );
        if (seatRows.length === 0) continue;

        const total = seatRows.reduce((sum, r) => sum + Number(r.price), 0);
        const reference = `MBS-SEED-${String(bookingSeq).padStart(4, '0')}`;

        const { rows: bRows } = await client.query(
          `INSERT INTO bookings (reference, user_id, show_id, total_amount, created_at)
           VALUES ($1, $2, $3, $4, now() - ($5::text)::interval)
           RETURNING id`,
          [reference, userId, showId, total, `${daysAgo} days`],
        );
        const bookingId = bRows[0].id;

        for (const seat of seatRows) {
          await client.query(
            'INSERT INTO booking_seats (booking_id, show_seat_id, price) VALUES ($1, $2, $3)',
            [bookingId, seat.id, seat.price],
          );
        }
        await client.query(
          `UPDATE show_seats SET status = 'booked' WHERE id = ANY($1::int[])`,
          [seatRows.map((s) => s.id)],
        );
      }
    }

    const counts = await client.query(`
      SELECT
        (SELECT COUNT(*) FROM movies) AS movies,
        (SELECT COUNT(*) FROM shows) AS shows,
        (SELECT COUNT(*) FROM show_seats) AS show_seats,
        (SELECT COUNT(*) FROM bookings) AS bookings,
        (SELECT COUNT(*) FROM users) AS users
    `);
    console.log('[seed] done:', counts.rows[0]);
  });

  // Stale cache from a previous dataset would be actively wrong now.
  try {
    const stale = await redis.keys('cache:*');
    if (stale.length) await redis.del(...stale);
    const locks = await redis.keys('lock*');
    if (locks.length) await redis.del(...locks);
    console.log(`[seed] cleared ${stale.length + locks.length} redis keys`);
  } catch (err) {
    console.warn('[seed] could not clear redis (is it running?):', err.message);
  }
}

seed()
  .then(async () => {
    await pool.end();
    await redis.quit().catch(() => {});
    process.exit(0);
  })
  .catch(async (err) => {
    console.error('[seed] failed:', err);
    await pool.end().catch(() => {});
    await redis.quit().catch(() => {});
    process.exit(1);
  });
