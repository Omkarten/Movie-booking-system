# Movie Ticket Booking — Backend

Backend for a movie ticket booking system: Express (MVC) + PostgreSQL + Redis + Socket.IO, with an AI-assisted recommendation endpoint. Designed as a standalone HTTP contract so the separately-developed ReactJS frontend can integrate against it directly.

Exactly **7 APIs**, the maximum the assignment allows.

---

## Quick start

Redis and Postgres run in Docker. The daemon on this machine needs elevated rights, so the first command may require `sudo`:

```bash
sudo docker compose up -d          # Postgres :5433, Redis :6380
cp .env.example .env               # already done if .env exists
npm install
npm run db:seed                    # creates schema + demo data
npm run dev                        # http://localhost:4000
```

Verify everything end to end (server must be running):

```bash
npm run smoke
```

To avoid `sudo` permanently: `sudo usermod -aG docker $USER`, then log out and back in.

> Host ports are deliberately **5433** and **6380**, not the defaults, so a Postgres or Redis you already run locally is not shadowed. Port 4000 is used for the API because 3000 is reserved for the React dev server.

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start with nodemon reload |
| `npm start` | Start normally |
| `npm run db:seed` | Drop, recreate and populate the schema |
| `npm run smoke` | Exercise all 7 APIs against a running server |
| `npm test` | Vitest unit tests |

---

## The 7 APIs

Base path `/api`. Every response is enveloped: `{ success, data, meta }` on success, `{ success: false, error: { code, message, details } }` on failure.

| # | Endpoint | Purpose |
| --- | --- | --- |
| 1 | `GET /movies` | Movies + upcoming shows, Redis-cached |
| 2 | `GET /shows/:showId/seats` | Seat map: cached DB state + live lock overlay |
| 3 | `POST /seats/lock` | Atomically hold seats with a TTL |
| 4 | `POST /bookings` | Validate the hold, book, release, invalidate, emit |
| 5 | `POST /bookings/:bookingId/cancel` | Cancel with a tiered refund policy |
| 6 | `POST /bookings/:bookingId/confirmation-event` | Push a real-time confirmation |
| 7 | `GET /recommendations/:userId` | Hybrid recommender over booking trends |

Plus `GET /health`, which is infrastructure rather than an assignment API.

**Naming note that matters:** everywhere in the public contract, `seat_ids` means `show_seats.id` — the *per-show* seat instance, not the physical chair (`seats.id`) that every show on a screen shares. Locking the physical chair would block the same seat across unrelated screenings.

### 1. `GET /api/movies`

Optional filters: `?city=&language=&genre=&category=&date=YYYY-MM-DD`. `language`/`genre`/`category` accept or reject a whole movie; `city`/`date` prune each movie's nested `shows`, and a movie left with no shows drops out.

`category` is one of `NOW_SHOWING | UPCOMING | MUST_WATCH | TIMELESS_CLASSIC` — the merchandising shelves the UI groups by. Anything else is a 400 rather than an empty list. **Only `NOW_SHOWING` titles have shows**; the other three shelves are browse-only and come back with `shows: []`, which is also why the recommender (whose candidate pool is "has an upcoming show") only ever recommends from that shelf.

Each movie carries `director`, `cast` (a string array) and `category`. The `cast` key is stored as `movies.cast_members` — `CAST` is a reserved word in SQL — and aliased back on the way out.

city/language/genre/date are applied in memory over a **single** cached catalog payload: caching per combination of those would fragment the cache combinatorially. `category` is the one exception and is pushed into SQL, because it *partitions* the catalog — four values, exactly one per movie — so it costs a fixed five Redis keys rather than a combinatorial fan-out, and lets Postgres serve one shelf from an index instead of building all ~85 movies with their shows to discard most. A booking or cancellation drops all five (`keys.catalogAll()`). `meta.cached` reports whether the response came from Redis.

### 2. `GET /api/shows/:showId/seats`

Returns seats grouped into rows, each with `status: available | locked | booked`, plus a `summary` of counts.

Two sources with very different volatility are combined: the **database** seat map is cached for `CACHE_TTL_SEATS`, while **live Redis holds are read fresh on every request and never cached**. Baking a hold into a cached payload would show seats as held seconds after they expired, or free while another user is checking out. The database wins ties — a booked seat stays booked even if a stale hold lingers.

### 3. `POST /api/seats/lock`

```json
{ "show_id": 1, "seat_ids": [12, 13], "user_id": 1 }
```

Returns `lock_id`, `expires_at`, `ttl_seconds`. All-or-nothing: if any seat is already held, nothing is locked and the response is `409` naming the contended seats.

### 4. `POST /api/bookings`

```json
{ "user_id": 1, "show_id": 1, "seat_ids": [12, 13], "lock_id": "<from step 3>" }
```

`lock_id` is **required** — proving the caller still holds a live lock before writing is the entire point of the flow. Ordering:

1. `verifyLocks` — fail fast before touching Postgres.
2. Transaction: `SELECT … FOR UPDATE` on the show seats (this serialises competing bookings), re-assert availability, insert booking + seats, flip seats to `booked`.
3. **After commit:** release the locks, invalidate the seat-map and catalog caches, publish the confirmation event.

Steps in (3) cannot fail the request — the booking is already durable, so a Redis hiccup must not surface as a failed booking.

