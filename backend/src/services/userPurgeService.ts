import fs from 'fs/promises';
import path from 'path';
import mongoose from 'mongoose';
import type { Db } from 'mongodb';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { repos } from '../repositories';
import { NotFoundError, ValidationError } from '../utils/errors';
import { COLLECTION_ALIASES } from '../utils/compatibility';
import { recordAudit } from './auditService';
import { notify } from './notificationService';
import type { ActorContext } from './context';

export interface PurgeSummary {
  role: string;
  /** Older, already soft-deleted accounts of the same student removed with it. */
  oldAccounts: number;
  applications: number;
  trainings: number;
  notifications: number;
  sessions: number;
  emailLogs: number;
  auditLogs: number;
  securityEvents: number;
  /** Problem Log rows that mentioned the student; the mention is replaced, the row stays. */
  problemLogsRedacted: number;
  files: number;
}

type Doc = Record<string, unknown>;
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const uniq = (xs: Array<string | null | undefined>): string[] => [...new Set(xs.filter((x): x is string => !!x))];
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const REDACTED = '[deleted student]';

/** Every live alias of a logical collection (legacy copies included). */
async function aliasesOf(db: Db, logical: string): Promise<string[]> {
  const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
  return (COLLECTION_ALIASES[logical] ?? [logical]).filter((n) => existing.has(n));
}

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

/** Delete every file in `dir` whose name carries one of the ids (application_<appId>.pdf, attendance_<trainingId>.pdf, …). */
async function removeFilesNamedFor(dir: string, ids: string[]): Promise<number> {
  if (!ids.length) return 0;
  let names: string[];
  try {
    names = await fs.readdir(dir);
  } catch {
    return 0; // this machine does not hold that portal's storage
  }
  let removed = 0;
  for (const name of names) {
    if (name.startsWith('.') || !ids.some((id) => name.includes(id))) continue;
    try {
      await fs.unlink(path.join(dir, name));
      removed += 1;
    } catch {
      /* ignore */
    }
  }
  return removed;
}

/** Everything that identifies one student, across their current and older accounts. */
interface Footprint {
  userIds: string[];
  oldUserIds: string[];
  studentIds: string[];
  appIds: string[];
  trainingIds: string[];
  emails: string[];
  enrollments: string[];
  /** Matches any of the above inside free text or a whole document. */
  tokenRe: RegExp | null;
}

