import type { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { ACCESS_COOKIE, env } from '../config/env';
import { logger } from '../config/logger';
import { verifyAccessToken } from '../utils/auth';
import { repos } from '../repositories';

/**
 * Socket.IO server for the Super Admin Portal. Broadcasts `data:changed` events
 * on every shared-collection write (from any of the four portals) so admin
 * dashboards/lists refetch instantly. Modular: only the change-stream watcher
 * and services call emitChange().
 */
let io: SocketIOServer | null = null;

/** The value of one cookie from a raw Cookie header. */
function readCookie(header: string | undefined, name: string): string | null {
  for (const part of (header ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** How often live sockets are re-checked (token expiry, revoked session). */
const SWEEP_MS = 60_000;

export function initSocket(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    path: '/socket.io',
    cors: { origin: env.frontendOrigin, credentials: true },
  });

  // Signed-in admins only, with the same checks as requireAuth +
  // requireRole('admin'): a valid access cookie, the admin role, and a session
  // row that has not been revoked (force logout, password reset).
  io.use((socket, next) => {
    const token = readCookie(socket.handshake.headers.cookie, ACCESS_COOKIE);
    if (!token) return next(new Error('unauthorized'));
    let payload: ReturnType<typeof verifyAccessToken> & { exp?: number };
    try {
      payload = verifyAccessToken(token);
    } catch {
      return next(new Error('unauthorized'));
    }
    if (payload.role !== 'admin' || !payload.sid) return next(new Error('forbidden'));
    repos.sessions
      .findById(payload.sid)
      .then((session) => {
        if (!session || session.revoked) return next(new Error('unauthorized'));
        socket.data.exp = payload.exp ?? 0;
        socket.data.sid = payload.sid;
        return next();
      })
      .catch(() => next(new Error('unauthorized')));
  });

  io.on('connection', (socket) => {
    logger.debug(`socket connected: ${socket.id}`);
    socket.on('disconnect', () => logger.debug(`socket disconnected: ${socket.id}`));
  });

  // A socket outlives the access token it was opened with, and a force logout
  // only revokes the session row. Re-check both every minute; the client
  // reconnects with the renewed cookie when it is still signed in.
  const sweep = setInterval(() => {
    const now = Math.floor(Date.now() / 1000);
    for (const socket of io?.sockets.sockets.values() ?? []) {
      if (socket.data.exp && socket.data.exp <= now) {
        socket.disconnect(true);
        continue;
      }
      const sid = socket.data.sid as string | undefined;
      if (!sid) continue;
      repos.sessions
        .findById(sid)
        .then((session) => {
          if (!session || session.revoked) socket.disconnect(true);
        })
        .catch(() => undefined);
    }
  }, SWEEP_MS);
  sweep.unref();

  logger.info('Socket.IO initialized (path=/socket.io)');
  return io;
}

export interface ChangePayload {
  resource: string;
  action: string;
  id?: string;
}

export function emitChange(payload: ChangePayload): void {
  io?.emit('data:changed', payload);
}

export function getIo(): SocketIOServer | null {
  return io;
}
