/**
 * Unit tests for the pure logic that is easy to get wrong and expensive to
 * catch at runtime: refund tier boundaries and edge-case input validation.
 *
 * Postgres and Redis are mocked out so `npm test` needs no running services.
 * The end-to-end path is covered separately by `npm run smoke`.
 */
import { describe, it, expect, vi } from 'vitest';

// booking.service.js pulls in the db pool and the Redis client at import time;
// neither is exercised by resolveRefund, so they are stubbed to keep the suite
// offline and free of open handles.
vi.mock('../src/config/db.js', () => ({
  pool: { query: vi.fn(), connect: vi.fn() },
  query: vi.fn(),
  withTransaction: vi.fn(),
  closeDb: vi.fn(),
}));
vi.mock('../src/config/redis.js', () => ({
  redis: { defineCommand: vi.fn(), get: vi.fn(), set: vi.fn(), del: vi.fn(), scanStream: vi.fn() },
  getSubscriber: vi.fn(),
  closeRedis: vi.fn(),
}));

const { resolveRefund } = await import('../src/services/booking.service.js');
const { lockSeatsBodySchema, createBookingBodySchema } = await import('../src/validators/booking.validators.js');
const { ApiError } = await import('../src/utils/ApiError.js');

describe('refund policy', () => {
  it('refunds in full when the show is more than 24h away', () => {
    expect(resolveRefund(500, 48)).toMatchObject({ refund_percent: 100, refund_amount: 500 });
  });

  it('refunds half inside the 2h-24h window', () => {
    expect(resolveRefund(500, 5)).toMatchObject({ refund_percent: 50, refund_amount: 250 });
  });

  it('rejects a cancellation inside the 2h cutoff', () => {
    expect(() => resolveRefund(500, 1)).toThrow(ApiError);
    try {
      resolveRefund(500, 1);
    } catch (err) {
      expect(err.status).toBe(422);
      // The client needs the policy to explain the refusal, not just a message.
      expect(err.details.policy.length).toBeGreaterThan(0);
    }
  });

  // The tier boundaries are the whole point of the rule, so pin them exactly.
  it.each([
    [24.0001, 100],
    [24, 50],
    [23.9, 50],
    [2.0001, 50],
    [2, 50],
  ])('at %sh until showtime refunds %i%%', (hours, percent) => {
    expect(resolveRefund(100, hours).refund_percent).toBe(percent);
  });

  it.each([1.999, 0, -5])('refuses at %sh (past the cutoff, or already started)', (hours) => {
    expect(() => resolveRefund(100, hours)).toThrow(ApiError);
  });

  it('does not let a near-miss round up into a refund', () => {
    // 1.999h reports as "2" once rounded; the policy must run on the raw value.
    expect(() => resolveRefund(100, 1.999)).toThrow(ApiError);
  });
});

describe('lock request validation', () => {
  const valid = { show_id: 1, seat_ids: [10, 11], user_id: 3 };

  it('accepts a well-formed request', () => {
    expect(lockSeatsBodySchema.safeParse(valid).success).toBe(true);
  });

  it('rejects an empty seat selection', () => {
    expect(lockSeatsBodySchema.safeParse({ ...valid, seat_ids: [] }).success).toBe(false);
  });

  it('rejects duplicate seats', () => {
    // Duplicates would make the lock count disagree with the seat count and
    // could double-charge the same chair.
    expect(lockSeatsBodySchema.safeParse({ ...valid, seat_ids: [10, 10] }).success).toBe(false);
  });

  it('rejects an oversized selection', () => {
    const many = Array.from({ length: 11 }, (_, i) => i + 1);
    expect(lockSeatsBodySchema.safeParse({ ...valid, seat_ids: many }).success).toBe(false);
  });

  it('rejects non-positive and non-integer ids', () => {
    expect(lockSeatsBodySchema.safeParse({ ...valid, show_id: 0 }).success).toBe(false);
    expect(lockSeatsBodySchema.safeParse({ ...valid, seat_ids: [1.5] }).success).toBe(false);
  });
});

describe('booking request validation', () => {
  const valid = { user_id: 1, show_id: 1, seat_ids: [10], lock_id: '3f2504e0-4f89-41d3-9a0c-0305e82c3301' };

  it('accepts a well-formed request', () => {
    expect(createBookingBodySchema.safeParse(valid).success).toBe(true);
  });

  it('requires lock_id — booking without proving a live hold is the bug this prevents', () => {
    const { lock_id: _omitted, ...withoutLock } = valid;
    expect(createBookingBodySchema.safeParse(withoutLock).success).toBe(false);
  });
});
