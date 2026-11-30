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
import { INCIDENT_STATUSES, PROBLEM_LEVELS, PROBLEM_SOURCES } from '../constants';

// --- Problem log ---------------------------------------------------------------
export const problemQuerySchema = paginationQuery.extend({
  source: z.enum(PROBLEM_SOURCES).optional(),
  level: z.enum(PROBLEM_LEVELS).optional(),
  /** A known-cause key, or "unknown" for rows no known cause matched. */
  causeKey: z.string().trim().max(60).optional(),
  dateFrom: isoDate.optional(),
  dateTo: isoDate.optional(),
  search: z.string().trim().max(120).optional(),
});
export type ProblemQuery = z.infer<typeof problemQuerySchema>;

const text = (max: number) => z.string().trim().max(max);
export const incidentInputSchema = z.object({
  title: text(160).min(3, 'Title is required'),
  status: z.enum(INCIDENT_STATUSES),
  startedAt: isoDate,
  endedAt: isoDate.nullable().optional(),
  affected: z.array(text(40)).max(10).default([]),
  impact: text(2000).default(''),
  cause: text(2000).default(''),
  fix: text(2000).default(''),
  prevention: text(2000).default(''),
  causeKey: text(60).nullable().optional(),
});
export type IncidentInput = z.infer<typeof incidentInputSchema>;
export const incidentUpdateSchema = incidentInputSchema.partial();
export type IncidentUpdate = z.infer<typeof incidentUpdateSchema>;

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