### 5. `POST /api/bookings/:bookingId/cancel`

Refund policy by time until showtime — real business logic, not a status flip:

| Time until show | Outcome |
| --- | --- |
| more than 24h | 100% refund |
| 2h – 24h | 50% refund |
| under 2h | rejected (`422`) |

Cancellation **must** deactivate the booking's seat rows (`booking_seats.active = FALSE`), or the partial unique index permanently blocks those seats from being resold. Seat caches are invalidated on cancellation as well as on booking.

### 6. `POST /api/bookings/:bookingId/confirmation-event`

Publishes a confirmation for a confirmed booking and returns delivery telemetry (event id, and how many sockets were listening in the target room). Doubles as an idempotent "resend my confirmation".

Clients subscribe over Socket.IO:

```js
const socket = io('http://localhost:4000');
socket.emit('subscribe:user', 1);       // booking:confirmed / booking:cancelled
socket.emit('subscribe:show', 1);       // seats:updated
```

### 7. `GET /api/recommendations/:userId`

Hybrid scorer over booking trends, each signal normalised to 0–1 before weighting:

| Signal | Weight |
| --- | --- |
| Collaborative filtering (co-booking peers) | 0.40 |
| Genre affinity from booking history | 0.30 |
| Recency-weighted trend score | 0.20 |
| Editorial rating | 0.10 |

Candidates are limited to movies with upcoming shows, minus what the user has already seen. Per-movie `signals` are returned so the ranking is inspectable rather than a black box. Users with no history fall back to trending (`strategy: "cold_start"`).

**The endpoint works with no API key.** If `ANTHROPIC_API_KEY` is set, Claude re-ranks the top candidates and writes a one-line reason per movie; on timeout or any failure it degrades to the algorithmic ranking rather than erroring.

---

## Architecture

```
src/
  server.js            boot, health-gated startup, graceful shutdown
  app.js               express wiring
  config/              env, db pool, redis clients, socket.io
  routes/              HTTP surface  ──┐
  validators/          zod schemas     │  thin
  controllers/         req/res only  ──┘
  services/            business logic ── catalog, seat, lock, booking, event, ai, recommendation
  models/              SQL only ──────── movie, show, booking, analytics
  middleware/          validate, errorHandler
  db/                  schema.sql, seed.js
```

MVC with a service layer: **controllers never contain SQL or business rules**, models never contain HTTP concepts. Validation happens at the edge — `validate()` replaces `req.body`/`params`/`query` with the *parsed* zod output, so controllers receive coerced types (numeric ids as numbers) and never re-parse strings.

### Redis plays two distinct roles

These are deliberately not conflated:

1. **Read-through cache** (`cache:*`) for the catalog and seat maps, with explicit invalidation on booking and cancellation.
2. **Seat locks with TTL expiry** (`lock:*`, `lockgroup:*`) — the concurrency mechanism. TTL expiry is what stops an abandoned checkout from holding seats forever.

### Concurrency

Double-booking is defended at three layers, deliberately:

- **Redis, atomic Lua.** Acquire sets every seat key with `SET NX` inside one script and rolls back if any collides, so two callers can never each hold a disjoint subset. Release is compare-and-delete: it deletes a seat key only if the stored value is still that caller's `lockId`, so a client whose lock already expired and was re-taken cannot erase the new holder's lock.
- **Postgres, `SELECT … FOR UPDATE`.** Serialises the transactions themselves, so the second booking reads `booked` rather than a stale `available`.
- **Postgres, partial unique index.** `booking_seats_one_active_per_seat` makes a seat physically unable to appear in two live bookings, even if the application logic above were bypassed.

Locks are also enumerated with `SCAN`, never `KEYS` — `KEYS` walks the whole keyspace on Redis's single thread and would stall the very lock operations it is racing against.

### Real-time

Events travel booking → **Redis pub/sub** → Socket.IO rooms, rather than calling `io.emit` directly. With multiple API instances behind a load balancer, only the node holding a given websocket can push to it, so events must go through Redis for every node to fan out to its own clients.

---

## Data model

`movies → shows → show_seats` is the spine. `seats` are the *physical* chairs of a `screen`, reused by every show on it; `show_seats` is the per-show instance that booking actually contends over and the authoritative record of availability.

`bookings ← booking_seats → show_seats`, where `booking_seats.active` mirrors the booking status so the partial unique index can be expressed without a subquery (Postgres forbids those in index predicates).

Seeded data is not decorative: it builds users with deliberately overlapping taste clusters and spreads bookings over the past 20 days, so the collaborative-filtering and recency signals have something real to work with.

---

## Configuration

| Variable | Default | Notes |
| --- | --- | --- |
| `PORT` | `4000` | 3000 left free for React |
| `DATABASE_URL` | `…@localhost:5433/movie_booking` | |
| `REDIS_URL` | `redis://localhost:6380` | |
| `CACHE_TTL_CATALOG` | `300` | Catalog cache seconds |
| `CACHE_TTL_SEATS` | `30` | Seat-map cache seconds |
| `SEAT_LOCK_TTL` | `120` | How long a hold survives |
| `CORS_ORIGIN` | `http://localhost:3000` | React dev server |
| `ANTHROPIC_API_KEY` | *(unset)* | Optional; enables LLM re-ranking |
