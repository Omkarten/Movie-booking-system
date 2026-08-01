# Movie Ticket Booking System

Full-stack movie ticket booking application: an Express/Postgres/Redis backend and a
React (Vite) frontend, in one repository.

```
backend/    Express MVC API - Postgres, Redis, Socket.IO   -> http://localhost:4000
frontend/   SilverScreen React UI - Vite, Tailwind         -> http://localhost:5173
```

Each side keeps its own `package.json` and is installed and run independently.

## Prerequisites

Node 20+ and Docker.

```bash
cd backend
docker compose up -d      # Postgres on :5433, Redis on :6380
```

The non-default ports are deliberate: **5433** and **6380** so a locally installed
Postgres or Redis is not shadowed, and **4000** for the API. The UI runs on Vite's
default **5173**; port 3000 is avoided because it is commonly occupied (on this
machine, by Grafana). If you move the UI port, update `CORS_ORIGIN` in
`backend/.env` to match.

## Running

Two terminals.

```bash
# terminal 1 - API
cd backend
npm install
cp .env.example .env
npm run db:seed        # drop + recreate schema, load the demo catalog
npm run dev            # http://localhost:4000

# terminal 2 - UI
cd frontend
npm install
npm run dev            # http://localhost:5173
```

The Vite dev server proxies `/api` and `/socket.io` to port 4000, so the browser
makes same-origin requests and no CORS configuration is needed in development.

## The 7 APIs

The assignment caps the API count at **7**, and all 7 are used. Adding an eighth
violates the spec — extend an existing endpoint instead.

| # | Endpoint | Demonstrates |
|---|----------|--------------|
| 1 | `GET /api/movies` | Read-through Redis cache, SQL filtering |
| 2 | `GET /api/shows/:showId/seats` | Cached seat map with live lock overlay |
| 3 | `POST /api/seats/lock` | Atomic Redis seat holds with TTL expiry |
| 4 | `POST /api/bookings` | Transactional booking, `SELECT … FOR UPDATE` |
| 5 | `POST /api/bookings/:bookingId/cancel` | Time-based refund policy, seat release |
| 6 | `POST /api/bookings/:bookingId/confirmation-event` | Redis pub/sub → Socket.IO |
| 7 | `GET /api/recommendations/:userId` | Hybrid CF/trend scoring, optional LLM re-rank |

`GET /health` is infrastructure, not one of the seven.

See `backend/README.md` for request/response detail and `instructions.txt` for the
original assignment brief.

## Notable behaviour

**Seat ids.** Everything the lock and booking APIs accept as `seat_ids` are
`show_seats.id` values — the per-show seat instance — never the physical `seats.id`,
which is shared by every show on a screen.

**Concurrency.** Three independent layers: an atomic Lua script for Redis lock
acquisition, `SELECT … FOR UPDATE` inside the booking transaction as the real
serialisation point, and a partial unique index as the database-level backstop.

**AI recommendations.** The endpoint works with no API key — that is the default
state. Scoring is algorithmic (co-booking, genre affinity, recency-weighted trend,
rating); setting `ANTHROPIC_API_KEY` additionally lets Claude re-rank and annotate the
already-scored candidates. Every LLM failure falls back to the algorithmic ranking.

## Known limitations

- **Bookings list is per-browser.** The 7-API cap leaves no "list my bookings"
  endpoint, so `My Bookings` is a `localStorage` journal of bookings made in that
  browser. The bookings themselves live in Postgres; they are simply not
  re-enumerable from another device.
- **Redis monitor is derived, not queried.** The drawer reconstructs cache and lock
  activity from `meta.cached` and lock TTLs on real responses, again because an
  eighth endpoint is not permitted. "Flush" resets that view, not the server.
- **No authentication.** The user is a dropdown with two seeded ids, which exists to
  demo lock contention between two sessions.

## Tests

```bash
cd backend
npm test               # vitest, db/redis mocked - no services needed
npm run smoke          # end-to-end pass over all 7 APIs, server must be up
```
