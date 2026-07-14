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
    const all = await repos.security.all();
    const hourAgo = Date.now() - 60 * 60 * 1000;
    const recent = all.filter((e) => new Date(e.timestamp).getTime() >= hourAgo);
    const failedLogins = recent.filter((e) => e.type === 'LOGIN_FAILED').length;
    const rateLimitHits = recent.filter((e) => e.type === 'RATE_LIMIT_HIT').length;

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
  const [events, sessions, users] = await Promise.all([
    repos.security.all(),
    repos.sessions.active(),
    repos.users.all(),
  ]);

  const bySeverityMap = new Map<string, number>();
  const byTypeMap = new Map<string, number>();
  for (const e of events) {
    bySeverityMap.set(e.severity, (bySeverityMap.get(e.severity) ?? 0) + 1);
    byTypeMap.set(e.type, (byTypeMap.get(e.type) ?? 0) + 1);
  }

  return {
    failedLogins: events.filter((e) => e.type === 'LOGIN_FAILED').length,
    rateLimitedRequests: events.filter((e) => e.type === 'RATE_LIMIT_HIT').length,
    suspiciousActivity: events.filter(
      (e) => e.type === 'SUSPICIOUS_ACTIVITY' || e.type === 'MASS_DELETION_ATTEMPT',
    ).length,
    lockedAccounts:
      events.filter((e) => e.type === 'ACCOUNT_LOCKED').length +
      users.filter((u) => u.status === 'suspended').length,
    activeSessions: sessions.length,
    bySeverity: [...bySeverityMap.entries()].map(([label, value]) => ({ label, value })),
    byType: [...byTypeMap.entries()].map(([label, value]) => ({ label, value })),
  };
}
