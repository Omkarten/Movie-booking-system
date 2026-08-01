import { query } from '../config/db.js';

export async function insertBooking(client, { reference, userId, showId, totalAmount }) {
  const { rows } = await client.query(
    `INSERT INTO bookings (reference, user_id, show_id, total_amount)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [reference, userId, showId, totalAmount],
  );
  return rows[0];
}

export async function insertBookingSeats(client, bookingId, seats) {
  const values = seats.map((_, i) => `($1, $${i * 2 + 2}, $${i * 2 + 3})`).join(', ');
  const params = [bookingId, ...seats.flatMap((s) => [s.show_seat_id, s.price])];
  await client.query(
    `INSERT INTO booking_seats (booking_id, show_seat_id, price) VALUES ${values}`,
    params,
  );
}

/** Booking with its seats and show/movie context, shaped for API responses. */
export async function findBookingById(bookingId, client = null) {
  const runner = client ?? { query };
  const { rows } = await runner.query(
    `SELECT
       b.id, b.reference, b.user_id, b.show_id, b.status, b.total_amount,
       b.created_at, b.cancelled_at,
       m.title AS movie_title, sh.starts_at, t.name AS theater_name, sc.name AS screen_name,
       COALESCE(
         json_agg(
           json_build_object(
             'show_seat_id', bs.show_seat_id,
             'label', s.row_label || s.seat_number,
             'seat_type', s.seat_type,
             'price', bs.price
           ) ORDER BY s.row_label, s.seat_number
         ) FILTER (WHERE bs.show_seat_id IS NOT NULL),
         '[]'
       ) AS seats
     FROM bookings b
     JOIN shows sh ON sh.id = b.show_id
     JOIN movies m ON m.id = sh.movie_id
     JOIN screens sc ON sc.id = sh.screen_id
     JOIN theaters t ON t.id = sc.theater_id
     LEFT JOIN booking_seats bs ON bs.booking_id = b.id
     LEFT JOIN show_seats ss ON ss.id = bs.show_seat_id
     LEFT JOIN seats s ON s.id = ss.seat_id
     WHERE b.id = $1
     GROUP BY b.id, m.title, sh.starts_at, t.name, sc.name`,
    [bookingId],
  );
  return rows[0] ?? null;
}

/**
 * Flips a confirmed booking to cancelled. Conditional on the current status so
 * two concurrent cancellations cannot both succeed — returns null on the loser.
 */
export async function cancelBookingRow(client, bookingId) {
  const { rows } = await client.query(
    `UPDATE bookings
     SET status = 'cancelled', cancelled_at = now()
     WHERE id = $1 AND status = 'confirmed'
     RETURNING *`,
    [bookingId],
  );
  return rows[0] ?? null;
}

/** Releases the seat rows so the partial unique index lets them be resold. */
export async function deactivateBookingSeats(client, bookingId) {
  const { rows } = await client.query(
    `UPDATE booking_seats SET active = FALSE WHERE booking_id = $1 RETURNING show_seat_id`,
    [bookingId],
  );
  return rows.map((r) => r.show_seat_id);
}

export async function listUserBookings(userId) {
  const { rows } = await query(
    `SELECT b.id, b.reference, b.status, b.total_amount, b.created_at,
            m.title AS movie_title, sh.starts_at
     FROM bookings b
     JOIN shows sh ON sh.id = b.show_id
     JOIN movies m ON m.id = sh.movie_id
     WHERE b.user_id = $1
     ORDER BY b.created_at DESC`,
    [userId],
  );
  return rows;
}

export async function userExists(userId) {
  const { rows } = await query('SELECT 1 FROM users WHERE id = $1', [userId]);
  return rows.length > 0;
}
