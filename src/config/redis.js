import Redis from 'ioredis';
import { env } from './env.js';

const baseOptions = {
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  retryStrategy: (times) => Math.min(times * 200, 2000),
};

/** Main client: caching, seat locks, publishing. */
export const redis = new Redis(env.redisUrl, baseOptions);

/**
 * A connection in subscriber mode cannot run normal commands, so pub/sub needs
 * its own client. Created lazily because only the event layer uses it.
 */
let subscriberInstance = null;
export function getSubscriber() {
  if (!subscriberInstance) {
    subscriberInstance = new Redis(env.redisUrl, baseOptions);
    subscriberInstance.on('error', (err) => console.error('[redis:sub] error', err.message));
  }
  return subscriberInstance;
}

redis.on('error', (err) => console.error('[redis] error', err.message));
redis.on('ready', () => console.log('[redis] connected'));

export async function closeRedis() {
  await redis.quit().catch(() => {});
  if (subscriberInstance) await subscriberInstance.quit().catch(() => {});
}
