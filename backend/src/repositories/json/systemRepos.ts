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
  mutateCollection,
  readCollection,
  readDocument,
  writeDocument,
} from '../jsonStore';
import { page, sortBy } from './helpers';

// --- Advertisements / Applications (read-only, for analytics) ----------------
export const jsonAdvertisementRepo: AdvertisementRepository = {
  async all() {
    return readCollection<Advertisement>('advertisements');
  },
};
export const jsonApplicationRepo: ApplicationRepository = {
  async all() {
    return readCollection<Application>('applications');
  },
};
export const jsonStudentRepo: StudentRepository = {
  async all() {
    return readCollection<Record<string, unknown>>('students');
  },
  async count() {
    return (await readCollection<Record<string, unknown>>('students')).length;
  },
};
export const jsonInternshipRepo: InternshipRepository = {
  async all() {
    return readCollection<Record<string, unknown>>('internships');
  },
  async count() {
    return (await readCollection<Record<string, unknown>>('internships')).length;
  },
};

// --- Audit logs (append-only) ------------------------------------------------
export const jsonAuditRepo: AuditLogRepository = {
  async append(entry) {
    await mutateCollection<AuditLog, void>('auditLogs', (items) => {
      items.push(entry);
      return { data: items, result: undefined };
    });
  },
  async list(query) {
    let all = await readCollection<AuditLog>('auditLogs');
    if (query.action) all = all.filter((a) => a.action === query.action);
    if (query.role) all = all.filter((a) => a.role === query.role);
    if (query.userId) all = all.filter((a) => a.userId === query.userId);
    if (query.entity) all = all.filter((a) => a.entity === query.entity);
    if (query.dateFrom) {
      const f = new Date(query.dateFrom).getTime();
      all = all.filter((a) => new Date(a.timestamp).getTime() >= f);
    }
    if (query.dateTo) {
      const t = new Date(query.dateTo).getTime();
      all = all.filter((a) => new Date(a.timestamp).getTime() <= t);
    }
    if (query.search) {
      const s = query.search.toLowerCase();
      all = all.filter(
        (a) => a.userName.toLowerCase().includes(s) || a.entityId.toLowerCase().includes(s),
      );
    }
    return page(sortBy(all, 'timestamp', query.sortDir ?? 'desc'), query.page, query.limit);
  },
  async all() {
    return readCollection<AuditLog>('auditLogs');
  },
};

/**
 * The few Mongo filter forms countBy is called with: equality, $in and $gte /
 * $lte on strings (ISO timestamps compare correctly as strings).
 */
function matches(row: Record<string, unknown>, match: Record<string, unknown>): boolean {
  return Object.entries(match).every(([k, cond]) => {
    const v = row[k];
    if (cond && typeof cond === 'object' && !Array.isArray(cond)) {
      const c = cond as { $in?: unknown[]; $gte?: string; $lte?: string };
      if (c.$in && !c.$in.includes(v)) return false;
      if (c.$gte !== undefined && !(String(v ?? '') >= c.$gte)) return false;
      if (c.$lte !== undefined && !(String(v ?? '') <= c.$lte)) return false;
      return true;
    }
    return v === cond;
  });
}

function countRows<T>(rows: T[], field: keyof T, match: Record<string, unknown>) {
  const counts = new Map<string, number>();
  for (const r of rows) {
    if (!matches(r as unknown as Record<string, unknown>, match)) continue;
    const key = r[field] == null ? '' : String(r[field]);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()].map(([key, count]) => ({ key, count }));
}

// --- Email logs --------------------------------------------------------------
export const jsonEmailRepo: EmailLogRepository = {
  async append(entry) {
    await mutateCollection<EmailLog, void>('emailLogs', (items) => {
      items.push(entry);
      return { data: items, result: undefined };
    });
  },
  async list(query) {
    let all = await readCollection<EmailLog>('emailLogs');
    if (query.template) all = all.filter((e) => e.template === query.template);
    if (query.status) all = all.filter((e) => e.deliveryStatus === query.status);
    if (query.search) {
      const s = query.search.toLowerCase();
      all = all.filter(
        (e) =>
          e.recipient.toLowerCase().includes(s) ||
          e.recipientName.toLowerCase().includes(s) ||
          e.subject.toLowerCase().includes(s),
      );
    }
    return page(sortBy(all, 'sentAt', query.sortDir ?? 'desc'), query.page, query.limit);
  },
  async findById(id) {
    const all = await readCollection<EmailLog>('emailLogs');
    return all.find((e) => e.id === id) ?? null;
  },
  async all() {
    return readCollection<EmailLog>('emailLogs');
  },
  async countBy(field, match = {}) {
    return countRows(await readCollection<EmailLog>('emailLogs'), field, match);
  },
};

