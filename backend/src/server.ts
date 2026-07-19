import { createServer } from 'http';
import { createApp } from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { connectMongo } from './db/mongoose';
import { initSocket } from './realtime/io';
import { startChangeStream } from './realtime/changeStream';
import { verifyEmailTransport } from './email/mailer';

async function bootstrap() {
  if (env.db === 'mongo') {
    await connectMongo();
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

  const shutdown = (signal: string) => {
    logger.info(`Received ${signal}, shutting down`);
    server.close(() => process.exit(0));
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
