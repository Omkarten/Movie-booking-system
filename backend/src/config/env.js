import 'dotenv/config';

function int(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed)) throw new Error(`env ${name} must be an integer, got "${raw}"`);
  return parsed;
}

export const env = {
  port: int('PORT', 4000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',

  databaseUrl: process.env.DATABASE_URL ?? 'postgresql://mbs:mbs_password@localhost:5433/movie_booking',
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6380',

  cacheTtlCatalog: int('CACHE_TTL_CATALOG', 300),
  cacheTtlSeats: int('CACHE_TTL_SEATS', 30),
  seatLockTtl: int('SEAT_LOCK_TTL', 120),

  anthropicApiKey: process.env.ANTHROPIC_API_KEY || null,
  anthropicModel: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5',
};

export const isTest = env.nodeEnv === 'test';
