import type {
  Advertisement,
  Application,
  AuditLog,
  EmailLog,
  Notification,
  SecurityEvent,
  Session,
  Settings,
} from '@admin/shared';
import type {
  AdvertisementRepository,
  ApplicationRepository,
  AuditLogRepository,
  EmailLogRepository,
  InternshipRepository,
  NotificationRepository,
  SecurityEventRepository,
  SessionRepository,
  SettingsRepository,
  StudentRepository,
} from '../types';
import {
  AdvertisementModel,
  ApplicationModel,
  AuditLogModel,
  EmailLogModel,
  InternshipModel,
  NotificationModel,
  SecurityEventModel,
  SessionModel,
  SettingsModel,
  StudentModel,
} from '../../db/models';
import { paginate } from '../../utils/http';
import { clean, cleanMany, searchRegex } from './helpers';
import { toApplications } from './mappers';
import { DEFAULT_SETTINGS } from '../json/systemRepos';
import { resolveActiveAliases, runUnionQuery, runCountQuery, runGroupCount } from '../../utils/compatibility';

export { DEFAULT_SETTINGS } from '../json/systemRepos';

// --- Advertisements (read-only, analytics) ----------------------------------
export const mongoAdvertisementRepo: AdvertisementRepository = {
  async all() {
    const aliases = await resolveActiveAliases('advertisements');
    return runUnionQuery<Advertisement>(AdvertisementModel, aliases, {
      match: { isDeleted: { $ne: true } },
    });
  },
};

// --- Applications (read-only, analytics) ------------------------------------
/**
 * One copy of every application, shared by the dashboard, analytics and
 * reports. The dashboard refetches on every data:changed event from any
 * portal, and each refetch read the whole collection again.
 *
 * Dropped when this backend handles a write request (app.ts), when the change
 * stream reports an application change (realtime/changeStream.ts), and after
 * SNAPSHOT_MS as a backstop. The backend runs as one PM2 process (fork x1).
 * Callers get clones, so nothing they change leaks into the shared copy.
 */
const SNAPSHOT_MS = 15_000;
let appSnapshot: { at: number; items: Promise<Application[]> } | null = null;

export function invalidateApplications(): void {
  appSnapshot = null;
}

export const mongoApplicationRepo: ApplicationRepository = {
  async all() {
    if (!appSnapshot || Date.now() - appSnapshot.at >= SNAPSHOT_MS) {
      const entry = {
        at: Date.now(),
        items: resolveActiveAliases('applications')
          .then((aliases) => runUnionQuery<Record<string, unknown>>(ApplicationModel, aliases))
          .then(toApplications),
      };
      appSnapshot = entry;
      entry.items.catch(() => {
        if (appSnapshot === entry) appSnapshot = null;
      });
    }
    return structuredClone(await appSnapshot.items);
  },
};

// --- Shared students / internships (read-only) -------------------------------
export const mongoStudentRepo: StudentRepository = {
  async all() {
    const aliases = await resolveActiveAliases('students');
    return runUnionQuery<Record<string, unknown>>(StudentModel, aliases);
  },
  async count() {
    const aliases = await resolveActiveAliases('students');
    return runCountQuery(StudentModel, aliases);
  },
};

export const mongoInternshipRepo: InternshipRepository = {
  async all() {
    const aliases = await resolveActiveAliases('internships');
    return runUnionQuery<Record<string, unknown>>(InternshipModel, aliases);
  },
  async count() {
    const aliases = await resolveActiveAliases('internships');
    return runCountQuery(InternshipModel, aliases);
  },
};

// --- Audit logs (append-only) ------------------------------------------------
// Retention is a TIME policy, never a per-write side effect.
//
// This collection is shared with the sibling portals, whose PUBLIC endpoints
// write audit rows (a failed login needs no account). The previous
// write-triggered 500-row cap therefore let an unauthenticated actor evict the
// Admin portal's records — impersonation, user deletion, settings changes —
// simply by generating traffic.
//
// `timestamp` is stored as an ISO STRING, and a MongoDB TTL index only acts on
// a BSON Date, so it cannot carry the policy. We write a separate `expireAt`
// Date and let the server expire rows on its own schedule. Rows written before
// this change have no `expireAt` and are kept indefinitely, which is the safe
// direction.
//
// Index (created once, see deploy/ENV_REFERENCE.md):
//   db.auditLogs.createIndex({ expireAt: 1 }, { expireAfterSeconds: 0 })

const AUDIT_RETENTION_DAYS = parseInt(process.env.AUDIT_RETENTION_DAYS || '730', 10);

/** Absolute expiry stamp for a new audit row; the TTL monitor reads this. */
function auditExpiry() {
  return new Date(Date.now() + AUDIT_RETENTION_DAYS * 24 * 60 * 60 * 1000);
}

