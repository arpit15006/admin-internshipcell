/**
 * DESTRUCTIVE — wipes test/demo transactional data from the shared database.
 *
 * Deletes every document in: cells, students, applications, trainings,
 * notifications, emailLogs, internships, advertisements, sessions — and every
 * user whose role is `student` or `coordinator`. Admin and internship_cell
 * accounts, departments, institutes and settings are KEPT.
 *
 * The activity history — audit log, security events, rate-limit counters — is
 * kept by default, because an audit trail is normally never deleted. For a
 * go-live where that history is only test activity, add SEED_WIPE_LOGS=true
 * to clear it as well.
 *
 * This is the "clean slate before go-live" script. It is deliberately NOT part
 * of `seed:master`, which is safe to re-run against production.
 *
 * Refuses to run unless BOTH are set:
 *   SEED_WIPE_CONFIRM=WIPE-DEMO-DATA
 *   MONGODB_DB_NAME=<the exact database name you intend to wipe>
 *
 * Run: npm run seed:wipe-demo
 *      SEED_WIPE_LOGS=true npm run seed:wipe-demo   # also clear the history
 */
import mongoose from 'mongoose';
import { connectMongo } from './db/mongoose';
import { logger } from './config/logger';

const CONFIRM_TOKEN = 'WIPE-DEMO-DATA';

const COLLECTIONS = [
  'cells',
  'students',
  'applications',
  'trainings',
  'notifications',
  'emailLogs',
  'internships',
  'advertisements',
  'sessions',
];

/** Opt-in (SEED_WIPE_LOGS=true): the history, including legacy collection names. */
const LOG_COLLECTIONS = ['auditLogs', 'activityLogs', 'securityEvents', 'securityLogs', 'rateLimits'];

async function main() {
  if (process.env.SEED_WIPE_CONFIRM !== CONFIRM_TOKEN) {
    throw new Error(
      `Refusing to run. This script DELETES all applications, students, trainings and ` +
        `advertisements. Re-run with SEED_WIPE_CONFIRM=${CONFIRM_TOKEN} if that is what you want.`,
    );
  }
  const expectedDb = process.env.MONGODB_DB_NAME?.trim();
  if (!expectedDb) {
    throw new Error('Refusing to run: set MONGODB_DB_NAME to the exact database you intend to wipe.');
  }

  await connectMongo();
  const db = mongoose.connection.db;
  if (!db) throw new Error('No DB connection');
  if (db.databaseName !== expectedDb) {
    throw new Error(
      `Refusing to run: connected to "${db.databaseName}" but MONGODB_DB_NAME is "${expectedDb}".`,
    );
  }

  logger.warn(`Wiping demo data from database "${db.databaseName}"`);

  for (const col of COLLECTIONS) {
    try {
      const r = await db.collection(col).deleteMany({});
      logger.info(`Wiped ${col}: ${r.deletedCount} docs`);
    } catch {
      /* collection may not exist */
    }
  }

  if (process.env.SEED_WIPE_LOGS === 'true') {
    for (const col of LOG_COLLECTIONS) {
      try {
        const r = await db.collection(col).deleteMany({});
        logger.info(`Wiped ${col}: ${r.deletedCount} docs`);
      } catch {
        /* collection may not exist */
      }
    }
  } else {
    logger.info('Audit log and security events kept (set SEED_WIPE_LOGS=true to clear them too)');
  }

  const ru = await db.collection('users').deleteMany({ role: { $in: ['student', 'coordinator'] } });
  logger.info(`Wiped student/coordinator users: ${ru.deletedCount}`);

  // Coordinators are gone, so release the 1:1 department links they held —
  // otherwise departments keep pointing at user ids that no longer exist and
  // the Admin portal shows phantom "already assigned" departments.
  const rd = await db
    .collection('departments')
    .updateMany({ coordinatorId: { $ne: null } }, { $set: { coordinatorId: null, coordinatorName: null } });
  logger.info(`Released coordinator links on departments: ${rd.modifiedCount}`);

  logger.info('Demo-data wipe complete. Admin/officer accounts, departments, institutes and settings kept.');
  await mongoose.disconnect();
  process.exit(0);
}

main().catch((err) => {
  logger.error('Demo-data wipe failed', { err: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