async function studentFootprint(db: Db, user: Doc): Promise<Footprint> {
  const users = db.collection<Doc>('users');
  const userIds = new Set<string>([String(user.id)]);
  const studentIds = new Set<string>(uniq([str(user.studentId)]));
  const emails = new Set<string>(uniq([str(user.email)?.toLowerCase()]));
  const enrollments = new Set<string>();
  const emailMatch = () => [...emails].map((e) => new RegExp(`^${escapeRe(e)}$`, 'i'));

  // Older accounts of the same person: a student deleted by an Admin keeps the
  // user row (soft delete), and the same address can sign up again.
  const old = await users
    .find({ role: 'student', isDeleted: true, id: { $ne: user.id }, email: { $in: emailMatch() } })
    .toArray();
  for (const u of old) {
    userIds.add(String(u.id));
    const sid = str(u.studentId);
    if (sid) studentIds.add(sid);
  }

  // Student profiles: linked rows, plus orphan rows with the same email.
  const studentCols = await aliasesOf(db, 'students');
  for (const col of studentCols) {
    const rows = await db
      .collection<Doc>(col)
      .find({ $or: [{ userId: { $in: [...userIds] } }, { id: { $in: [...studentIds] } }, { email: { $in: emailMatch() } }] })
      .toArray();
    for (const s of rows) {
      // Never pull in a profile that belongs to a different live account.
      const owner = str(s.userId);
      if (owner && !userIds.has(owner)) {
        const live = await users.findOne({ id: owner, isDeleted: { $ne: true } });
        if (live) continue;
      }
      const sid = str(s.id);
      if (sid) studentIds.add(sid);
      const e = str(s.email)?.toLowerCase();
      if (e) emails.add(e);
      const en = str(s.enrollmentNumber);
      if (en) enrollments.add(en);
    }
  }

  // Applications (and legacy copies). The enrollment number on an old
  // application finds accounts whose profile already released it.
  const appIds = new Set<string>();
  for (const col of await aliasesOf(db, 'applications')) {
    const rows = await db
      .collection<Doc>(col)
      .find({
        $or: [
          { userId: { $in: [...userIds] } },
          { studentId: { $in: [...studentIds] } },
          ...(enrollments.size ? [{ enrollmentNumber: { $in: [...enrollments] } }] : []),
          { email: { $in: emailMatch() } },
        ],
      })
      .toArray();
    for (const a of rows) {
      const owner = str(a.userId);
      if (owner && !userIds.has(owner)) {
        const live = await users.findOne({ id: owner, isDeleted: { $ne: true } });
        if (live) continue;
        userIds.add(owner);
      }
      for (const v of [a.id, a.applicationId]) {
        const s = str(v);
        if (s) appIds.add(s);
      }
      const sid = str(a.studentId);
      if (sid) studentIds.add(sid);
    }
  }

  // Trainings, including ones detached by "Undo rejection" (former* fields).
  const trainingIds = new Set<string>();
  for (const col of await aliasesOf(db, 'trainings')) {
    const rows = await db
      .collection<Doc>(col)
      .find({
        $or: [
          { applicationId: { $in: [...appIds] } },
          { studentId: { $in: [...studentIds] } },
          { formerApplicationId: { $in: [...appIds] } },
          { formerStudentId: { $in: [...studentIds] } },
        ],
      })
      .project({ id: 1, trainingId: 1 })
      .toArray();
    for (const t of rows) for (const v of [t.id, t.trainingId]) {
      const s = str(v);
      if (s) trainingIds.add(s);
    }
  }

  // Tokens for free-text matching. Ids and emails are unique; an enrollment
  // number is used only when long enough not to collide with other numbers.
  // Names are NOT used: two students can share a name.
  const tokens = uniq([
    ...userIds, ...studentIds, ...appIds, ...trainingIds, ...emails,
    ...[...enrollments].filter((e) => e.length >= 6),
  ]);
  return {
    userIds: [...userIds],
    oldUserIds: old.map((u) => String(u.id)),
    studentIds: [...studentIds],
    appIds: [...appIds],
    trainingIds: [...trainingIds],
    emails: [...emails],
    enrollments: [...enrollments],
    tokenRe: tokens.length ? new RegExp(tokens.map(escapeRe).join('|'), 'i') : null,
  };
}

/** Delete every row (in each alias of `logical`) whose JSON mentions the student. */
async function deleteMentioning(db: Db, logical: string, re: RegExp | null, extra?: Doc): Promise<number> {
  let removed = 0;
  for (const col of await aliasesOf(db, logical)) {
    const c = db.collection<Doc>(col);
    const ids: unknown[] = [];
    if (re) {
      for await (const d of c.find({})) {
        const { _id, ...rest } = d;
        if (re.test(JSON.stringify(rest))) ids.push(_id);
      }
    }
    const or: Doc[] = [];
    if (ids.length) or.push({ _id: { $in: ids } });
    if (extra) or.push(extra);
    if (or.length) removed += (await c.deleteMany(or.length === 1 ? or[0] : { $or: or })).deletedCount;
  }
  return removed;
}

/**
 * Remove a student from the whole system, as if they had never been there
 * (Admin → User Management → Delete permanently; owner decision, Dec 2026).
 *
 * Their current account and any older soft-deleted accounts with the same
 * email or enrollment number; profile; applications and trainings (detached
 * ones too); notifications to or about them; every email log (with the stored
 * mail HTML), audit entry and security event that mentions them; sessions and
 * rate-limit counters; and the PDFs TEC and the Coordinator portal generated.
 * Problem Log rows stay but the mention is replaced with "[deleted student]".
 * What remains is one anonymous audit entry: which admin purged *a* student,
 * when, and how many records went.
 *
 * Not reachable from here: database backups (they age out: 14 daily + 8
 * weekly copies) and mails already delivered to inboxes.
 */