export const mongoAuditRepo: AuditLogRepository = {
  async append(entry) {
    await AuditLogModel.create({ ...entry, expireAt: auditExpiry() });
  },
  async list(query) {
    const aliases = await resolveActiveAliases('auditLogs');

    const match: Record<string, unknown> = {};
    if (query.action) match.action = query.action;
    if ((query as any).role) match.role = (query as any).role;
    if (query.userId) match.userId = query.userId;
    if (query.entity) match.entity = query.entity;
    if (query.dateFrom || query.dateTo) {
      const tsFilter: Record<string, unknown> = {};
      if (query.dateFrom) tsFilter.$gte = query.dateFrom;
      if (query.dateTo) tsFilter.$lte = query.dateTo;
      match.timestamp = tsFilter;
    }
    if (query.search) {
      const rx = { $regex: query.search, $options: 'i' };
      match.$or = [{ userName: rx }, { entityId: rx }];
    }

    const sortDir = query.sortDir === 'asc' ? 1 : -1;
    const total = await runCountQuery(AuditLogModel, aliases, match);
    const skip = (query.page - 1) * query.limit;

    const items = await runUnionQuery<AuditLog>(AuditLogModel, aliases, {
      match,
      sort: { timestamp: sortDir as 1 | -1 },
      skip,
      limit: query.limit,
    });

    return paginate(items, total, query.page, query.limit);
  },
  async all() {
    const aliases = await resolveActiveAliases('auditLogs');
    return runUnionQuery<AuditLog>(AuditLogModel, aliases);
  },
};

