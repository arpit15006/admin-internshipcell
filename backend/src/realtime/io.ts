import type { Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { env } from '../config/env';
import { logger } from '../config/logger';

/**
 * Socket.IO server for the Super Admin Portal. Broadcasts `data:changed` events
 * on every shared-collection write (from any of the four portals) so admin
 * dashboards/lists refetch instantly. Modular: only the change-stream watcher
 * and services call emitChange().
 */
let io: SocketIOServer | null = null;

export function initSocket(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    path: '/socket.io',
    cors: { origin: env.frontendOrigin, credentials: true },
  });

  io.on('connection', (socket) => {
    logger.debug(`socket connected: ${socket.id}`);
    socket.on('disconnect', () => logger.debug(`socket disconnected: ${socket.id}`));
  });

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
