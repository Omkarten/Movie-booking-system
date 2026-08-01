import { query } from '../config/db.js';

export async function findShowById(showId) {
  const { rows } = await query(
    `SELECT sh.*, m.title AS movie_title, sc.name AS screen_name, t.name AS theater_name, t.city
     FROM shows sh
     JOIN movies m ON m.id = sh.movie_id
     JOIN screens sc ON sc.id = sh.screen_id
     JOIN theaters t ON t.id = sc.theater_id
     WHERE sh.id = $1`,
    [showId],
  );
  return rows[0] ?? null;
}

/**
 * Seat map for a show. `status` here is the DATABASE view only — it does not
 * know about live Redis holds. Callers that need the user-facing availability
 * must overlay current locks on top (see seat.service.js).
 */
export async function listShowSeats(showId) {
  const { rows } = await query(
    `SELECT ss.id AS show_seat_id, ss.status, ss.price,
            s.id AS seat_id, s.row_label, s.seat_number, s.seat_type
     FROM show_seats ss
     JOIN seats s ON s.id = ss.seat_id
     WHERE ss.show_id = $1
     ORDER BY s.row_label, s.seat_number`,
    [showId],
  );
  return rows;
}

/**
 * Locks the given show_seats FOR UPDATE and returns them. Must run inside a
 * transaction: this is what serialises two concurrent bookings for the same
 * seat, so the second one sees status = 'booked' rather than a stale read.
 */
export async function lockShowSeatsForUpdate(client, showId, showSeatIds) {
  const { rows } = await client.query(
    `SELECT ss.id AS show_seat_id, ss.status, ss.price, s.row_label, s.seat_number
     FROM show_seats ss
     JOIN seats s ON s.id = ss.seat_id
     WHERE ss.show_id = $1 AND ss.id = ANY($2::int[])
     ORDER BY ss.id
     FOR UPDATE OF ss`,
    [showId, showSeatIds],
  );
  return rows;
}

export async function markShowSeats(client, showSeatIds, status) {
  await client.query('UPDATE show_seats SET status = $2 WHERE id = ANY($1::int[])', [showSeatIds, status]);
}