async function purgeStudent(db: Db, user: Doc, summary: PurgeSummary): Promise<void> {
  const fp = await studentFootprint(db, user);
  summary.oldAccounts = fp.oldUserIds.length;
  const personIds = uniq([...fp.userIds, ...fp.studentIds]);
  const allIds = uniq([...personIds, ...fp.appIds, ...fp.trainingIds]);
  const emailMatch = fp.emails.map((e) => new RegExp(`^${escapeRe(e)}$`, 'i'));

  // Files first, while the records that name them still exist.
  const tecDocs = path.join(env.siblingStorage.tec, 'documents');
  const tecResumes = path.join(env.siblingStorage.tec, 'resumes');
  const coordDocs = path.join(env.siblingStorage.coordinator, 'documents');
  for (const col of await aliasesOf(db, 'applications')) {
    for (const a of await db.collection<Doc>(col).find({ $or: [{ id: { $in: fp.appIds } }, { applicationId: { $in: fp.appIds } }] }).toArray()) {
      const docs = (a.documents ?? {}) as Record<string, { storagePath?: unknown } | undefined>;
      for (const ref of Object.values(docs)) if (await removeFile(tecDocs, ref?.storagePath)) summary.files += 1;
      const resume = a.resume as { storagePath?: unknown; fileName?: unknown; filename?: unknown } | undefined;
      if (await removeFile(tecResumes, resume?.storagePath ?? resume?.filename ?? resume?.fileName)) summary.files += 1;
    }
  }
  for (const col of await aliasesOf(db, 'trainings')) {
    for (const t of await db.collection<Doc>(col).find({ $or: [{ id: { $in: fp.trainingIds } }, { trainingId: { $in: fp.trainingIds } }] }).toArray()) {
      const form = t.attendanceForm as { storagePath?: unknown } | undefined;
      if (await removeFile(coordDocs, form?.storagePath)) summary.files += 1;
    }
  }
  summary.files += await removeFilesNamedFor(tecDocs, allIds);
  summary.files += await removeFilesNamedFor(tecResumes, allIds);
  summary.files += await removeFilesNamedFor(coordDocs, allIds);

  // Records.
  for (const col of await aliasesOf(db, 'trainings')) {
    summary.trainings += (
      await db.collection(col).deleteMany({
        $or: [
          { id: { $in: fp.trainingIds } }, { trainingId: { $in: fp.trainingIds } },
          { applicationId: { $in: fp.appIds } }, { studentId: { $in: fp.studentIds } },
          { formerApplicationId: { $in: fp.appIds } }, { formerStudentId: { $in: fp.studentIds } },
        ],
      })
    ).deletedCount;
  }
  for (const col of await aliasesOf(db, 'applications')) {
    summary.applications += (
      await db.collection(col).deleteMany({ $or: [{ id: { $in: fp.appIds } }, { applicationId: { $in: fp.appIds } }] })
    ).deletedCount;
  }
  for (const col of await aliasesOf(db, 'students')) {
    await db.collection(col).deleteMany({ $or: [{ id: { $in: fp.studentIds } }, { userId: { $in: fp.userIds } }] });
  }

  // Notifications to the student, and to staff about the student.
  const linkRe = fp.appIds.length || fp.trainingIds.length
    ? new RegExp([...fp.appIds, ...fp.trainingIds].map(escapeRe).join('|'))
    : null;
  for (const col of await aliasesOf(db, 'notifications')) {
    summary.notifications += (
      await db.collection(col).deleteMany({
        $or: [
          { recipientId: { $in: personIds } }, { userId: { $in: personIds } }, { studentId: { $in: personIds } },
          { applicationId: { $in: fp.appIds } }, { entityId: { $in: allIds } },
          ...(linkRe ? [{ link: linkRe }] : []),
        ],
      })
    ).deletedCount;
  }

  // Mail history: mails to them, and mails about them (inbox alerts carry the
  // application id; the stored HTML is checked for any of their identifiers).
  for (const col of await aliasesOf(db, 'emailLogs')) {
    summary.emailLogs += (
      await db.collection(col).deleteMany({
        $or: [
          { recipient: { $in: emailMatch } }, { to: { $in: emailMatch } },
          { applicationId: { $in: fp.appIds } },
          ...(fp.tokenRe ? [{ subject: fp.tokenRe }, { html: fp.tokenRe }] : []),
        ],
      })
    ).deletedCount;
  }

  // Activity history (theirs, and staff actions on them, bulk ones included)
  // and security events (logins, failed attempts by their email).
  summary.auditLogs = await deleteMentioning(db, 'auditLogs', fp.tokenRe, { userId: { $in: fp.userIds } });
  summary.securityEvents = await deleteMentioning(db, 'securityEvents', fp.tokenRe, { userId: { $in: fp.userIds } });
  summary.sessions = (await db.collection('sessions').deleteMany({ userId: { $in: fp.userIds } })).deletedCount;
  await deleteMentioning(db, 'rateLimits', fp.tokenRe);

  // Problem Log: keep the system error, drop who it was about.
  if (fp.tokenRe) {
    const global = new RegExp(fp.tokenRe.source, 'gi');
    const problems = db.collection<Doc>('problemLogs');
    for await (const p of problems.find({ $or: [{ message: fp.tokenRe }, { detail: fp.tokenRe }, { lastDetail: fp.tokenRe }] })) {
      const $set: Doc = {};
      for (const k of ['message', 'detail', 'lastDetail']) {
        if (typeof p[k] === 'string') $set[k] = (p[k] as string).replace(global, REDACTED);
      }
      await problems.updateOne({ _id: p._id }, { $set });
      summary.problemLogsRedacted += 1;
    }
  }

  await db.collection('users').deleteMany({ id: { $in: fp.userIds } });
}

