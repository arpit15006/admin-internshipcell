import { z } from 'zod';
import {
  AUDIT_ACTIONS,
  DEPARTMENTS,
  EMAIL_TEMPLATES,
  EXPORT_FORMATS,
  REPORT_TYPES,
  ROLES,
  SECURITY_EVENT_TYPES,
  SECURITY_SEVERITIES,
  TREND_GRANULARITIES,
} from '../constants';
import { idSchema, isoDate, paginationQuery } from './common';

// --- Audit logs --------------------------------------------------------------
export const auditQuerySchema = paginationQuery.extend({
  action: z.enum(AUDIT_ACTIONS).optional(),
  role: z.enum(ROLES).optional(),
  userId: idSchema.optional(),
  entity: z.string().trim().max(40).optional(),
  dateFrom: isoDate.optional(),
  dateTo: isoDate.optional(),
  search: z.string().trim().max(120).optional(),
});
export type AuditQuery = z.infer<typeof auditQuerySchema>;

// --- Email monitoring --------------------------------------------------------
export const emailQuerySchema = paginationQuery.extend({
  template: z.enum(EMAIL_TEMPLATES).optional(),
  status: z.enum(['sent', 'failed', 'pending']).optional(),
  search: z.string().trim().max(120).optional(),
});
export type EmailQuery = z.infer<typeof emailQuerySchema>;

// --- Security events ---------------------------------------------------------
export const securityQuerySchema = paginationQuery.extend({
  type: z.enum(SECURITY_EVENT_TYPES).optional(),
  severity: z.enum(SECURITY_SEVERITIES).optional(),
  search: z.string().trim().max(120).optional(),
});
export type SecurityQuery = z.infer<typeof securityQuerySchema>;

// --- Notifications -----------------------------------------------------------
export const notificationQuerySchema = paginationQuery.extend({
  unreadOnly: z.coerce.boolean().optional().default(false),
});
export type NotificationQuery = z.infer<typeof notificationQuerySchema>;

// --- Analytics ---------------------------------------------------------------
export const analyticsQuerySchema = z.object({
  granularity: z.enum(TREND_GRANULARITIES).default('daily'),
  department: z.enum(DEPARTMENTS).optional(),
  role: z.enum(ROLES).optional(),
  dateFrom: isoDate.optional(),
  dateTo: isoDate.optional(),
});
export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;

// --- Reports -----------------------------------------------------------------
export const reportQuerySchema = z.object({
  type: z.enum(REPORT_TYPES).optional(),
  format: z.enum(EXPORT_FORMATS).optional(),
  department: z.enum(DEPARTMENTS).optional(),
  role: z.enum(ROLES).optional(),
  dateFrom: isoDate.optional(),
  dateTo: isoDate.optional(),
});
export type ReportQuery = z.infer<typeof reportQuerySchema>;