// --- Security events ---------------------------------------------------------
export const jsonSecurityRepo: SecurityEventRepository = {
  async append(entry) {
    await mutateCollection<SecurityEvent, void>('securityEvents', (items) => {
      items.push(entry);
      return { data: items, result: undefined };
    });
  },
  async list(query) {
    let all = await readCollection<SecurityEvent>('securityEvents');
    if (query.type) all = all.filter((e) => e.type === query.type);
    if (query.severity) all = all.filter((e) => e.severity === query.severity);
    if (query.search) {
      const s = query.search.toLowerCase();
      all = all.filter(
        (e) => (e.userName ?? '').toLowerCase().includes(s) || e.ip.toLowerCase().includes(s),
      );
    }
    return page(sortBy(all, 'timestamp', query.sortDir ?? 'desc'), query.page, query.limit);
  },
  async all() {
    return readCollection<SecurityEvent>('securityEvents');
  },
  async countBy(field, match = {}) {
    return countRows(await readCollection<SecurityEvent>('securityEvents'), field, match);
  },
};

// --- Sessions ----------------------------------------------------------------
export const jsonSessionRepo: SessionRepository = {
  async findById(id) {
    const all = await readCollection<Session>('sessions');
    return all.find((s) => s.id === id) ?? null;
  },
  async add(entry) {
    await mutateCollection<Session, void>('sessions', (items) => {
      items.unshift(entry);
      return { data: items, result: undefined };
    });
  },
  async all() {
    return readCollection<Session>('sessions');
  },
  async active() {
    const all = await readCollection<Session>('sessions');
    return all.filter((s) => !s.revoked);
  },
  async revoke(id) {
    return mutateCollection<Session, Session | null>('sessions', (items) => {
      const idx = items.findIndex((s) => s.id === id);
      if (idx === -1) return { data: items, result: null };
      items[idx] = { ...items[idx], revoked: true };
      return { data: items, result: items[idx] };
    });
  },
  async revokeForUser(userId) {
    return mutateCollection<Session, number>('sessions', (items) => {
      let count = 0;
      const data = items.map((s) => {
        if (s.userId === userId && !s.revoked) {
          count += 1;
          return { ...s, revoked: true };
        }
        return s;
      });
      return { data, result: count };
    });
  },
};

// --- Notifications -----------------------------------------------------------
export const jsonNotificationRepo: NotificationRepository = {
  async add(entry) {
    await mutateCollection<Notification, void>('notifications', (items) => {
      items.unshift(entry);
      return { data: items, result: undefined };
    });
  },
  async list(query) {
    let all = await readCollection<Notification>('notifications');
    all = sortBy(all, 'createdAt', 'desc');
    if (query.unreadOnly) all = all.filter((n) => !n.read);
    return page(all, query.page, query.limit);
  },
  async unreadCount() {
    const all = await readCollection<Notification>('notifications');
    return all.filter((n) => !n.read).length;
  },
  async markRead(id) {
    return mutateCollection<Notification, Notification | null>('notifications', (items) => {
      const idx = items.findIndex((n) => n.id === id);
      if (idx === -1) return { data: items, result: null };
      items[idx] = { ...items[idx], read: true };
      return { data: items, result: items[idx] };
    });
  },
  async markAllRead() {
    return mutateCollection<Notification, number>('notifications', (items) => {
      let count = 0;
      const data = items.map((n) => {
        if (!n.read) {
          count += 1;
          return { ...n, read: true };
        }
        return n;
      });
      return { data, result: count };
    });
  },
};

// --- Settings (single document) ---------------------------------------------
export const DEFAULT_SETTINGS: Settings = {
  auth: {
    passwordMinLength: 8,
    passwordRequireUppercase: true,
    passwordRequireNumber: true,
  },
  // Blank on purpose: an unconfigured install falls back to the server
  // environment, and the settings page says so.
  email: {
    smtpHost: '',
    smtpPort: 587,
    smtpUsername: '',
    smtpPassword: '',
    fromAddress: '',
    internshipCellInbox: '',
  },
  security: {
    accountLockThreshold: 5,
  },
  updatedAt: new Date(0).toISOString(),
};

export const jsonSettingsRepo: SettingsRepository = {
  async get() {
    return readDocument<Settings>('settings', DEFAULT_SETTINGS);
  },
  async update(patch) {
    const current = await readDocument<Settings>('settings', DEFAULT_SETTINGS);
    const next: Settings = {
      auth: { ...current.auth, ...(patch.auth ?? {}) },
      email: { ...current.email, ...(patch.email ?? {}) },
      security: { ...current.security, ...(patch.security ?? {}) },
      updatedAt: new Date().toISOString(),
    };
    await writeDocument('settings', next);
    return next;
  },
};
