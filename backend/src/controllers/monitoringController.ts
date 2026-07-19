import type { Request, Response } from 'express';
import type {
  AnalyticsQuery,
  AuditQuery,
  EmailQuery,
  NotificationQuery,
  ReportQuery,
  ReportType,
  SecurityQuery,
  UpdateSettingsInput,
} from '@admin/shared';
import * as analytics from '../services/analyticsService';
import * as report from '../services/reportService';
import * as email from '../services/emailService';
import * as session from '../services/sessionService';
import * as settingsSvc from '../services/settingsService';
import { getSecurityDashboard } from '../services/securityService';
import { getTrainingsOverview } from '../services/trainingOverviewService';
import { repos } from '../repositories';
import { actorFrom } from '../middleware/auth';
import { validatedQuery } from '../middleware/validate';
import { recordAudit } from '../services/auditService';
import { ok } from '../utils/http';

// --- Dashboard / Analytics ---------------------------------------------------
export async function dashboard(_req: Request, res: Response) {
  return ok(res, await analytics.getDashboard());
}
export async function analyticsDashboard(_req: Request, res: Response) {
  return ok(res, await analytics.getDashboard());
}
export async function analyticsApplications(req: Request, res: Response) {
  return ok(res, await analytics.getApplicationsTrend(validatedQuery<AnalyticsQuery>(req)));
}
export async function analyticsDepartments(_req: Request, res: Response) {
  return ok(res, await analytics.getDepartmentAnalytics());
}
export async function analyticsEmails(_req: Request, res: Response) {
  return ok(res, await analytics.getEmailAnalytics());
}
export async function analyticsSecurity(_req: Request, res: Response) {
  return ok(res, await getSecurityDashboard());
}

// --- Trainings overview (read-only, all cells) -------------------------------
export async function trainingsOverview(_req: Request, res: Response) {
  return ok(res, await getTrainingsOverview());
}

// --- Reports -----------------------------------------------------------------
export function reportPreview(type: ReportType) {
  return async (req: Request, res: Response) =>
    ok(res, await report.previewReport(type, validatedQuery<ReportQuery>(req)));
}
export async function reportExport(req: Request, res: Response) {
  const type = req.params.type as ReportType;
  const query = validatedQuery<ReportQuery>(req);
  const file = await report.generateReport(type, query.format ?? 'excel', query);
  await recordAudit({
    actor: actorFrom(req),
    action: 'REPORT_EXPORTED',
    entity: 'report',
    entityId: `${type}:${query.format ?? 'excel'}`,
    newValue: { type, format: query.format ?? 'excel', filename: file.filename },
  });
  res.setHeader('Content-Type', file.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
  return res.send(file.buffer);
}

// --- Audit -------------------------------------------------------------------
export async function auditList(req: Request, res: Response) {
  return ok(res, await repos.audit.list(validatedQuery<AuditQuery>(req)));
}

// --- Emails ------------------------------------------------------------------
export async function emailList(req: Request, res: Response) {
  return ok(res, await email.listEmails(validatedQuery<EmailQuery>(req)));
}
export async function emailGet(req: Request, res: Response) {
  return ok(res, await email.getEmail(req.params.id));
}
export async function emailResend(req: Request, res: Response) {
  return ok(res, await email.resendEmail(actorFrom(req), req.params.id), 'Email resent');
}

// --- Security ----------------------------------------------------------------
export async function securityDashboard(_req: Request, res: Response) {
  return ok(res, await getSecurityDashboard());
}
export async function securityEvents(req: Request, res: Response) {
  return ok(res, await repos.security.list(validatedQuery<SecurityQuery>(req)));
}
export async function securitySessions(_req: Request, res: Response) {
  return ok(res, await session.listSessions());
}
export async function revokeSession(req: Request, res: Response) {
  return ok(res, await session.revokeSession(actorFrom(req), req.params.id), 'Session revoked');
}

// --- Settings ----------------------------------------------------------------
export async function getSettings(_req: Request, res: Response) {
  return ok(res, await settingsSvc.getSettings());
}
export async function updateSettings(req: Request, res: Response) {
  return ok(res, await settingsSvc.updateSettings(actorFrom(req), req.body as UpdateSettingsInput), 'Settings updated');
}

// --- Notifications -----------------------------------------------------------
export async function notificationList(req: Request, res: Response) {
  const query = validatedQuery<NotificationQuery>(req);
  const [list, unreadCount] = await Promise.all([
    repos.notifications.list(query),
    repos.notifications.unreadCount(),
  ]);
  return ok(res, { ...list, unreadCount });
}
export async function notificationMarkRead(req: Request, res: Response) {
  return ok(res, await repos.notifications.markRead(req.params.id));
}
export async function notificationMarkAllRead(_req: Request, res: Response) {
  return ok(res, { count: await repos.notifications.markAllRead() }, 'All notifications marked as read');
}
