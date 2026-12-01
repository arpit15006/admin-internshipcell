import type {
  AdvertisementStatus,
  ApplicationStatus,
  AuditAction,
  Department,
  EmailDeliveryStatus,
  EmailTemplate,
  EntityStatus,
  NotificationType,
  Role,
  SecurityEventType,
  SecuritySeverity,
  UserStatus,
} from '../constants';

export interface BaseEntity {
  id: string;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// User (all roles in the ecosystem)
// ---------------------------------------------------------------------------
export interface User extends BaseEntity {
  name: string;
  email: string;
  role: Role;
  department: Department | null;
  /** 10-digit mobile number (mandatory for admin-created users). */
  phone?: string;
  /** Set for self-registered students — links to their `students` document. */
  studentId?: string;
  status: UserStatus;
  passwordHash: string;
  lastLoginAt: string | null;
  isDeleted: boolean;
  deletedAt: string | null;
  failedLoginAttempts?: number;
  lockoutUntil?: string | null;
}
export type SafeUser = Omit<User, 'passwordHash' | 'failedLoginAttempts' | 'lockoutUntil'> & {
  impersonatorId?: string;
};

// ---------------------------------------------------------------------------
// Department
// ---------------------------------------------------------------------------
export interface Department_ extends BaseEntity {
  name: string;
  code: string;
  /** ID reference to the coordinator User document. */
  coordinatorId: string | null;
  /** Display snapshot — soft reference for list views without a join. */
  coordinatorName: string | null;
  status: EntityStatus;
  description: string;
  isDeleted: boolean;
  deletedAt: string | null;
  // Denormalized counters kept in sync by the service layer.
  userCount: number;
}

// ---------------------------------------------------------------------------
// Cell
// ---------------------------------------------------------------------------
export interface Cell extends BaseEntity {
  name: string;
  /** ID reference to the assigned Cell Officer User document. */
  officerId: string | null;
  /** Display snapshot — soft reference for list views without a join. */
  officerName: string | null;
  departments: Department[];
  status: EntityStatus;
  description: string;
  isDeleted: boolean;
  deletedAt: string | null;
  /** Coordinator account that owns this (legacy) cell's login. */
  coordinatorId?: string | null;
  loginId?: string;
  loginPassword?: string;
}

// ---------------------------------------------------------------------------
// Advertisement (system-wide, read-only in admin)
// ---------------------------------------------------------------------------
export interface Advertisement extends BaseEntity {
  title: string;
  department: Department;
  vacancy: number;
  status: AdvertisementStatus;
  createdByName: string;
  applicationsCount: number;
}

// ---------------------------------------------------------------------------
// Application workflow sub-documents
// Read-only views of lifecycle data — these fields belong to the application,
// not to the student profile.
// ---------------------------------------------------------------------------

/** Canonical timeline entry for every state transition in the pipeline. */
export interface TimelineEntry {
  id: string;
  at: string;       // ISO timestamp
  type: string;     // e.g. 'applied' | 'interview_scheduled' | 'training_started'
  title: string;
  description: string;
  by: string;       // userId or 'system'
  role?: string;
  remarks?: string;
  previousStatus?: string;
  currentStatus?: string;
}

/** Rejection details — application-specific, not a student attribute. */
export interface RejectionInfo {
  reason: string;
  detail: string;
  rejectedAt: string;
  rejectedBy: string;
}

/** Interview scheduling details set by the Cell Officer. */
export interface InterviewDetails {
  date: string;
  time: string;
  venue: string;
  remarks: string;
}

/** Result recorded after the interview is completed. */
export interface InterviewResult {
  result: string;
  remarks: string;
  recommendation: string;
  decision: string;
  completedAt: string;
  completedBy: string;
}

/** Joining / offer letter details — set when student is Ready To Join. */
export interface JoiningDetails {
  startDate: string;
  joiningTime: string;
  reportingVenue: string;
  reportingInstructions: string;
  offerLetterNotes: string;
  offerLetterSentAt?: string;
}

// ---------------------------------------------------------------------------
// Application (system-wide, read-only in admin — for analytics & inspection)
//
// Design rules:
// • Permanent student profile data (education, references, resume) is NOT
//   duplicated here — source it from the Student document via studentId.
// • Workflow sub-documents (interview, training, joining) DO belong here
//   because they are application-specific, not student-profile data.
// • roundOne is REMOVED — it is a legacy field mapped to Interview Scheduled.
// • IDs are the canonical join keys; name snapshots exist for list views only.
// ---------------------------------------------------------------------------
export interface Application extends BaseEntity {
  // --- Canonical ID references (join keys) ---
  studentId: string;
  advertisementId: string;
  /** Legacy cell routing — superseded by assignedDepartment. */
  assignedCellId: string | null;
  /** Administrative department (of the 78) the student trains in. */
  assignedDepartment?: string | null;
  trainingId: string | null;
  officerId: string | null;
  coordinatorId: string | null;

  // --- Minimal display snapshots (for list/analytics views without a join) ---
  studentName: string;
  enrollmentNumber: string;
  advertisementTitle: string;
  department: Department;

  // --- Application-specific data (not duplicated from student profile) ---
  /** CGPA at the time of application — may differ from current student CGPA. */
  cgpa: number;
  status: ApplicationStatus;
  appliedDate: string;

