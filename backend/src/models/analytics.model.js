import { query } from '../config/db.js';

/** Genres the user has actually paid for, weighted by seats booked. */
export async function getUserGenreAffinity(userId) {
  const { rows } = await query(
    `SELECT genre, SUM(seat_count) AS weight
     FROM (
       SELECT UNNEST(m.genres) AS genre, COUNT(bs.show_seat_id) AS seat_count
       FROM bookings b
       JOIN shows sh ON sh.id = b.show_id
       JOIN movies m ON m.id = sh.movie_id
       JOIN booking_seats bs ON bs.booking_id = b.id
       WHERE b.user_id = $1 AND b.status = 'confirmed'
       GROUP BY m.id
     ) t
     GROUP BY genre
     ORDER BY weight DESC`,
    [userId],
  );
  return rows;
}

export async function getUserWatchedMovieIds(userId) {
  const { rows } = await query(
    `SELECT DISTINCT sh.movie_id
     FROM bookings b JOIN shows sh ON sh.id = b.show_id
     WHERE b.user_id = $1 AND b.status = 'confirmed'`,
    [userId],
  );
  return rows.map((r) => r.movie_id);
}

/**
 * Recency-weighted booking volume per movie. Bookings in the last 7 days count
 * triple, last 30 days double — a movie that sold out last month should not
 * outrank one selling now.
 */
export async function getTrendingMovies(limit = 20) {
  const { rows } = await query(
    `SELECT m.id, m.title, m.genres, m.language, m.rating, m.poster_url,
            COUNT(bs.show_seat_id) AS seats_booked,
            SUM(
              CASE
                WHEN b.created_at > now() - INTERVAL '7 days' THEN 3
                WHEN b.created_at > now() - INTERVAL '30 days' THEN 2
                ELSE 1
              END
            ) AS trend_score
     FROM movies m
     LEFT JOIN shows sh ON sh.movie_id = m.id
     LEFT JOIN bookings b ON b.show_id = sh.id AND b.status = 'confirmed'
     LEFT JOIN booking_seats bs ON bs.booking_id = b.id
     GROUP BY m.id
     ORDER BY trend_score DESC NULLS LAST, m.rating DESC
     LIMIT $1`,
    [limit],
  );
  return rows;
}

/**
 * Collaborative filtering signal: movies booked by users who also booked what
 * this user booked, excluding the user themselves. Classic item-to-item
 * co-occurrence over the booking graph.
 */
export async function getCoBookedMovies(userId, limit = 20) {
  const { rows } = await query(
    `WITH mine AS (
       SELECT DISTINCT sh.movie_id
       FROM bookings b JOIN shows sh ON sh.id = b.show_id
       WHERE b.user_id = $1 AND b.status = 'confirmed'
     ),
     peers AS (
       SELECT DISTINCT b.user_id
       FROM bookings b
       JOIN shows sh ON sh.id = b.show_id
       WHERE sh.movie_id IN (SELECT movie_id FROM mine)
         AND b.user_id <> $1
         AND b.status = 'confirmed'
     )
     SELECT m.id, m.title, m.genres, m.language, m.rating, m.poster_url,
            COUNT(DISTINCT b.user_id) AS peer_count
     FROM bookings b
     JOIN shows sh ON sh.id = b.show_id
     JOIN movies m ON m.id = sh.movie_id
     WHERE b.user_id IN (SELECT user_id FROM peers)
       AND b.status = 'confirmed'
       AND sh.movie_id NOT IN (SELECT movie_id FROM mine)
     GROUP BY m.id
     ORDER BY peer_count DESC, m.rating DESC
     LIMIT $2`,
    [userId, limit],
  );
  return rows;
}

/** Candidate pool: movies with upcoming shows the user could actually book. */
export async function getBookableMovies() {
  const { rows } = await query(
    `SELECT DISTINCT m.id, m.title, m.genres, m.language, m.rating, m.poster_url, m.description
     FROM movies m
     JOIN shows sh ON sh.movie_id = m.id
     WHERE sh.status = 'scheduled' AND sh.starts_at > now()`,
  );
  return rows;
}