/**
 * Permanently delete a user.
 *
 * - student: removed from everywhere (see purgeStudent), leaving one anonymous
 *   audit entry;
 * - coordinator: the user and their notifications; their department is freed;
 * - internship_cell: the user and their sessions. Advertisements they posted
 *   stay: they belong to the Internship Cell, not to the officer.
 *
 * Admin accounts are never purged.
 *
 * This reaches collections other portals own (applications, trainings,
 * students, logs). It is the one sanctioned exception: an administrator
 * removing a person outright, which no single owning portal can do.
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

  const summary: PurgeSummary = {
    role, oldAccounts: 0, applications: 0, trainings: 0, notifications: 0, sessions: 0,
    emailLogs: 0, auditLogs: 0, securityEvents: 0, problemLogsRedacted: 0, files: 0,
  };

  if (role === 'student') {
    await purgeStudent(db, user, summary);
    // Anonymous on purpose: no name, email, enrollment or id of the student.
    await recordAudit({
      actor,
      action: 'USER_PURGED',
      entity: 'user',
      entityId: 'deleted-student',
      previousValue: { role },
      newValue: { permanentlyDeleted: true, ...summary },
    });
    await notify({
      title: 'Student permanently deleted',
      message: 'A student account and all of its records were permanently deleted.',
      type: 'user',
    });
    logger.info('Student permanently deleted', { by: actor.userId, ...summary });
    return summary;
  }

  if (role === 'coordinator') {
    const all = await repos.departments.all();
    const own = all.find((d) => d.coordinatorId === id);
    if (own) await repos.departments.update(own.id, { coordinatorId: null, coordinatorName: null });
  }

  summary.notifications += (
    await db.collection('notifications').deleteMany({ $or: [{ recipientId: id }, { userId: id }] })
  ).deletedCount;
  summary.sessions = (await db.collection('sessions').deleteMany({ userId: id })).deletedCount;
  await users.deleteOne({ id });

  await recordAudit({
    actor,
    action: 'USER_PURGED',
    entity: 'user',
    entityId: id,
    previousValue: { name: user.name, email: user.email, role, department: user.department ?? null },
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