  // --- Workflow lifecycle fields (application-specific) ---
  timeline: TimelineEntry[];
  rejection: RejectionInfo | null;
  interviewDetails: InterviewDetails | null;
  interviewResult: InterviewResult | null;
  joiningDetails: JoiningDetails | null;
}

// ---------------------------------------------------------------------------
// Student (shared collection — owned by Student Portal). Admin reads it, and
// writes exactly two fields (institute, department) through the narrow
// origin-correction command — see services/studentService.ts.
// ---------------------------------------------------------------------------
export interface Student {
  id: string;
  studentId: string;
  studentName: string;
  enrollmentNumber: string;
  /** Academic institute code chosen at signup — Admin-correctable only. */
  institute?: string;
  department: string;
  semester: number;
  email: string;
  contactNumber: string;
  cgpa: number;
  skills: string[];
  address: string;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Training (shared collection — read-only in admin)
// ---------------------------------------------------------------------------
export interface Training {
  id: string;
  trainingId: string;
  applicationId: string;
  studentId: string;
  internshipId: string;
  mentorName: string;
  mentorContact: string;
  startDate: string;
  endDate: string;
  duration: number;
  reportingTime: string;
  reportingLocation: string;
  objectives: string;
  status: string;
  trainingStatus: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

// ---------------------------------------------------------------------------
// Audit log (append-only)
// ---------------------------------------------------------------------------
export interface AuditLog {
  id: string;
  action: AuditAction;
  userId: string;
  userName: string;
  role: Role;
  entity: string;
  entityId: string;
  previousValue: unknown;
  newValue: unknown;
  ip: string;
  timestamp: string;
}

// ---------------------------------------------------------------------------
// Email log
// ---------------------------------------------------------------------------
export interface EmailLog {
  id: string;
  recipient: string;
  recipientName: string;
  template: EmailTemplate;
  subject: string;
  html: string;
  sentBy: string;
  sentByName: string;
  sentAt: string;
  deliveryStatus: EmailDeliveryStatus;
  previewUrl: string | null;
  error: string | null;
  // Shared email-service delivery metadata.
  provider?: string;
  messageId?: string | null;
  retryCount?: number;
}

// ---------------------------------------------------------------------------
// Security event
// ---------------------------------------------------------------------------
export interface SecurityEvent {
  id: string;
  type: SecurityEventType;
  userId: string | null;
  userName: string | null;
  ip: string;
  severity: SecuritySeverity;
  message: string;
  timestamp: string;
}

// ---------------------------------------------------------------------------
// Problem log (written by every backend and the server scripts) and the
// incident history kept with it in Admin → Problem Log.
// ---------------------------------------------------------------------------
export interface ProblemLog {
  id: string;
  /** PM2 app name (tec-backend, …) or a script (backup, boot). */
  source: string;
  host: string;
  level: 'warn' | 'error';
  message: string;
  detail: string;
  /** Detail of the latest repeat, when count > 1. */
  lastDetail?: string;
  /** Key of the matched known cause, or null when it is not a known error. */
  causeKey: string | null;
  cause: string | null;
  fix: string | null;
  /** Times it happened; repeats within 10 minutes raise this instead of adding rows. */
  count: number;
  firstAt: string;
  lastAt: string;
}

export interface ProblemSummary {
  last24h: { errors: number; warnings: number };
  bySource7d: { source: string; count: number }[];
  topCauses7d: { causeKey: string | null; cause: string | null; count: number; lastAt: string }[];
}

export interface Incident {
  id: string;
  title: string;
  status: 'open' | 'resolved';
  startedAt: string;
  endedAt: string | null;
  /** Portals or parts affected, free text list (e.g. "Student", "Email"). */
  affected: string[];
  impact: string;
  cause: string;
  fix: string;
  prevention: string;
  /** Known-cause key from the problem log, to link the two. */
  causeKey: string | null;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Session (active sessions for session-management)
// ---------------------------------------------------------------------------
export interface Session {
  id: string;
  userId: string;
  userName: string;
  role: Role;
  ip: string;
  userAgent: string;
  createdAt: string;
  lastActiveAt: string;
  revoked: boolean;
}

// ---------------------------------------------------------------------------
// Notification
// ---------------------------------------------------------------------------
export interface Notification {
  id: string;
  title: string;
  message: string;
  type: NotificationType;
  entityId: string | null;
  link: string | null;
  read: boolean;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Settings (single document)
// ---------------------------------------------------------------------------
/**
 * Settings an administrator can actually change from the portal.
 *
 * Everything here is read by the running system. Fields that only looked
 * configurable — portal name, token lifetimes, the rate limit, session timeout —
 * were removed rather than left on screen: their real values come from the
 * server's environment, so editing them changed nothing while appearing to
 * work, which is worse than not offering them at all.
 */
export interface Settings {
  auth: {
    passwordMinLength: number;
    passwordRequireUppercase: boolean;
    passwordRequireNumber: boolean;
  };
  /**
   * SMTP delivery. These ARE used: the mail transport is built from them, and
   * saving new values rebuilds it without a restart. Left empty, the transport
   * falls back to the server environment so a fresh install still sends mail.
   */
  email: {
    smtpHost: string;
    smtpPort: number;
    smtpUsername: string;
    smtpPassword: string;
    fromAddress: string;
    /**
     * The Internship Cell's own inbox for milestone mails (training completed,
     * student joined, reject/terminate alerts). Read by the TEC and Coordinator
     * backends; blank = their COORDINATOR_EMAIL / TEC_NOTIFY_EMAIL env value.
     */
    internshipCellInbox: string;
  };
  security: {
    accountLockThreshold: number;
  };
  updatedAt: string;
}
