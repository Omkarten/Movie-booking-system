import http from 'node:http';

import { createApp } from './app.js';
import { env } from './config/env.js';
import { initSocket } from './config/socket.js';
import { closeDb, pool } from './config/db.js';
import { closeRedis, redis } from './config/redis.js';
import { startEventBridge } from './services/event.service.js';

const app = createApp();
const httpServer = http.createServer(app);

initSocket(httpServer);

async function start() {
  // Fail fast and loudly: a backend that boots without its datastores just
  // turns every request into a confusing 500 later.
  try {
    await pool.query('SELECT 1');
    console.log('[db] connected');
  } catch (err) {
    console.error('[db] connection failed:', err.message);
    console.error('     Is Postgres up? Try: sudo docker compose up -d');
    process.exit(1);
  }

  try {
    await redis.ping();
  } catch (err) {
    console.error('[redis] connection failed:', err.message);
    console.error('     Is Redis up? Try: sudo docker compose up -d');
    process.exit(1);
  }

  await startEventBridge();

  httpServer.listen(env.port, () => {
    console.log(`[server] listening on http://localhost:${env.port} (${env.nodeEnv})`);
  });
}

async function shutdown(signal) {
  console.log(`\n[server] ${signal} received, shutting down`);
  httpServer.close();
  await closeRedis();
  await closeDb();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

start();
