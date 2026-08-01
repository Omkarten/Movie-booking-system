import { randomUUID } from 'node:crypto';

import { redis } from '../config/redis.js';
import { keys } from '../utils/cache.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Seat locks — the concurrency primitive the whole booking flow rests on.
 *
 * TERMINOLOGY, because it is the one genuinely confusing part of the contract:
 * everywhere in this file (and in the public API's `seat_ids`) a "seat id" is a
 * `show_seats.id` — the PER-SHOW seat instance — NOT a `seats.id` (the physical
 * chair, which is shared by every show on that screen). Locking `seats.id`
 * would wrongly block the same chair across unrelated screenings.
 *
 * Two kinds of key are written, both at the same TTL:
 *   - one seat key per seat, `lock:show:<showId>:seat:<showSeatId>` -> lockId.
 *     Its EXISTENCE is what makes a seat unavailable to everyone else, and its
 *     VALUE is what proves who the holder is.
 *   - one group key, `lockgroup:<lockId>` -> JSON { showId, userId, showSeatIds }.
 *     This is what booking reads to prove the caller owns the hold rather than
 *     merely knowing which seats are locked.
 *
 * Both expire together, so an abandoned checkout frees its seats on its own.
 */

/* ------------------------------------------------------------------ *
 * Lua scripts
 *
 * Every multi-key mutation below is one script, because Redis runs a
 * script to completion without interleaving any other client's commands.
 * That atomicity is the entire point: a sequence of separate awaited
 * commands from Node has a gap between each round trip, and a competing
 * request can slip into any of those gaps.
 * ------------------------------------------------------------------ */

/**
 * ACQUIRE — all-or-nothing.
 *
 * KEYS[1]      group key
 * KEYS[2..n]   one seat key per requested seat, in request order
 * ARGV[1]      lockId          ARGV[2] ttl seconds     ARGV[3] group payload JSON
 * returns      [] on success, otherwise the 1-based positions of the seats that
 *              collided (mapped back to seat ids by the caller)
 *
 * Race defended against: two users select overlapping seats at the same instant.
 * Done as N separate awaited `SET NX` calls, both could win a disjoint subset —
 * A holds seat 5, B holds seat 6, both then fail to complete and both roll back,
 * or worse, both proceed believing they hold the full set. Here the SETs and the
 * rollback happen inside one uninterruptible script, so exactly one caller can
 * ever come away holding the whole group.
 *
 * The rollback uses a plain DEL rather than compare-and-delete on purpose: those
 * keys were created by *this* script microseconds earlier and no other client has
 * been able to run since, so their value cannot yet be anyone else's lockId.
 */
const ACQUIRE_LUA = `
local lockId    = ARGV[1]
local ttl       = tonumber(ARGV[2])
local groupJson = ARGV[3]

local acquired = {}
local collided = {}

for i = 2, #KEYS do
  -- SET .. NX returns a status reply (truthy) when it took the key, nil when
  -- the key already existed, i.e. when somebody else is holding that seat.
  if redis.call('SET', KEYS[i], lockId, 'NX', 'EX', ttl) then
    acquired[#acquired + 1] = KEYS[i]
  else
    collided[#collided + 1] = i - 1
  end
end

if #collided > 0 then
  for i = 1, #acquired do
    redis.call('DEL', acquired[i])
  end
  return collided
end

redis.call('SET', KEYS[1], groupJson, 'EX', ttl)
return {}
`;

/**
 * VERIFY — atomic snapshot of the group key plus every seat key.
 *
 * KEYS[1]      group key
 * KEYS[2..n]   seat keys
 * returns      [0, ''] when the group key is gone, otherwise
 *              [1, groupJson, seatValue...] with '' standing in for a missing key
 *
 * Reading these one at a time could straddle an expiry and produce a snapshot
 * that never actually existed (group still alive, seats already gone, or the
 * reverse). Missing values are returned as '' rather than nil because a nil
 * inside a Lua table truncates the reply array at that point.
 */
const VERIFY_LUA = `
local group = redis.call('GET', KEYS[1])
if not group then
  return {0, ''}
end

local out = {1, group}
for i = 2, #KEYS do
  out[#out + 1] = redis.call('GET', KEYS[i]) or ''
end
return out
`;

/**
 * RELEASE — compare-and-delete.
 *
 * KEYS[1]      group key
 * KEYS[2..n]   seat keys
 * ARGV[1]      lockId
 * returns      how many seat keys were actually released
 *
 * Race defended against: the classic stale-holder delete. Client A's lock
 * expires; client B immediately re-locks the same seat; A then finishes and
 * releases. A blind DEL would erase *B's* live lock, leaving the seat looking
 * free while B is mid-checkout, and a third client could then book it out from
 * under B. Deleting only when the stored value is still A's own lockId makes a
 * late release a harmless no-op.
 *
 * The group key is exempt: its name already embeds the lockId, so it cannot
 * belong to anyone else.
 */
const RELEASE_LUA = `
local lockId = ARGV[1]
local released = 0

for i = 2, #KEYS do
  if redis.call('GET', KEYS[i]) == lockId then
    released = released + redis.call('DEL', KEYS[i])
  end
end

redis.call('DEL', KEYS[1])
return released
`;

// Registered once per process. defineCommand ships the script via EVALSHA and
// transparently re-uploads it if the server was flushed, so the full script body
// is not on the wire for every lock attempt. numberOfKeys is deliberately
// omitted: the key count varies with the size of the seat selection, so it is
// passed as the first argument at call time.
if (!redis.acquireSeatLocksScript) {
  redis.defineCommand('acquireSeatLocksScript', { lua: ACQUIRE_LUA });
  redis.defineCommand('verifySeatLocksScript', { lua: VERIFY_LUA });
  redis.defineCommand('releaseSeatLocksScript', { lua: RELEASE_LUA });
}

/* ------------------------------------------------------------------ *
 * Public interface
 * ------------------------------------------------------------------ */

/**
 * Every `show_seats.id` under this show that currently has a live lock.
 *
 * Enumerated with SCAN (via scanStream), never KEYS. KEYS walks the entire
 * keyspace in one uninterruptible pass on Redis's single thread, so on a
 * production-sized instance it stalls every other client — including the seat
 * locks this very request is racing for. SCAN is cursor-based: it returns a
 * bounded slice per round trip and lets other commands run in between. The
 * trade-off is that SCAN only guarantees to return keys present for the whole
 * iteration, which is exactly right here — a lock that appears or expires
 * mid-scan is genuinely ambiguous, and the authoritative check is the atomic
 * acquire, not this advisory overlay.
 *
 * @returns {Promise<Set<number>>}
 */
export async function getLockedSeatIds(showId) {
  const locked = new Set();
  const pattern = keys.seatLock(showId, '*');

  try {
    const stream = redis.scanStream({ match: pattern, count: 100 });

    for await (const batch of stream) {
      for (const key of batch) {
        // SCAN can hand back the same key twice across cursor iterations; the
        // Set absorbs that.
        const id = Number.parseInt(key.slice(key.lastIndexOf(':') + 1), 10);
        if (Number.isInteger(id)) locked.add(id);
      }
    }
  } catch (err) {
    // Degrade rather than fail: this only decorates the seat map. `booked` seats
    // still come from Postgres and remain correct, and nobody can actually take
    // a seat without acquireSeatLocks succeeding, which needs the same Redis.
    console.error(`[lock] scan failed for show ${showId}:`, err.message);
  }

  return locked;
}

/**
 * Atomically take all seats or none.
 *
 * @throws {ApiError} 409 listing the seat ids somebody else is already holding.
 */
export async function acquireSeatLocks({ showId, showSeatIds, userId, ttlSeconds }) {
  const lockId = randomUUID();
  const groupKey = keys.lockGroup(lockId);
  const seatKeys = showSeatIds.map((seatId) => keys.seatLock(showId, seatId));
  const payload = JSON.stringify({ showId, userId, showSeatIds });

  const collidedPositions = await redis.acquireSeatLocksScript(
    seatKeys.length + 1,
    groupKey,
    ...seatKeys,
    lockId,
    String(ttlSeconds),
    payload,
  );

  if (collidedPositions.length > 0) {
    const heldByOthers = collidedPositions.map((pos) => showSeatIds[Number(pos) - 1]);
    throw ApiError.conflict('Some seats are already held by another user', {
      seat_ids: heldByOthers,
      hint: 'Refresh the seat map and pick different seats.',
    });
  }

  return {
    lockId,
    showId,
    showSeatIds,
    expiresAt: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
    ttlSeconds,
  };
}

/**
 * Prove the caller still legitimately holds every seat in the group. Resolves
 * on success; throws otherwise.
 *
 * The two failure modes are deliberately different HTTP statuses because they
 * are different situations for the client:
 *   410 Gone     — the hold timed out. Nothing is wrong with the request; the
 *                  user simply took too long and must re-lock (and the seats may
 *                  be gone by now).
 *   409 Conflict — a lock exists but it is not for these seats / this user /
 *                  this show. That is a mismatched or tampered-with request, or
 *                  a seat that expired and was re-taken by someone else. Retrying
 *                  the same call unchanged will never start working.
 * Collapsing them into one status would leave the frontend unable to tell
 * "reopen seat selection" from "this request is wrong".
 */
export async function verifyLocks({ lockId, showId, showSeatIds, userId }) {
  const groupKey = keys.lockGroup(lockId);
  const seatKeys = showSeatIds.map((seatId) => keys.seatLock(showId, seatId));

  const reply = await redis.verifySeatLocksScript(seatKeys.length + 1, groupKey, ...seatKeys, lockId);

  const [found, groupJson, ...seatValues] = reply;
  if (Number(found) !== 1) {
    throw ApiError.gone('Your seat hold has expired. Please select your seats again.', {
      lock_id: lockId,
    });
  }

  let group;
  try {
    group = JSON.parse(groupJson);
  } catch {
    throw ApiError.conflict('Seat hold is corrupt and cannot be honoured', { lock_id: lockId });
  }

  if (Number(group.showId) !== Number(showId)) {
    throw ApiError.conflict('This seat hold belongs to a different show', {
      lock_id: lockId,
      expected_show_id: group.showId,
    });
  }

  if (Number(group.userId) !== Number(userId)) {
    throw ApiError.conflict('This seat hold belongs to a different user', { lock_id: lockId });
  }

  // Set equality, not array equality: the client may legitimately send the seats
  // back in a different order, but must not add or drop any.
  const held = new Set((group.showSeatIds ?? []).map(Number));
  const requested = showSeatIds.map(Number);
  const mismatched = requested.filter((id) => !held.has(id));
  if (mismatched.length > 0 || held.size !== requested.length) {
    throw ApiError.conflict('Requested seats do not match the seats you are holding', {
      lock_id: lockId,
      held_seat_ids: [...held],
      requested_seat_ids: requested,
      ...(mismatched.length > 0 ? { unheld_seat_ids: mismatched } : {}),
    });
  }

  // The group key can outlive an individual seat key only if something deleted
  // that seat key out of band, so treat a missing/foreign value as a lost seat.
  const lostSeatIds = requested.filter((_, i) => seatValues[i] !== lockId);
  if (lostSeatIds.length > 0) {
    throw ApiError.conflict('Your hold on some seats was lost', { seat_ids: lostSeatIds });
  }
}

/**
 * Drop a hold. Best-effort by design and never throws: the only callers are
 * post-commit cleanup paths, where the booking is already durable and a failed
 * release costs nothing worse than seats staying held until their TTL expires.
 */
export async function releaseLocks({ lockId, showId, showSeatIds }) {
  if (!lockId) return 0;

  try {
    const groupKey = keys.lockGroup(lockId);
    const seatKeys = (showSeatIds ?? []).map((seatId) => keys.seatLock(showId, seatId));
    return await redis.releaseSeatLocksScript(seatKeys.length + 1, groupKey, ...seatKeys, lockId);
  } catch (err) {
    console.error(`[lock] release failed for ${lockId}:`, err.message);
    return 0;
  }
}
