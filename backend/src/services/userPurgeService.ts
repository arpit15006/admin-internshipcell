import fs from 'fs/promises';
import path from 'path';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { repos } from '../repositories';
import { NotFoundError, ValidationError } from '../utils/errors';
import { recordAudit } from './auditService';
import { notify } from './notificationService';
import type { ActorContext } from './context';

export interface PurgeSummary {
  role: string;
  applications: number;
  trainings: number;
  notifications: number;
  sessions: number;
  files: number;
}

type Doc = Record<string, unknown>;
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

/** Delete one generated file under `base`, by its stored name only (never a path out of it). */
async function removeFile(base: string, stored: unknown): Promise<boolean> {
  const name = str(stored);
  if (!name) return false;
  try {
    await fs.unlink(path.join(base, path.basename(name)));
    return true;
  } catch {
    return false; // already gone, or this machine does not hold it
  }
}

/**
 * Permanently delete a user and everything that belongs only to them.
 *
 * - student: the user, their student profile, every application and its
 *   training, their notifications and the PDFs generated for them;
 * - coordinator: the user and their notifications; their department is freed;
 * - internship_cell: the user and their sessions. Advertisements they posted
 *   stay: they belong to the Internship Cell, not to the officer.
 *
 * Admin accounts are never purged. Email logs and audit logs are history and
 * are kept; the purge itself is audited with what was removed.
 *
 * This reaches collections other portals own (applications, trainings,
 * students). It is the one sanctioned exception: an administrator removing a
 * person outright, which no single owning portal can do.
 */
export async function purgeUser(actor: ActorContext, id: string): Promise<PurgeSummary> {
  const db = mongoose.connection.db;
  if (!db) throw new Error('No database connection');
  const users = db.collection<Doc>('users');
  const user = await users.findOne({ id });
  if (!user) throw new NotFoundError('User');
  const role = String(user.role ?? '');
  if (role === 'admin') throw new ValidationError('Administrator accounts cannot be permanently deleted.');
  if (id === actor.userId) throw new ValidationError('You cannot permanently delete your own account.');

  const summary: PurgeSummary = { role, applications: 0, trainings: 0, notifications: 0, sessions: 0, files: 0 };
  const recipientIds = [id];

  if (role === 'student') {
    const studentRows = await db
      .collection<Doc>('students')
      .find({ $or: [{ userId: id }, ...(str(user.studentId) ? [{ id: user.studentId }] : [])] })
      .toArray();
    const studentIds = [...new Set([str(user.studentId), ...studentRows.map((s) => str(s.id))].filter(Boolean))] as string[];
    recipientIds.push(...studentIds);

    const apps = await db
      .collection<Doc>('applications')
      .find({ $or: [{ userId: id }, ...(studentIds.length ? [{ studentId: { $in: studentIds } }] : [])] })
      .toArray();
    const appIds = [...new Set(apps.flatMap((a) => [str(a.id), str(a.applicationId)]).filter(Boolean))] as string[];
    const trainings = !appIds.length && !studentIds.length ? [] : await db
      .collection<Doc>('trainings')
      .find({
        $or: [
          ...(appIds.length ? [{ applicationId: { $in: appIds } }] : []),
          ...(studentIds.length ? [{ studentId: { $in: studentIds } }] : []),
        ],
      })
      .toArray();

    // Generated PDFs: TEC's application form / offer letter / resume, the
    // Coordinator's attendance form. Best-effort — a file left behind is
    // unreachable once its record is gone.
    for (const a of apps) {
      const docs = (a.documents ?? {}) as Record<string, { storagePath?: unknown } | undefined>;
      for (const ref of Object.values(docs)) {
        if (await removeFile(path.join(env.siblingStorage.tec, 'documents'), ref?.storagePath)) summary.files += 1;
      }
      const resume = a.resume as { storagePath?: unknown; fileName?: unknown; filename?: unknown } | undefined;
      if (await removeFile(path.join(env.siblingStorage.tec, 'resumes'), resume?.storagePath ?? resume?.filename ?? resume?.fileName)) {
        summary.files += 1;
      }
    }
    for (const t of trainings) {
      const form = t.attendanceForm as { storagePath?: unknown } | undefined;
      if (await removeFile(path.join(env.siblingStorage.coordinator, 'documents'), form?.storagePath)) summary.files += 1;
    }

    if (trainings.length) {
      summary.trainings = (await db.collection('trainings').deleteMany({ _id: { $in: trainings.map((t) => t._id) } })).deletedCount;
    }
    if (apps.length) {
      summary.applications = (await db.collection('applications').deleteMany({ _id: { $in: apps.map((a) => a._id) } })).deletedCount;
      summary.notifications += (await db.collection('notifications').deleteMany({ applicationId: { $in: appIds } })).deletedCount;
    }
    await db.collection('students').deleteMany({ _id: { $in: studentRows.map((s) => s._id) } });
  }

  if (role === 'coordinator') {
    const all = await repos.departments.all();
    const own = all.find((d) => d.coordinatorId === id);
    if (own) await repos.departments.update(own.id, { coordinatorId: null, coordinatorName: null });
  }

  summary.notifications += (
    await db.collection('notifications').deleteMany({
      $or: [{ recipientId: { $in: recipientIds } }, { userId: { $in: recipientIds } }, { studentId: { $in: recipientIds } }],
    })
  ).deletedCount;
  summary.sessions = (await db.collection('sessions').deleteMany({ userId: id })).deletedCount;
  await users.deleteOne({ id });

  await recordAudit({
    actor,
    action: 'USER_PURGED',
    entity: 'user',
    entityId: id,
    previousValue: {
      name: user.name,
      email: user.email,
      role,
      department: user.department ?? null,
    },
    newValue: { permanentlyDeleted: true, ...summary },
  });
  await notify({
    title: 'User permanently deleted',
    message: `${String(user.name ?? 'A user')} was permanently deleted.`,
    type: 'user',
    entityId: id,
  });
  logger.info('User permanently deleted', { userId: id, by: actor.userId, ...summary });
  return summary;
}
