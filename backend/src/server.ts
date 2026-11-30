import { createServer } from 'http';
import mongoose from 'mongoose';
import { createApp } from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { connectMongo } from './db/mongoose';
import { initSocket, getIo } from './realtime/io';
import { startChangeStream, stopChangeStream } from './realtime/changeStream';
import { verifyEmailTransport } from './email/mailer';
import { seedIncidents } from './services/problemService';

async function bootstrap() {
  if (env.db === 'mongo') {
    await connectMongo();
    // Problem Log → Incident history: add the built-in entries once (insert-only).
    await seedIncidents().catch((err) => logger.warn('Could not seed the incident history', { err }));
  }

  // Verify the email transport at startup. Non-fatal: on failure the server keeps
  // serving with email gracefully disabled (every send is logged as failed).
  void verifyEmailTransport();

  const app = createApp();
  const server = createServer(app);

  // Real-time layer: Socket.IO + MongoDB change stream broadcasting.
  initSocket(server);
  if (env.db === 'mongo') {
    startChangeStream();
  }

  server.listen(env.port, () => {
    logger.info(`Admin Portal backend listening on http://localhost:${env.port} (db=${env.db})`);
  });

  // Graceful shutdown. Socket.IO holds long-lived connections that never close
  // on their own, so server.close() alone would hang until PM2's kill_timeout
  // SIGKILLed us — every reload was a hard kill, not a drain. Order matters:
  // stop the change stream (so its error handler cannot schedule a reconnect on
  // a dying process), disconnect sockets, drain HTTP, then close Mongo.
  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`Received ${signal}, shutting down`);

    stopChangeStream();
    getIo()?.close();

    server.close(() => {
      void mongoose.connection
        .close(false)
        .catch(() => {})
        .finally(() => process.exit(0));
    });

    // Failsafe: never let a stuck connection hold the process open past PM2's
    // kill_timeout (12s) — exit ourselves first so the restart stays clean.
    setTimeout(() => {
      logger.warn('Shutdown timed out — forcing exit');
      process.exit(1);
    }, 10_000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

process.on('unhandledRejection', (reason) => logger.error('unhandledRejection', { reason }));
process.on('uncaughtException', (err) => logger.error('uncaughtException', { err }));

bootstrap().catch((err) => {
  logger.error('Failed to start backend', { err });
  process.exit(1);
});
