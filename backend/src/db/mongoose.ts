import mongoose from 'mongoose';
import { env } from '../config/env';
import { logger } from '../config/logger';

/**
 * Connect to the shared MongoDB Atlas database (parul_internship_system),
 * the SAME database used by the Internship Cell Portal.
 */
let connecting: Promise<typeof mongoose> | null = null;

// Resilience tuning for the shared Atlas cluster (M0 is TLS-flaky under load):
// small pool = fewer concurrent handshakes; retryReads recovers transient blips;
// a relaxed heartbeat reduces background connection churn.
const CONNECT_OPTIONS = {
  serverSelectionTimeoutMS: 15000,
  retryReads: true,
  maxPoolSize: 5,
  minPoolSize: 0,
  heartbeatFrequencyMS: 30000,
} as const;

const MAX_CONNECT_ATTEMPTS = 8;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function connectMongo(): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) return mongoose;
  if (connecting) return connecting;

  if (!env.mongoUri) {
    throw new Error('MONGODB_URI is not set. Configure it in backend/.env to use DB=mongo.');
  }

  // Retry with exponential backoff + jitter so a single flaky TLS handshake at
  // startup doesn't kill the process (Atlas M0 rejects handshakes under load).
  connecting = (async () => {
    for (let attempt = 1; attempt <= MAX_CONNECT_ATTEMPTS; attempt++) {
      try {
        const m = await mongoose.connect(env.mongoUri, {
          dbName: env.mongoDbName,
          ...CONNECT_OPTIONS,
        });
        logger.info(`MongoDB connected → ${env.mongoDbName}`);
        return m;
      } catch (err) {
        await mongoose.disconnect().catch(() => {});
        if (attempt >= MAX_CONNECT_ATTEMPTS) {
          connecting = null;
          logger.error(`MongoDB connection failed after ${MAX_CONNECT_ATTEMPTS} attempts`, { err });
          throw err;
        }
        const delay = Math.min(1000 * 2 ** (attempt - 1), 15000) + Math.floor(Math.random() * 500);
        logger.warn(
          `MongoDB connect attempt ${attempt}/${MAX_CONNECT_ATTEMPTS} failed; retrying in ${delay}ms`,
          { err: (err as Error)?.message },
        );
        await sleep(delay);
      }
    }
    // Unreachable — the loop either returns or throws on the final attempt.
    throw new Error('MongoDB connection: exhausted retries');
  })();

  return connecting;
}

export async function disconnectMongo(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