// --- Email logs --------------------------------------------------------------
/** When a new email log row expires (EMAIL_LOG_RETENTION_DAYS, default 730). */
function emailLogExpiry(): Date {
  const days = parseInt(process.env.EMAIL_LOG_RETENTION_DAYS ?? '730', 10) || 730;
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

export const mongoEmailRepo: EmailLogRepository = {
  async append(entry) {
    await EmailLogModel.create({ ...entry, expireAt: emailLogExpiry() });
  },
  async list(query) {
    const aliases = await resolveActiveAliases('emailLogs');

    const match: Record<string, unknown> = {};
    if (query.template) match.template = query.template;
    if (query.status) match.deliveryStatus = query.status;
    if (query.search) {
      const rx = { $regex: query.search, $options: 'i' };
      match.$or = [{ recipient: rx }, { recipientName: rx }, { subject: rx }];
    }

    const sortDir = query.sortDir === 'asc' ? 1 : -1;
    const total = await runCountQuery(EmailLogModel, aliases, match);
    const skip = (query.page - 1) * query.limit;

    const items = await runUnionQuery<EmailLog>(EmailLogModel, aliases, {
      match,
      sort: { sentAt: sortDir as 1 | -1 },
      skip,
      limit: query.limit,
    });

    return paginate(items, total, query.page, query.limit);
  },
  async countBy(field, match = {}) {
    const aliases = await resolveActiveAliases('emailLogs');
    return runGroupCount(EmailLogModel, aliases, String(field), match);
  },
  async findById(id) {
    const aliases = await resolveActiveAliases('emailLogs');
    const results = await runUnionQuery<EmailLog>(EmailLogModel, aliases, {
      match: { id },
      limit: 1,
    });
    return results[0] ?? null;
  },
  async all() {
    const aliases = await resolveActiveAliases('emailLogs');
    return runUnionQuery<EmailLog>(EmailLogModel, aliases);
  },
};

// --- Security events ---------------------------------------------------------
export const mongoSecurityRepo: SecurityEventRepository = {
  async append(entry) {
    await SecurityEventModel.create(entry);
  },
  async list(query) {
    const aliases = await resolveActiveAliases('securityEvents');

    const match: Record<string, unknown> = {};
    if (query.type) match.type = query.type;
    if (query.severity) match.severity = query.severity;
    if (query.search) {
      const rx = { $regex: query.search, $options: 'i' };
      match.$or = [{ userName: rx }, { ip: rx }];
    }

    const sortDir = query.sortDir === 'asc' ? 1 : -1;
    const total = await runCountQuery(SecurityEventModel, aliases, match);
    const skip = (query.page - 1) * query.limit;

    const items = await runUnionQuery<SecurityEvent>(SecurityEventModel, aliases, {
      match,
      sort: { timestamp: sortDir as 1 | -1 },
      skip,
      limit: query.limit,
    });

    return paginate(items, total, query.page, query.limit);
  },
  async countBy(field, match = {}) {
    const aliases = await resolveActiveAliases('securityEvents');
    return runGroupCount(SecurityEventModel, aliases, String(field), match);
  },
  async all() {
    const aliases = await resolveActiveAliases('securityEvents');
    return runUnionQuery<SecurityEvent>(SecurityEventModel, aliases);
  },
};

// --- Sessions ----------------------------------------------------------------
export const mongoSessionRepo: SessionRepository = {
  async add(entry) {
    await SessionModel.create(entry);
  },
  async all() {
    return cleanMany<Session>(await SessionModel.find().lean());
  },
  async active() {
    return cleanMany<Session>(await SessionModel.find({ revoked: { $ne: true } }).lean());
  },
  async revoke(id) {
    const doc = await SessionModel.findOneAndUpdate(
      { id },
      { $set: { revoked: true } },
      { new: true },
    ).lean();
    return doc ? clean<Session>(doc) : null;
  },
  async findById(id) {
    const doc = await SessionModel.findOne({ id }).lean();
    return doc ? clean<Session>(doc) : null;
  },
  async revokeForUser(userId) {
    const res = await SessionModel.updateMany(
      { userId, revoked: { $ne: true } },
      { $set: { revoked: true } },
    );
    return res.modifiedCount ?? 0;
  },
};

// --- Notifications -----------------------------------------------------------
/**
 * The notifications collection is SHARED, and most of it is not addressed to
 * Admin at all: a row carrying a recipientId / userId / studentId belongs to
 * that person, and the Student Portal reads and clears the very same `read`
 * flag on it.
 *
 * So every Admin-side notification operation is scoped to the system-level
 * rows — the ones addressed to nobody in particular. Without this, the feed
 * showed students their own "Your application was submitted" messages, and
 * "Mark all read" reached across and cleared every student's unread badge in
 * their own portal.
 *
 * `{ field: null }` matches a missing field as well as a null one, so this
 * covers rows that never carried the key.
 */
const SYSTEM_SCOPE = {
  recipientId: { $in: [null, ''] },
  userId: { $in: [null, ''] },
  studentId: { $in: [null, ''] },
} as const;

export const mongoNotificationRepo: NotificationRepository = {
  async add(entry) {
    await NotificationModel.create(entry);
  },
  async list(query) {
    const aliases = await resolveActiveAliases('notifications');

    const match: Record<string, unknown> = { ...SYSTEM_SCOPE };
    if (query.unreadOnly) match.read = false;

    const total = await runCountQuery(NotificationModel, aliases, match);
    const skip = (query.page - 1) * query.limit;

    const items = await runUnionQuery<Notification>(NotificationModel, aliases, {
      match,
      sort: { createdAt: -1 },
      skip,
      limit: query.limit,
    });

    return paginate(items, total, query.page, query.limit);
  },
  async unreadCount() {
    const aliases = await resolveActiveAliases('notifications');
    return runCountQuery(NotificationModel, aliases, { ...SYSTEM_SCOPE, read: false });
  },
  async markRead(id) {
    // Scoped as well, so a hand-made request cannot mark someone else's
    // notification read.
    const doc = await NotificationModel.findOneAndUpdate(
      { id, ...SYSTEM_SCOPE },
      { $set: { read: true } },
      { new: true },
    ).lean();
    return doc ? clean<Notification>(doc) : null;
  },
  async markAllRead() {
    const res = await NotificationModel.updateMany(
      { ...SYSTEM_SCOPE, read: false },
      { $set: { read: true } },
    );
    return res.modifiedCount ?? 0;
  },
};

// --- Settings (single document) ---------------------------------------------
export const mongoSettingsRepo: SettingsRepository = {
  async get() {
    const doc = await SettingsModel.findOne({ _key: 'singleton' }).lean();
    if (!doc) return DEFAULT_SETTINGS;

    // Project the stored document onto the current shape instead of returning
    // it as-is. The row outlives the code: it still carries fields that were
    // removed (portal name, token lifetimes, rate limit, session timeout), plus
    // internal keys (_key) that the client has no
    // business seeing. Reading this way needs no migration and cannot leak a
    // field somebody adds to the document later.
    // Each field is picked by name rather than spread, so a legacy key stored
    // inside one of these groups cannot ride along either.
    const d = doc as unknown as Partial<Settings>;
    const a = d.auth ?? DEFAULT_SETTINGS.auth;
    const e = d.email ?? DEFAULT_SETTINGS.email;
    const sec = d.security ?? DEFAULT_SETTINGS.security;
    return {
      auth: {
        passwordMinLength: a.passwordMinLength ?? DEFAULT_SETTINGS.auth.passwordMinLength,
        passwordRequireUppercase:
          a.passwordRequireUppercase ?? DEFAULT_SETTINGS.auth.passwordRequireUppercase,
        passwordRequireNumber:
          a.passwordRequireNumber ?? DEFAULT_SETTINGS.auth.passwordRequireNumber,
      },
      email: {
        smtpHost: e.smtpHost ?? '',
        smtpPort: e.smtpPort ?? DEFAULT_SETTINGS.email.smtpPort,
        smtpUsername: e.smtpUsername ?? '',
        smtpPassword: e.smtpPassword ?? '',
        fromAddress: e.fromAddress ?? '',
        internshipCellInbox: e.internshipCellInbox ?? '',
      },
      security: {
        accountLockThreshold:
          sec.accountLockThreshold ?? DEFAULT_SETTINGS.security.accountLockThreshold,
      },
      updatedAt: d.updatedAt ?? DEFAULT_SETTINGS.updatedAt,
    } satisfies Settings;
  },
  async update(patch) {
    const current = await this.get();
    const next: Settings = {
      auth: { ...current.auth, ...(patch.auth ?? {}) },
      email: { ...current.email, ...(patch.email ?? {}) },
      security: { ...current.security, ...(patch.security ?? {}) },
      updatedAt: new Date().toISOString(),
    };
    await SettingsModel.updateOne(
      { _key: 'singleton' },
      { $set: { ...next, _key: 'singleton' } },
      { upsert: true },
    );
    return next;
  },
};
