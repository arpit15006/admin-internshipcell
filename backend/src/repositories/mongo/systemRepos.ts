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
import { aggregateCollection } from '../../utils/compatibility';

export { DEFAULT_SETTINGS } from '../json/systemRepos';

// --- Advertisements / Applications (read-only, analytics) --------------------
export const mongoAdvertisementRepo: AdvertisementRepository = {
  async all() {
    return cleanMany<Advertisement>(await aggregateCollection('advertisements'));
  },
};
export const mongoApplicationRepo: ApplicationRepository = {
  async all() {
    return toApplications(await aggregateCollection('applications'));
  },
};

// Shared students / internships (owned by sibling apps) — read-only.
export const mongoStudentRepo: StudentRepository = {
  async all() {
    return cleanMany<Record<string, unknown>>(await aggregateCollection('students'));
  },
  async count() {
    const list = await aggregateCollection('students');
    return list.length;
  },
};
export const mongoInternshipRepo: InternshipRepository = {
  async all() {
    return cleanMany<Record<string, unknown>>(await aggregateCollection('internships'));
  },
  async count() {
    const list = await aggregateCollection('internships');
    return list.length;
  },
};

// --- Audit logs (append-only) ------------------------------------------------
export const mongoAuditRepo: AuditLogRepository = {
  async append(entry) {
    await AuditLogModel.create(entry);
  },
  async list(query) {
    let items = (await aggregateCollection('auditLogs')) as AuditLog[];

    if (query.action) items = items.filter((a) => a.action === query.action);
    if ((query as any).role) items = items.filter((a) => (a as any).role === (query as any).role);
    if (query.userId) items = items.filter((a) => a.userId === query.userId);
    if (query.entity) items = items.filter((a) => a.entity === query.entity);
    if (query.dateFrom || query.dateTo) {
      if (query.dateFrom) items = items.filter((a) => a.timestamp >= query.dateFrom!);
      if (query.dateTo) items = items.filter((a) => a.timestamp <= query.dateTo!);
    }
    if (query.search) {
      const rx = searchRegex(query.search);
      items = items.filter((a) => rx.test(a.userName) || rx.test(a.entityId));
    }

    const dir = query.sortDir === 'asc' ? 1 : -1;
    items.sort((a, b) => {
      const av = a.timestamp;
      const bv = b.timestamp;
      return av < bv ? -1 * dir : av > bv ? 1 * dir : 0;
    });

    const skip = (query.page - 1) * query.limit;
    const paginated = items.slice(skip, skip + query.limit);
    return paginate(cleanMany<AuditLog>(paginated), items.length, query.page, query.limit);
  },
  async all() {
    return cleanMany<AuditLog>(await aggregateCollection('auditLogs'));
  },
};

// --- Email logs --------------------------------------------------------------
export const mongoEmailRepo: EmailLogRepository = {
  async append(entry) {
    await EmailLogModel.create(entry);
  },
  async list(query) {
    let items = (await aggregateCollection('emailLogs')) as EmailLog[];

    if (query.template) items = items.filter((e) => e.template === query.template);
    if (query.status) items = items.filter((e) => e.deliveryStatus === query.status);
    if (query.search) {
      const rx = searchRegex(query.search);
      items = items.filter((e) => rx.test(e.recipient) || rx.test(e.recipientName) || rx.test(e.subject));
    }

    const dir = query.sortDir === 'asc' ? 1 : -1;
    items.sort((a, b) => {
      const av = a.sentAt;
      const bv = b.sentAt;
      return av < bv ? -1 * dir : av > bv ? 1 * dir : 0;
    });

    const skip = (query.page - 1) * query.limit;
    const paginated = items.slice(skip, skip + query.limit);
    return paginate(cleanMany<EmailLog>(paginated), items.length, query.page, query.limit);
  },
  async findById(id) {
    const list = await aggregateCollection('emailLogs');
    const doc = list.find((e) => e.id === id);
    return doc ? clean<EmailLog>(doc) : null;
  },
  async all() {
    return cleanMany<EmailLog>(await aggregateCollection('emailLogs'));
  },
};

// --- Security events ---------------------------------------------------------
export const mongoSecurityRepo: SecurityEventRepository = {
  async append(entry) {
    await SecurityEventModel.create(entry);
  },
  async list(query) {
    let items = (await aggregateCollection('securityEvents')) as SecurityEvent[];

    if (query.type) items = items.filter((s) => s.type === query.type);
    if (query.severity) items = items.filter((s) => s.severity === query.severity);
    if (query.search) {
      const rx = searchRegex(query.search);
      items = items.filter((s) => rx.test(s.userName || '') || rx.test(s.ip));
    }

    const dir = query.sortDir === 'asc' ? 1 : -1;
    items.sort((a, b) => {
      const av = a.timestamp;
      const bv = b.timestamp;
      return av < bv ? -1 * dir : av > bv ? 1 * dir : 0;
    });

    const skip = (query.page - 1) * query.limit;
    const paginated = items.slice(skip, skip + query.limit);
    return paginate(cleanMany<SecurityEvent>(paginated), items.length, query.page, query.limit);
  },
  async all() {
    return cleanMany<SecurityEvent>(await aggregateCollection('securityEvents'));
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
    let items = (await aggregateCollection('notifications')) as Notification[];

    if (query.unreadOnly) items = items.filter((n) => n.read === false);

    items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const skip = (query.page - 1) * query.limit;
    const paginated = items.slice(skip, skip + query.limit);
    return paginate(cleanMany<Notification>(paginated), items.length, query.page, query.limit);
  },
  async unreadCount() {
    const list = await aggregateCollection('notifications');
    return list.filter((n) => n.read === false).length;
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
