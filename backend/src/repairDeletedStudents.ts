/**
 * Release enrollment numbers still held by deleted student accounts.
 *
 * Deleting a student used to soft-delete the `users` row and leave the linked
 * `students` row untouched — including its enrollment number. Signup refuses a
 * number that is already claimed, so the person could never register again:
 * "An account with this enrollment number already exists", with no way forward.
 *
 * userService.deleteUser now releases the number as part of the delete. This
 * repairs the accounts deleted before that, and is safe to re-run.
 *
 * The profile row is kept and only flagged — applications and trainings point
 * at it, and removing it would orphan that history. Only the enrollment number
 * is freed.
 *
 *   npm run repair:deleted-students            # report only
 *   npm run repair:deleted-students -- --apply # make the change
 */
import mongoose from 'mongoose';
import { connectMongo, disconnectMongo } from './db/mongoose';
import { logger } from './config/logger';
import { nowIso } from './utils/ids';

async function main() {
  const apply = process.argv.includes('--apply');
  await connectMongo();
  const db = mongoose.connection.db;
  if (!db) throw new Error('No database connection');

  const deleted = await db.collection('users').find({ role: 'student', isDeleted: true }).toArray();
  let stuck = 0;
  let fixed = 0;

  for (const u of deleted as Array<Record<string, unknown>>) {
    const profile = await db.collection('students').findOne({
      $or: [{ id: u.studentId }, { userId: u.id }],
    });
    if (!profile) continue;

    const held = typeof profile.enrollmentNumber === 'string' && profile.enrollmentNumber.trim();
    if (!held) continue;

    stuck += 1;
    logger.info(`holding ${profile.enrollmentNumber} — ${String(u.email)}`);

    if (apply) {
      const ts = nowIso();
      await db.collection('students').updateOne(
        { _id: profile._id },
        { $set: { enrollmentNumber: null, isDeleted: true, deletedAt: ts, updatedAt: ts } },
      );
      fixed += 1;
    }
  }

  if (stuck === 0) {
    logger.info('No deleted student is holding an enrollment number. Nothing to repair.');
  } else if (apply) {
    logger.info(`Released ${fixed} enrollment number(s). Those students can register again.`);
  } else {
    logger.info(`${stuck} enrollment number(s) are held by deleted accounts.`);
    logger.info('Re-run with --apply to release them.');
  }

  await disconnectMongo();
}

main().catch((err) => {
  logger.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
