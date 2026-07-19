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
import { resolveActiveAliases, runUnionQuery, runCountQuery } from '../../utils/compatibility';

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
export const mongoApplicationRepo: ApplicationRepository = {
  async all() {
    const aliases = await resolveActiveAliases('applications');
    const raws = await runUnionQuery<Record<string, unknown>>(ApplicationModel, aliases);
    return toApplications(raws);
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

// --- Audit logs (append-only, rolling cap) -----------------------------------
// Keep only the newest MAX_AUDIT records in the shared auditLogs collection.
// After each write, evict the oldest entries beyond the cap.
const MAX_AUDIT = 500;
async function enforceAuditCap(): Promise<void> {
  try {
    const total = await AuditLogModel.countDocuments();
    if (total <= MAX_AUDIT) return;
    const oldest = await AuditLogModel.find({}, { _id: 1 })
      .sort({ timestamp: 1 })
      .limit(total - MAX_AUDIT)
      .lean();
    if (oldest.length) {
      await AuditLogModel.deleteMany({ _id: { $in: oldest.map((o) => o._id) } });
    }
  } catch {
    /* best-effort — never break the primary action */
  }
}

export const mongoAuditRepo: AuditLogRepository = {
  async append(entry) {
    await AuditLogModel.create(entry);
    await enforceAuditCap();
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
export const mongoEmailRepo: EmailLogRepository = {
  async append(entry) {
    await EmailLogModel.create(entry);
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
  async revokeForUser(userId) {
    const res = await SessionModel.updateMany(
      { userId, revoked: { $ne: true } },
      { $set: { revoked: true } },
    );
    return res.modifiedCount ?? 0;
  },
};

// --- Notifications -----------------------------------------------------------
export const mongoNotificationRepo: NotificationRepository = {
  async add(entry) {
    await NotificationModel.create(entry);
  },
  async list(query) {
    const aliases = await resolveActiveAliases('notifications');

    const match: Record<string, unknown> = {};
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
    return runCountQuery(NotificationModel, aliases, { read: false });
  },
  async markRead(id) {
    const doc = await NotificationModel.findOneAndUpdate(
      { id },
      { $set: { read: true } },
      { new: true },
    ).lean();
    return doc ? clean<Notification>(doc) : null;
  },
  async markAllRead() {
    const res = await NotificationModel.updateMany({ read: false }, { $set: { read: true } });
    return res.modifiedCount ?? 0;
  },
};

// --- Settings (single document) ---------------------------------------------
export const mongoSettingsRepo: SettingsRepository = {
  async get() {
    const doc = await SettingsModel.findOne({ _key: 'singleton' }).lean();
    if (!doc) return DEFAULT_SETTINGS;
    return clean<Settings>(doc);
  },
  async update(patch) {
    const current = await this.get();
    const next: Settings = {
      general: { ...current.general, ...(patch.general ?? {}) },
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
