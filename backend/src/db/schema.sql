-- Movie ticket booking schema.
-- Reset-safe: drops in FK-dependency order so `npm run db:seed` is idempotent.

DROP TABLE IF EXISTS booking_seats CASCADE;
DROP TABLE IF EXISTS bookings CASCADE;
DROP TABLE IF EXISTS show_seats CASCADE;
DROP TABLE IF EXISTS seats CASCADE;
DROP TABLE IF EXISTS shows CASCADE;
DROP TABLE IF EXISTS screens CASCADE;
DROP TABLE IF EXISTS theaters CASCADE;
DROP TABLE IF EXISTS movies CASCADE;
DROP TABLE IF EXISTS users CASCADE;

CREATE TABLE users (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  email       TEXT NOT NULL UNIQUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE movies (
  id            SERIAL PRIMARY KEY,
  title         TEXT NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  genres        TEXT[] NOT NULL DEFAULT '{}',
  language      TEXT NOT NULL,
  duration_min  INTEGER NOT NULL CHECK (duration_min > 0),
  rating        NUMERIC(3,1) NOT NULL DEFAULT 0 CHECK (rating >= 0 AND rating <= 10),
  poster_url    TEXT,
  release_date  DATE NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE theaters (
  id    SERIAL PRIMARY KEY,
  name  TEXT NOT NULL,
  city  TEXT NOT NULL
);

CREATE TABLE screens (
  id          SERIAL PRIMARY KEY,
  theater_id  INTEGER NOT NULL REFERENCES theaters(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  UNIQUE (theater_id, name)
);

-- Physical seats belong to a screen and are reused by every show on it.
CREATE TABLE seats (
  id                SERIAL PRIMARY KEY,
  screen_id         INTEGER NOT NULL REFERENCES screens(id) ON DELETE CASCADE,
  row_label         TEXT NOT NULL,
  seat_number       INTEGER NOT NULL CHECK (seat_number > 0),
  seat_type         TEXT NOT NULL DEFAULT 'regular' CHECK (seat_type IN ('regular', 'premium', 'recliner')),
  price_multiplier  NUMERIC(4,2) NOT NULL DEFAULT 1.00 CHECK (price_multiplier > 0),
  UNIQUE (screen_id, row_label, seat_number)
);

CREATE TABLE shows (
  id          SERIAL PRIMARY KEY,
  movie_id    INTEGER NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  screen_id   INTEGER NOT NULL REFERENCES screens(id) ON DELETE CASCADE,
  starts_at   TIMESTAMPTZ NOT NULL,
  base_price  NUMERIC(10,2) NOT NULL CHECK (base_price > 0),
  status      TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'cancelled')),
  UNIQUE (screen_id, starts_at)
);

-- Per-show seat instance. This is the row that booking actually contends over;
-- `status` here is the authoritative record of availability.
CREATE TABLE show_seats (
  id       SERIAL PRIMARY KEY,
  show_id  INTEGER NOT NULL REFERENCES shows(id) ON DELETE CASCADE,
  seat_id  INTEGER NOT NULL REFERENCES seats(id) ON DELETE CASCADE,
  status   TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'booked')),
  price    NUMERIC(10,2) NOT NULL CHECK (price > 0),
  UNIQUE (show_id, seat_id)
);

CREATE TABLE bookings (
  id            SERIAL PRIMARY KEY,
  reference     TEXT NOT NULL UNIQUE,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  show_id       INTEGER NOT NULL REFERENCES shows(id) ON DELETE CASCADE,
  status        TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
  total_amount  NUMERIC(10,2) NOT NULL CHECK (total_amount >= 0),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  cancelled_at  TIMESTAMPTZ
);

CREATE TABLE booking_seats (
  booking_id    INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  show_seat_id  INTEGER NOT NULL REFERENCES show_seats(id) ON DELETE CASCADE,
  price         NUMERIC(10,2) NOT NULL,
  -- Mirrors bookings.status for this row: TRUE while the booking is confirmed,
  -- flipped to FALSE on cancellation. Exists purely so the unique index below
  -- can be expressed without a subquery (Postgres forbids those in predicates).
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (booking_id, show_seat_id)
);

-- A show_seat may appear in many cancelled bookings over time, but in at most
-- one live booking. Database-level backstop against double-booking even if the
-- application logic is bypassed. Cancellation MUST set active = FALSE, or the
-- seat can never be resold.
CREATE UNIQUE INDEX booking_seats_one_active_per_seat
  ON booking_seats (show_seat_id)
  WHERE active;

CREATE INDEX idx_shows_movie ON shows (movie_id);
CREATE INDEX idx_shows_starts_at ON shows (starts_at);
CREATE INDEX idx_show_seats_show_status ON show_seats (show_id, status);
CREATE INDEX idx_bookings_user ON bookings (user_id, status);
CREATE INDEX idx_bookings_show ON bookings (show_id, status);
CREATE INDEX idx_booking_seats_booking ON booking_seats (booking_id);
