# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## `requirements.txt` is not a dependency file

Despite the name, `requirements.txt` holds the **assignment specification** in prose/XML-tag form. Do not `pip install -r requirements.txt` and do not overwrite it with a dependency list. This is a Node project; dependencies live in `package.json`.

## Commands

```bash
sudo docker compose up -d     # Postgres :5433, Redis :6380
npm run db:seed               # drop + recreate schema, load demo data
npm run dev                   # nodemon, http://localhost:4000
npm start                     # plain node
npm test                      # vitest unit tests (no services needed - db/redis are mocked)
npm run smoke                 # end-to-end run of all 7 APIs (server must be up)
npx vitest run -t 'refund'    # single test by name
```

Docker on this machine needs `sudo` (the user is not in the `docker` group), so the datastores cannot be started from inside an agent session — ask the user to run it.

Non-default host ports are deliberate: **4000** for the API (3000 is the React dev server), **5433** for Postgres and **6380** for Redis (so a locally-installed Postgres/Redis is not shadowed). Anything already bound to 5433/6380 will make `docker compose up` fail.

## Architecture

MVC plus a service layer. Requests flow `routes → validators (zod) → controllers → services → models → SQL`. Controllers hold no SQL and no business rules; models hold no HTTP concepts.

`validate({ body, params, query })` **replaces** each request part with the parsed zod output, so controllers receive coerced types (path ids arrive as numbers). Never re-parse in a controller.

Every response is enveloped: `{ success, data, meta }`, or `{ success: false, error: { code, message, details } }`. Throw `ApiError.*` for client-facing failures; anything else reaching the error middleware is treated as a bug and becomes a 500.

### Exactly 7 APIs — this is a hard maximum

The spec caps the API count at 7 and all 7 are used. **Adding an eighth endpoint violates the assignment.** Extend an existing endpoint instead.

1. `GET /api/movies` · 2. `GET /api/shows/:showId/seats` · 3. `POST /api/seats/lock` · 4. `POST /api/bookings` · 5. `POST /api/bookings/:bookingId/cancel` · 6. `POST /api/bookings/:bookingId/confirmation-event` · 7. `GET /api/recommendations/:userId`

(`GET /health` is infrastructure, not an assignment API.)

### `seat_ids` always means `show_seats.id`

The single most confusing thing in this codebase. `seats` are the *physical* chairs of a screen, shared by every show on it; `show_seats` is the per-show instance and the authoritative record of availability. Locking or booking a `seats.id` would block the same chair across unrelated screenings.

### Redis has two separate roles — do not conflate them

- **Read-through cache** (`cache:*`) via `cached()` in `src/utils/cache.js`, invalidated explicitly on booking and cancellation.
- **Seat locks with TTL** (`lock:*`, `lockgroup:*`) in `src/services/lock.service.js` — the concurrency mechanism. TTL expiry is what stops an abandoned checkout from holding seats forever.

Every Redis key is declared in the `keys` registry in `src/utils/cache.js`. Add new keys there, never inline — the registry is what makes missed invalidation reviewable.

**Live locks must never be written into a cached payload.** `seat.service.js` reads the cached DB seat map, then overlays `getLockedSeatIds()` fresh on every request. Caching a hold would serve seats as held after they expired, or free while someone is checking out.

### Concurrency: three layers, all load-bearing

1. **Atomic Lua in Redis.** Acquire sets all seat keys with `SET NX` in one script and rolls back if any collides — separate awaited SETs would let two callers each win a disjoint subset. Release is **compare-and-delete**: only deletes a key whose value is still that caller's `lockId`, so a late release from an expired holder cannot erase the new holder's lock.
2. **`SELECT … FOR UPDATE`** in the booking transaction — the real serialisation point, since Redis holds are advisory and can expire mid-flight.
3. **Partial unique index** `booking_seats_one_active_per_seat` — the database-level backstop.

Enumerate locks with `SCAN`, never `KEYS`.

### Ordering rules that must not be rearranged

In `booking.service.js`, everything after the transaction commits (release locks, invalidate caches, publish event) runs behind an `afterCommit` guard that logs and swallows. The booking is already durable at that point, so those steps must never fail the request. Releasing *before* commit opens a window where seats look free but are about to be taken; publishing before it announces a booking a rollback could erase.

Cancellation **must** set `booking_seats.active = FALSE`. That column exists only so the partial unique index can avoid a subquery (Postgres forbids those in index predicates); skipping it permanently blocks those seats from resale.

### Real-time

Events go booking → **Redis pub/sub** → Socket.IO rooms, never `io.emit` directly: with multiple API instances only the node holding a websocket can push to it. Rooms are `user:<id>` (`booking:confirmed`, `booking:cancelled`) and `show:<id>` (`seats:updated`).

### AI recommendations

`recommendation.service.js` scores candidates on CF co-booking (0.40), genre affinity (0.30), recency-weighted trend (0.20) and rating (0.10), each normalised to 0–1 first; cold-start users re-weight to trend 0.70 / rating 0.30. `ai.service.js` optionally re-ranks the top candidates via the Claude API when `ANTHROPIC_API_KEY` is set.

**The endpoint must keep working with no API key** — that is the default state of this environment. Every LLM failure maps to an `ai_fallback_reason` and returns the algorithmic ranking; an AI outage must never become a 500. The LLM only re-orders and annotates already-scored candidates, it never selects what is recommended.
