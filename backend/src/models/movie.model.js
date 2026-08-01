import { query } from '../config/db.js';

/**
 * Full catalog: every movie with its upcoming, non-cancelled shows and a live
 * available-seat count per show. One round trip — the shows are aggregated into
 * JSON in Postgres rather than fanning out N+1 queries per movie.
 */
export async function listMoviesWithShows() {
  const { rows } = await query(`
    SELECT
      m.id,
      m.title,
      m.description,
      m.genres,
      m.language,
      m.duration_min,
      m.rating,
      m.poster_url,
      m.release_date,
      COALESCE(
        json_agg(
          json_build_object(
            'id', s.id,
            'starts_at', s.starts_at,
            'base_price', s.base_price,
            'screen', json_build_object('id', sc.id, 'name', sc.name),
            'theater', json_build_object('id', t.id, 'name', t.name, 'city', t.city),
            'total_seats', s.total_seats,
            'available_seats', s.available_seats
          )
          ORDER BY s.starts_at
        ) FILTER (WHERE s.id IS NOT NULL),
        '[]'
      ) AS shows
    FROM movies m
    LEFT JOIN (
      SELECT
        sh.id,
        sh.movie_id,
        sh.screen_id,
        sh.starts_at,
        sh.base_price,
        COUNT(ss.id) AS total_seats,
        COUNT(ss.id) FILTER (WHERE ss.status = 'available') AS available_seats
      FROM shows sh
      JOIN show_seats ss ON ss.show_id = sh.id
      WHERE sh.status = 'scheduled' AND sh.starts_at > now()
      GROUP BY sh.id
    ) s ON s.movie_id = m.id
    LEFT JOIN screens sc ON sc.id = s.screen_id
    LEFT JOIN theaters t ON t.id = sc.theater_id
    GROUP BY m.id
    ORDER BY m.release_date DESC, m.id
  `);
  return rows;
}

export async function findMovieById(movieId) {
  const { rows } = await query('SELECT * FROM movies WHERE id = $1', [movieId]);
  return rows[0] ?? null;
}
