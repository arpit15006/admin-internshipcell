import type {
  SecurityDashboard,
  SecurityEvent,
  SecurityEventType,
  SecuritySeverity,
} from '@admin/shared';
import { SECURITY_THRESHOLDS } from '@admin/shared';
import { repos } from '../repositories';
import { securityLogger } from '../config/logger';
import { makeId, nowIso } from '../utils/ids';
import { notify } from './notificationService';

interface RecordSecurityParams {
  type: SecurityEventType;
  userId?: string | null;
  userName?: string | null;
  ip: string;
  severity: SecuritySeverity;
  message: string;
}

/** Record a security event -> securityEvents.json + security.log, then check alerts. */
export async function recordSecurityEvent(params: RecordSecurityParams): Promise<void> {
  const entry: SecurityEvent = {
    id: makeId('sec'),
    type: params.type,
    userId: params.userId ?? null,
    userName: params.userName ?? null,
    ip: params.ip,
    severity: params.severity,
    message: params.message,
    timestamp: nowIso(),
  };
  await repos.security.append(entry);
  securityLogger.info('security', entry);

  // High/critical events also create an admin notification.
  if (params.severity === 'high' || params.severity === 'critical') {
    await notify({
      title: `Security alert: ${params.type.replace(/_/g, ' ')}`,
      message: params.message,
      type: 'security',
      link: '/security',
    });
  }

  await checkAlertThresholds();
}

/** PRD: automatic alerts at 20 failed logins / 10 rate-limit hits (last hour). */
async function checkAlertThresholds(): Promise<void> {
  try {
    // Runs on every security event (every failed login), so it must not read
    // the whole log: during a brute-force attempt that made each failed login
    // cost a full scan. Count the last hour in the database (ISO timestamps
    // compare correctly as strings).
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const recent = await repos.security.countBy('type', { timestamp: { $gte: hourAgo } });
    const failedLogins = recent.find((r) => r.key === 'LOGIN_FAILED')?.count ?? 0;
    const rateLimitHits = recent.find((r) => r.key === 'RATE_LIMIT_HIT')?.count ?? 0;

    if (failedLogins === SECURITY_THRESHOLDS.FAILED_LOGINS) {
      await notify({
        title: 'Security threshold reached',
        message: `${failedLogins} failed login attempts in the last hour.`,
        type: 'security',
        link: '/security',
      });
    }
    if (rateLimitHits === SECURITY_THRESHOLDS.RATE_LIMIT_HITS) {
      await notify({
        title: 'Security threshold reached',
        message: `${rateLimitHits} rate-limit hits in the last hour.`,
        type: 'security',
        link: '/security',
      });
    }
  } catch {
    /* best-effort */
  }
}

export async function getSecurityDashboard(): Promise<SecurityDashboard> {
  // Totals only: grouped counts in the database rather than every event row.
  const [bySeverity, byType, sessions, users] = await Promise.all([
    repos.security.countBy('severity'),
    repos.security.countBy('type'),
    repos.sessions.active(),
    repos.users.all(),
  ]);
  const ofType = (...types: string[]) =>
    byType.filter((r) => types.includes(r.key)).reduce((n, r) => n + r.count, 0);

  return {
    failedLogins: ofType('LOGIN_FAILED'),
    rateLimitedRequests: ofType('RATE_LIMIT_HIT'),
    suspiciousActivity: ofType('SUSPICIOUS_ACTIVITY', 'MASS_DELETION_ATTEMPT'),
    lockedAccounts: ofType('ACCOUNT_LOCKED') + users.filter((u) => u.status === 'suspended').length,
    activeSessions: sessions.length,
    bySeverity: bySeverity.map((r) => ({ label: r.key, value: r.count })),
    byType: byType.map((r) => ({ label: r.key, value: r.count })),
  };
}
