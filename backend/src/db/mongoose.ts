import mongoose from 'mongoose';
import { env } from '../config/env';
import { logger } from '../config/logger';

/**
 * Connect to the shared MongoDB Atlas database (parul_internship_system),
 * the SAME database used by the Internship Cell Portal.
 */
let connecting: Promise<typeof mongoose> | null = null;

export async function connectMongo(): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) return mongoose;
  if (connecting) return connecting;

  if (!env.mongoUri) {
    throw new Error('MONGODB_URI is not set. Configure it in backend/.env to use DB=mongo.');
  }

  connecting = mongoose
    .connect(env.mongoUri, {
      dbName: env.mongoDbName,
      serverSelectionTimeoutMS: 15000,
    })
    .then((m) => {
      logger.info(`MongoDB connected → ${env.mongoDbName}`);
      return m;
    })
    .catch((err) => {
      connecting = null;
      logger.error('MongoDB connection failed', { err });
      throw err;
    });

  return connecting;
}

export async function disconnectMongo(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
