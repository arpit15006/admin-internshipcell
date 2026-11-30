/**
 * Central enums & constants — single source of truth shared by backend & frontend.
 * Keep free of runtime dependencies so it imports anywhere.
 */

// ---------------------------------------------------------------------------
// Roles (the admin portal governs ALL roles in the ecosystem)
// ---------------------------------------------------------------------------
export const ROLES = [
  'admin',
  'internship_cell',
  'coordinator',
  'student',
] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrator',
  internship_cell: 'Internship Officer',
  coordinator: 'Department Coordinator',
  student: 'Student',
};

// ---------------------------------------------------------------------------
// Generic active/suspended status for users, departments, cells
// ---------------------------------------------------------------------------
export const ENTITY_STATUSES = ['active', 'suspended', 'archived'] as const;
export type EntityStatus = (typeof ENTITY_STATUSES)[number];

export const USER_STATUSES = ['active', 'suspended'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

// ---------------------------------------------------------------------------
// Application workflow state — canonical pipeline (compile-time safe).
// This is the ONLY status vocabulary exposed through the API, UI, and types.
// Legacy strings (Pending, Under Review, Shortlisted, Round1Completed, etc.)
// are NEVER exposed here — they are translated to canonical values inside the
// compatibility mapper at the data boundary.
// ---------------------------------------------------------------------------
export const APPLICATION_WORKFLOW_STATE = {
  APPLIED: 'Applied',
  INTERVIEW_SCHEDULED: 'Interview Scheduled',
  SELECTED_FOR_TRAINING: 'Selected For Training',
  TRAINING_IN_PROGRESS: 'Training In Progress',
  TRAINING_COMPLETED: 'Training Completed',
  REJECTED: 'Rejected',
  READY_TO_JOIN: 'Ready To Join',
  JOINED: 'Joined',
} as const;

export type ApplicationStatus =
  (typeof APPLICATION_WORKFLOW_STATE)[keyof typeof APPLICATION_WORKFLOW_STATE];

/**
 * What users see for a status, where it differs from the stored value. The
 * stored value never changes — every portal matches on it — only the label.
 * "Selected For Training" reads "Selected for Round 2": the interview is
 * Round 1, department training is Round 2.
 */
export const APPLICATION_STATUS_LABELS: Partial<Record<string, string>> = {
  [APPLICATION_WORKFLOW_STATE.SELECTED_FOR_TRAINING]: 'Selected for Round 2',
};
export function applicationStatusLabel(status: string): string {
  return APPLICATION_STATUS_LABELS[status] ?? status;
}

/** Ordered array of canonical workflow states. Used for type-safe enum checks. */
export const APPLICATION_STATUSES = Object.values(
  APPLICATION_WORKFLOW_STATE,
) as ApplicationStatus[];

// ---------------------------------------------------------------------------
// Advertisement status
// ---------------------------------------------------------------------------
export const ADVERTISEMENT_STATUSES = [
  'Draft',
  'Published',
  'Closed',
  'Archived',
] as const;
export type AdvertisementStatus = (typeof ADVERTISEMENT_STATUSES)[number];

// ---------------------------------------------------------------------------
// Email templates + delivery status
// ---------------------------------------------------------------------------
export const EMAIL_TEMPLATES = [
  // Legacy officer-driven templates (kept for backward compatibility).
  'shortlist',
  'interview_call',
  'rejection',
  'round_completion',
  'account_created',
  'password_reset',
  // Lifecycle templates served by the shared Nodemailer email service.
  'welcome',
  'application_submitted',
  'new_application',
  'interview_scheduled',
  'interview_reminder',
  'selected_for_training',
  'training_started',
  'training_updated',
  'training_completed',
  'ready_to_join',
  'completion_certificate',
  'offer_letter',
] as const;
export type EmailTemplate = (typeof EMAIL_TEMPLATES)[number];

export const EMAIL_TEMPLATE_LABELS: Record<EmailTemplate, string> = {
  shortlist: 'Shortlist Email',
  interview_call: 'Interview Call Email',
  rejection: 'Rejection Email',
  round_completion: 'Round Completion Email',
  account_created: 'Account Created Email',
  password_reset: 'Password Reset Email',
  welcome: 'Welcome Email',
  application_submitted: 'Application Submitted Email',
  new_application: 'New Application Alert',
  interview_scheduled: 'Interview Scheduled Email',
  interview_reminder: 'Interview Reminder Email',
  selected_for_training: 'Selected for Round 2 Email',
  training_started: 'Training Started Email',
  training_updated: 'Training Updated Email',
  training_completed: 'Training Completed Email',
  ready_to_join: 'Ready To Join Email',
  completion_certificate: 'Completion Certificate Email',
  offer_letter: 'Offer Letter Email',
};

export const EMAIL_DELIVERY_STATUSES = ['sent', 'failed', 'pending'] as const;
export type EmailDeliveryStatus = (typeof EMAIL_DELIVERY_STATUSES)[number];

// ---------------------------------------------------------------------------
// Audit actions
// ---------------------------------------------------------------------------
export const AUDIT_ACTIONS = [
  'USER_CREATED',
  'USER_EDITED',
  'USER_SUSPENDED',
  'USER_ACTIVATED',
  'USER_DELETED',
  'USER_PURGED',
  'USER_PASSWORD_RESET',
  'USER_ROLE_CHANGED',
  'DEPARTMENT_CREATED',
  'DEPARTMENT_EDITED',
  'DEPARTMENT_ARCHIVED',
  'DEPARTMENT_DELETED',
  'CELL_CREATED',
  'CELL_EDITED',
  'CELL_ARCHIVED',
  'CELL_DELETED',
  'SETTINGS_UPDATED',
  'EMAIL_RESENT',
  'REPORT_EXPORTED',
  'SESSION_REVOKED',
  'IMPERSONATION_STARTED',
  'IMPERSONATION_STOPPED',
  'AUTH_LOGIN',
  'AUTH_LOGOUT',
  'USERS_BULK_IMPORTED',
  'USERS_BULK_STATUS_CHANGED',
  // Institute + academic department are picked once at student signup and are
  // immutable to the student — only an Admin may correct them afterwards, so
  // every correction must leave a trail.
  'STUDENT_ORIGIN_CHANGED',
  'STUDENT_ENROLLMENT_CHANGED',
  'STUDENT_ENROLLMENT_RELEASED',
  // Institute master data. Codes and department names are stored as plain text
  // on every student record, so each change is auditable.
  'INSTITUTE_CREATED',
  'INSTITUTE_UPDATED',
  'INSTITUTE_DELETED',
  'INSTITUTE_DEPARTMENT_ADDED',
  'INSTITUTE_DEPARTMENT_UPDATED',
  'INSTITUTE_DEPARTMENT_DELETED',
  // Advertisements are owned by the TEC portal; Admin may only retire one.
  'ADVERTISEMENT_CLOSED',
  'ADVERTISEMENT_ARCHIVED',
  // Problem Log → Incident history entries.
  'INCIDENT_CREATED',
  'INCIDENT_UPDATED',
  'INCIDENT_DELETED',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/**
 * Where a problem-log row came from: PM2 app names of the four backends, plus
 * the server scripts in the deploy repo (deploy/backup.sh, deploy/boot.sh).
 */
export const PROBLEM_SOURCES = [
  'tec-backend',
  'admin-backend',
  'student-backend',
  'coordinator-backend',
  'backup',
  'boot',
] as const;
export const PROBLEM_SOURCE_LABELS: Record<string, string> = {
  'tec-backend': 'Internship Cell',
  'admin-backend': 'Admin',
  'student-backend': 'Student',
  'coordinator-backend': 'Coordinator',
  backup: 'Nightly backup',
  boot: 'Server reboot',
};
export const PROBLEM_LEVELS = ['error', 'warn'] as const;
export const INCIDENT_STATUSES = ['open', 'resolved'] as const;

// ---------------------------------------------------------------------------
// Security events + severity
// ---------------------------------------------------------------------------
export const SECURITY_EVENT_TYPES = [
  'LOGIN_FAILED',
  'ACCOUNT_LOCKED',
  'RATE_LIMIT_HIT',
  'PASSWORD_RESET',
  'ROLE_CHANGED',
  'USER_SUSPENDED',
  'SUSPICIOUS_ACTIVITY',
  'MASS_DELETION_ATTEMPT',
] as const;
export type SecurityEventType = (typeof SECURITY_EVENT_TYPES)[number];

export const SECURITY_SEVERITIES = ['low', 'medium', 'high', 'critical'] as const;
export type SecuritySeverity = (typeof SECURITY_SEVERITIES)[number];

// ---------------------------------------------------------------------------
// Notification types
// ---------------------------------------------------------------------------
export const NOTIFICATION_TYPES = [
  'user',
  'department',
  'cell',
  'advertisement',
  'application',
  'email',
  'security',
  'system',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

// ---------------------------------------------------------------------------
// Departments (10) — used by seed + filters
// ---------------------------------------------------------------------------
export const DEPARTMENTS = [
  'Computer Science',
  'Information Technology',
  'Electronics & Communication',
  'Electrical Engineering',
  'Mechanical Engineering',
  'Civil Engineering',
  'Chemical Engineering',
  'Biotechnology',
  'Mathematics & Computing',
  'Data Science',
] as const;
// Post cell→department restructure the system runs on the 78 administrative
// departments seeded from the college sheet (DB-driven), so Department is an
// open string. The legacy 10-entry DEPARTMENTS list above remains only for
// old seed data / fallback filters.
export type Department = string;

// ---------------------------------------------------------------------------
// Report types & export formats
// ---------------------------------------------------------------------------
export const REPORT_TYPES = [
  'users',
  'departments',
  'internships',
  'selections',
  'training',
  'placements',
  'emails',
  'security',
  'audit',
] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export const EXPORT_FORMATS = ['excel', 'csv', 'pdf'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

// ---------------------------------------------------------------------------
// Analytics trend granularity
// ---------------------------------------------------------------------------
export const TREND_GRANULARITIES = ['daily', 'weekly', 'monthly'] as const;
export type TrendGranularity = (typeof TREND_GRANULARITIES)[number];

// ---------------------------------------------------------------------------
// Misc limits
// ---------------------------------------------------------------------------
export const PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100,
};

export const GENERIC_ERROR_MESSAGE = 'Something went wrong';

// Security alert thresholds (PRD: 20 failed logins, 10 rate-limit hits, etc.)
export const SECURITY_THRESHOLDS = {
  FAILED_LOGINS: 20,
  RATE_LIMIT_HITS: 10,
};
