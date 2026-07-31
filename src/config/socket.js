import { Server } from 'socket.io';
import { env } from './env.js';

let io = null;

/**
 * Socket.IO server. Clients subscribe to narrow rooms rather than receiving a
 * global firehose:
 *   user:<id>  - booking confirmations / cancellations for that user
 *   show:<id>  - live seat-map deltas so an open seat picker updates itself
 */
export function initSocket(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: env.corsOrigin, methods: ['GET', 'POST'] },
  });

  io.on('connection', (socket) => {
    socket.on('subscribe:user', (userId) => {
      if (Number.isInteger(Number(userId))) socket.join(`user:${userId}`);
    });
    socket.on('subscribe:show', (showId) => {
      if (Number.isInteger(Number(showId))) socket.join(`show:${showId}`);
    });
    socket.on('unsubscribe:show', (showId) => socket.leave(`show:${showId}`));
  });

  return io;
}

export function getIo() {
  if (!io) throw new Error('Socket.IO accessed before initSocket()');
  return io;
}

/** True when a socket server exists — lets services no-op cleanly under tests. */
export function hasIo() {
  return io !== null;
}
