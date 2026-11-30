import mongoose, { type Model } from 'mongoose';

// Type-level escape hatch: mongoose 8.x Schema/model generic inference explodes
// TypeScript's memory (>8 GB heap) on a 20-schema file, OOM-killing `tsc`.
// Runtime behaviour is IDENTICAL — typing is applied once at the makeModel<T>
// boundary below instead of per-schema.
type LooseSchema = {
  new (def: Record<string, unknown>, opts?: unknown): LooseSchemaInstance;
  Types: typeof mongoose.Schema.Types;
};
type LooseSchemaInstance = { index: (spec: Record<string, 1 | -1>, opts?: Record<string, unknown>) => void };
const Schema = mongoose.Schema as unknown as LooseSchema;
const looseModel = mongoose.model as unknown as (
  name: string,
  schema: LooseSchemaInstance,
  collection: string,
) => unknown;
const models = mongoose.models as Record<string, unknown>;
import {
  ADVERTISEMENT_STATUSES,
  APPLICATION_STATUSES,
  AUDIT_ACTIONS,
  DEPARTMENTS,
  EMAIL_DELIVERY_STATUSES,
  EMAIL_TEMPLATES,
  ENTITY_STATUSES,
  NOTIFICATION_TYPES,
  ROLES,
  SECURITY_EVENT_TYPES,
  SECURITY_SEVERITIES,
  USER_STATUSES,
  type Advertisement,
  type Application,
  type AuditLog,
  type Cell,
  type Department_,
  type EmailLog,
  type Notification,
  type SecurityEvent,
  type ProblemLog,
  type Incident,
  type Session,
  type Settings,
  type Student,
  type Training,
  type User,
} from '@admin/shared';

/**
 * Mongoose models for the shared `parul_internship_system` database —
 * the SAME database used by the Internship Cell Portal.
 *
 * Documents keep their string `id` field; the ObjectId `_id` / `__v` are
 * hidden via toJSON / toObject transforms so returned plain objects match
 * the shared entity types exactly.
 */

const baseOptions = {
  toJSON: {
    virtuals: false,
    versionKey: false,
    transform(_doc: unknown, ret: Record<string, unknown>) {
      delete ret._id;
      return ret;
    },
  },
  toObject: {
    virtuals: false,
    versionKey: false,
    transform(_doc: unknown, ret: Record<string, unknown>) {
      delete ret._id;
      return ret;
    },
  },
} as const;

function makeModel<T>(name: string, schema: LooseSchemaInstance, collection: string): Model<T> {
  return (models[name] ?? looseModel(name, schema, collection)) as Model<T>;
}

const S = { type: String };
const idField = { type: String, required: true, unique: true, index: true };

// ---------------------------------------------------------------------------
// User
// ---------------------------------------------------------------------------
const userSchema = new Schema(
  {
    id: idField,
    name: { type: String, required: true },
    email: { type: String, required: true, index: true },
    role: { type: String, required: true },
    department: { type: String, default: null },
    phone: { type: String, default: '' },
    status: { type: String, enum: USER_STATUSES, default: 'active' },
    // Emergency-access account (npm run seed:breakglass). Kept out of the User
    // Management roster because its credentials are handed to the University
    // directly rather than managed here. It is NOT hidden anywhere that
    // matters for oversight: it still authenticates, and every action it takes
    // still appears in the audit log and the Security Center under its name.
    isBreakGlass: { type: Boolean, default: false },
    passwordHash: { type: String, required: true },
    lastLoginAt: { type: String, default: null },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: String, default: null },
    failedLoginAttempts: { type: Number, default: 0 },
    lockoutUntil: { type: String, default: null },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  baseOptions,
);
userSchema.index({ role: 1, status: 1 });
userSchema.index({ isDeleted: 1, status: 1 });
export const UserModel = makeModel<User>('User', userSchema, 'users');

// ---------------------------------------------------------------------------
// Department
// ---------------------------------------------------------------------------
const departmentSchema = new Schema(
  {
    id: idField,
    name: { type: String, required: true },
    code: { type: String, default: '' },
    coordinatorId: { type: String, default: null, index: true },
    coordinatorName: { type: String, default: null },
    status: { type: String, enum: ENTITY_STATUSES, default: 'active' },
    description: { type: String, default: '' },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: String, default: null },
    userCount: { type: Number, default: 0 },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  baseOptions,
);
departmentSchema.index({ name: 1 }); // Feedback / coordinator lookups by department name
export const DepartmentModel = makeModel<Department_>('Department', departmentSchema, 'departments');

// ---------------------------------------------------------------------------
// Institute — academic hierarchy (institute → academic departments) used for
// student signup. Admin-owned master data seeded from the college sheet.
// ---------------------------------------------------------------------------
export interface InstituteDoc {
  id: string;
  code: string;
  departments: Array<{ name: string }>;
  createdAt: string;
  updatedAt: string;
}
const instituteSchema = new Schema(
  {
    id: idField,
    code: { type: String, required: true, unique: true, index: true },
    departments: {
      type: [{ _id: false, name: { type: String, required: true } }],
      default: [],
    },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  baseOptions,
);
export const InstituteModel = makeModel<InstituteDoc>('Institute', instituteSchema, 'institutes');

// ---------------------------------------------------------------------------
// Cell — strict:false preserves legacy shape from sibling apps.
// ---------------------------------------------------------------------------
const cellSchema = new Schema(
  {
    id: { type: String, index: true },
    name: { type: String },
    officerId: { type: String, default: null, index: true },
    officerName: { type: String, default: null },
    departments: { type: [String], default: [] },
    status: { type: String, default: 'active' },
    description: { type: String, default: '' },
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: String, default: null },
    createdAt: { type: String },
    updatedAt: { type: String },
    loginId: { type: String, default: null },
    loginPassword: { type: String, default: null },
  },
  { ...baseOptions, strict: false },
);
export const CellModel = makeModel<Cell>('Cell', cellSchema, 'cells');

// ---------------------------------------------------------------------------
// Advertisement (read-only in admin, analytics only)
// ---------------------------------------------------------------------------
const advertisementSchema = new Schema(
  {
    id: idField,
    title: { type: String, required: true },
    department: { type: String, enum: DEPARTMENTS },
    vacancy: { type: Number, default: 0 },
    status: { type: String, enum: ADVERTISEMENT_STATUSES },
    createdByName: { type: String, default: '' },
    applicationsCount: { type: Number, default: 0 },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { ...baseOptions, strict: false },
);
advertisementSchema.index({ department: 1, status: 1 });
advertisementSchema.index({ advertisementId: 1 }); // TEC enrich joins ads by advertisementId
export const AdvertisementModel = makeModel<Advertisement>(
  'Advertisement',
  advertisementSchema,
  'advertisements',
);

// ---------------------------------------------------------------------------
// Application — canonical workflow-stage schema.
//
// Design decisions:
// • education[], references[], resume are NOT stored here — source them from
//   the Student document via studentId.
// • roundOne is REMOVED — the mapper translates Round1Completed →
//   Interview Scheduled at the data boundary.
// • All lifecycle sub-documents (interview, training, joining) belong here
//   because they are application-specific.
// • strict:false tolerates extra fields written by sibling portals.
// ---------------------------------------------------------------------------

const timelineSchema = new Schema(
  {
    id: S,
    at: S,
    type: S,
    title: S,
    description: S,
    by: S,
    role: { type: String, default: null },
    remarks: { type: String, default: null },
    previousStatus: { type: String, default: null },
    currentStatus: { type: String, default: null },
  },
  { _id: false },
);

const rejectionSchema = new Schema(
  {
    reason: S,
    detail: { type: String, default: '' },
    rejectedAt: S,
    rejectedBy: S,
  },
  { _id: false },
);

const interviewDetailsSchema = new Schema(
  {
    date: S,
    time: S,
    venue: S,
    remarks: { type: String, default: '' },
  },
  { _id: false },
);

const interviewResultSchema = new Schema(
  {
    result: S,
    remarks: { type: String, default: '' },
    recommendation: { type: String, default: '' },
    decision: { type: String, default: '' },
    completedAt: S,
    completedBy: S,
  },
  { _id: false },
);

const joiningDetailsSchema = new Schema(
  {
    startDate: S,
    joiningTime: S,
    reportingVenue: S,
    reportingInstructions: { type: String, default: '' },
    offerLetterNotes: { type: String, default: '' },
    offerLetterSentAt: { type: String, default: null },
  },
  { _id: false },
);

const applicationSchema = new Schema(
  {
    id: { type: String, index: true },
    applicationId: { type: String, index: true }, // sibling-portal alias

    // Canonical ID references (join keys)
    studentId: { type: String, index: true },
    advertisementId: { type: String, index: true },
    assignedCellId: { type: String, default: null, index: true },
    trainingId: { type: String, default: null, index: true },
    officerId: { type: String, default: null },
    coordinatorId: { type: String, default: null },

    // Display snapshots (for list/analytics views without a join)
    studentName: { type: String, default: '' },
    enrollmentNumber: { type: String, index: true },
    advertisementTitle: { type: String, default: '' },
    department: { type: String, enum: DEPARTMENTS },

    // Application-specific (not duplicated from student profile)
    cgpa: { type: Number, default: 0 },
    status: { type: String, enum: APPLICATION_STATUSES, index: true },
    appliedDate: { type: String, index: true },

    // Workflow lifecycle fields
    timeline: { type: [timelineSchema], default: [] },
    rejection: { type: rejectionSchema, default: null },
    interviewDetails: { type: interviewDetailsSchema, default: null },
    interviewResult: { type: interviewResultSchema, default: null },
    joiningDetails: { type: joiningDetailsSchema, default: null },

    createdAt: { type: String },
    updatedAt: { type: String },
  },
  { ...baseOptions, strict: false },
);

// Compound indexes for common dashboard and workflow queries
applicationSchema.index({ status: 1, department: 1 });
applicationSchema.index({ studentId: 1, status: 1 });
applicationSchema.index({ advertisementId: 1, status: 1 });
applicationSchema.index({ appliedDate: -1, status: 1 });
applicationSchema.index({ createdAt: -1 });
applicationSchema.index({ updatedAt: -1 });
applicationSchema.index({ userId: 1 }); // Student portal queries applications by userId

export const ApplicationModel = makeModel<Application>('Application', applicationSchema, 'applications');

// ---------------------------------------------------------------------------
// Audit log (append-only)
// ---------------------------------------------------------------------------
const auditSchema = new Schema(
  {
    id: idField,
    action: { type: String, enum: AUDIT_ACTIONS, required: true },
    userId: S,
    userName: S,
    role: { type: String, enum: ROLES },
    entity: { type: String, index: true },
    entityId: { type: String, index: true },
    previousValue: { type: Schema.Types.Mixed, default: null },
    newValue: { type: Schema.Types.Mixed, default: null },
    ip: { type: String, default: '' },
    timestamp: { type: String, required: true },
    /**
     * TTL anchor. `timestamp` is an ISO string, which a MongoDB TTL index
     * cannot act on, so retention is carried by this Date instead. It MUST be
     * declared here: the schema is strict, and an undeclared field is silently
     * dropped on write.
     */
    expireAt: { type: Date, default: null },
  },
  baseOptions,
);
auditSchema.index({ timestamp: -1 });
// Server-side expiry: rows are removed once expireAt passes. Rows written
// before this field existed have null and are kept indefinitely.
auditSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });
auditSchema.index({ userId: 1, timestamp: -1 });
auditSchema.index({ action: 1, timestamp: -1 });
export const AuditLogModel = makeModel<AuditLog>('AuditLog', auditSchema, 'auditLogs');

// ---------------------------------------------------------------------------
// Email log
// ---------------------------------------------------------------------------
const emailSchema = new Schema(
  {
    id: idField,
    recipient: { type: String, required: true },
    recipientName: { type: String, default: '' },
    template: { type: String, enum: EMAIL_TEMPLATES },
    subject: { type: String, default: '' },
    html: { type: String, default: '' },
    sentBy: { type: String, default: '' },
    sentByName: { type: String, default: '' },
    sentAt: { type: String, required: true },
    deliveryStatus: { type: String, enum: EMAIL_DELIVERY_STATUSES },
    previewUrl: { type: String, default: null },
    error: { type: String, default: null },
    provider: { type: String, default: 'smtp' },
    messageId: { type: String, default: null },
    retryCount: { type: Number, default: 0 },
    expireAt: { type: Date, default: null },
  },
  { ...baseOptions, strict: false },
);
// Server-side expiry, like auditLogs: every portal stamps new rows with
// expireAt = sent + EMAIL_LOG_RETENTION_DAYS (default 730). Email logs were
// never deleted and only grow. Rows written before this have no expireAt and
// are kept (see SYSTEM.md for the one-off backfill).
emailSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });
emailSchema.index({ sentAt: -1 });
emailSchema.index({ deliveryStatus: 1 });
export const EmailLogModel = makeModel<EmailLog>('EmailLog', emailSchema, 'emailLogs');

// ---------------------------------------------------------------------------
// Security event
// ---------------------------------------------------------------------------
const securitySchema = new Schema(
  {
    id: idField,
    type: { type: String, enum: SECURITY_EVENT_TYPES, required: true },
    userId: { type: String, default: null },
    userName: { type: String, default: null },
    ip: { type: String, default: '' },
    severity: { type: String, enum: SECURITY_SEVERITIES, default: 'low' },
    message: { type: String, default: '' },
    timestamp: { type: String, required: true },
  },
  baseOptions,
);
securitySchema.index({ timestamp: -1 });
securitySchema.index({ type: 1, severity: 1 });
securitySchema.index({ userId: 1, timestamp: -1 });
export const SecurityEventModel = makeModel<SecurityEvent>('SecurityEvent', securitySchema, 'securityEvents');

// ---------------------------------------------------------------------------
// Problem log — shared: every backend and the deploy scripts append rows
// (utils/problemLog.ts and its copies); Admin reads them on Problem Log.
// strict:false because writers add fields such as lastDetail.
// ---------------------------------------------------------------------------
const problemSchema = new Schema(
  {
    id: idField,
    source: { type: String, default: '' },
    host: { type: String, default: '' },
    level: { type: String, default: 'error' },
    message: { type: String, default: '' },
    detail: { type: String, default: '' },
    causeKey: { type: String, default: null },
    cause: { type: String, default: null },
    fix: { type: String, default: null },
    count: { type: Number, default: 1 },
    firstAt: { type: String, required: true },
    lastAt: { type: String, required: true },
    expireAt: { type: Date, default: null },
  },
  { ...baseOptions, strict: false },
);
// Rows expire after PROBLEM_LOG_RETENTION_DAYS (default 180), stamped by the writer.
problemSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });
problemSchema.index({ lastAt: -1 });
problemSchema.index({ source: 1, lastAt: -1 });
problemSchema.index({ causeKey: 1, lastAt: -1 });
export const ProblemLogModel = makeModel<ProblemLog>('ProblemLog', problemSchema, 'problemLogs');

// Incident history (Problem Log → Incident history), owned by Admin.
const incidentSchema = new Schema(
  {
    id: idField,
    title: { type: String, required: true },
    status: { type: String, enum: ['open', 'resolved'], default: 'open' },
    startedAt: { type: String, required: true },
    endedAt: { type: String, default: null },
    affected: { type: [String], default: [] },
    impact: { type: String, default: '' },
    cause: { type: String, default: '' },
    fix: { type: String, default: '' },
    prevention: { type: String, default: '' },
    causeKey: { type: String, default: null },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  baseOptions,
);
incidentSchema.index({ startedAt: -1 });
export const IncidentModel = makeModel<Incident>('Incident', incidentSchema, 'incidents');

// ---------------------------------------------------------------------------
// Session
// ---------------------------------------------------------------------------
const sessionSchema = new Schema(
  {
    id: idField,
    userId: { type: String, required: true, index: true },
    userName: { type: String, default: '' },
    role: { type: String, enum: ROLES },
    ip: { type: String, default: '' },
    userAgent: { type: String, default: '' },
    createdAt: { type: String, required: true },
    lastActiveAt: { type: String, default: '' },
    revoked: { type: Boolean, default: false, index: true },
  },
  baseOptions,
);
sessionSchema.index({ userId: 1, revoked: 1 });
export const SessionModel = makeModel<Session>('Session', sessionSchema, 'sessions');

// ---------------------------------------------------------------------------
// Notification
// ---------------------------------------------------------------------------
const notificationSchema = new Schema(
  {
    id: idField,
    title: { type: String, required: true },
    message: { type: String, default: '' },
    type: { type: String, enum: NOTIFICATION_TYPES },
    entityId: { type: String, default: null },
    link: { type: String, default: null },
    read: { type: Boolean, default: false, index: true },
    createdAt: { type: String, required: true },
  },
  baseOptions,
);
notificationSchema.index({ createdAt: -1, read: 1 });
// Recipient lookups (student notification list matches any of these) + the
// watcher/reconciliation dedup by (applicationId, status). Notifications grow
// fastest of all collections, so these matter most for scale.
notificationSchema.index({ recipientId: 1 });
notificationSchema.index({ userId: 1 });
notificationSchema.index({ studentId: 1 });
notificationSchema.index({ enrollmentNumber: 1 });
notificationSchema.index({ applicationId: 1, status: 1 });
export const NotificationModel = makeModel<Notification>('Notification', notificationSchema, 'notifications');

// ---------------------------------------------------------------------------
// Settings (singleton document)
// ---------------------------------------------------------------------------
const settingsSchema = new Schema(
  {
    _key: { type: String, default: 'singleton', unique: true },
    general: { type: Schema.Types.Mixed },
    auth: { type: Schema.Types.Mixed },
    email: { type: Schema.Types.Mixed },
    security: { type: Schema.Types.Mixed },
    updatedAt: { type: String },
  },
  {
    toJSON: {
      versionKey: false,
      transform(_doc: unknown, ret: Record<string, unknown>) {
        delete ret._id;
        delete ret._key;
        return ret;
      },
    },
    toObject: {
      versionKey: false,
      transform(_doc: unknown, ret: Record<string, unknown>) {
        delete ret._id;
        delete ret._key;
        return ret;
      },
    },
  },
);
export const SettingsModel = makeModel<Settings & { _key: string }>(
  'Settings',
  settingsSchema,
  'settings',
);

// ---------------------------------------------------------------------------
// Student (SHARED — owned by Student Portal). Read-only here except for the
// Admin-only institute/department correction in services/studentService.ts.
// Fields from the live database snapshot.
// ---------------------------------------------------------------------------
const studentSchema = new Schema(
  {
    id: { type: String, index: true },
    studentId: { type: String, index: true },
    studentName: { type: String },
    enrollmentNumber: { type: String, index: true },
    // Declared (not just tolerated by strict:false) because the Admin origin
    // correction writes this pair — see services/studentService.ts.
    institute: { type: String, default: '' },
    department: { type: String },
    semester: { type: Number },
    email: { type: String, index: true },
    contactNumber: { type: String, default: '' },
    cgpa: { type: Number, default: 0 },
    skills: { type: [String], default: [] },
    address: { type: String, default: '' },
    createdAt: { type: String },
    updatedAt: { type: String },
  },
  { ...baseOptions, strict: false },
);
export const StudentModel = makeModel<Student>('Student', studentSchema, 'students');

// ---------------------------------------------------------------------------
// Training (SHARED — read-only, owned by Internship Cell Portal)
// ---------------------------------------------------------------------------
const trainingSchema = new Schema(
  {
    id: { type: String, index: true },
    trainingId: { type: String, index: true },
    applicationId: { type: String, index: true },
    studentId: { type: String, index: true },
    internshipId: { type: String },
    mentorName: { type: String, default: '' },
    mentorContact: { type: String, default: '' },
    startDate: { type: String },
    endDate: { type: String },
    duration: { type: Number, default: 0 },
    reportingTime: { type: String, default: '' },
    reportingLocation: { type: String, default: '' },
    objectives: { type: String, default: '' },
    status: { type: String, default: 'PENDING' },
    trainingStatus: { type: String, default: 'PENDING' },
    completedAt: { type: String, default: null },
    createdAt: { type: String },
    updatedAt: { type: String },
  },
  { ...baseOptions, strict: false },
);
trainingSchema.index({ status: 1 });
export const TrainingModel = makeModel<Training>('Training', trainingSchema, 'trainings');

// ---------------------------------------------------------------------------
// Internship (SHARED — read-only sibling schema)
// ---------------------------------------------------------------------------
export interface InternshipDoc {
  id: string;
  internshipId: string;
  internshipTitle: string;
  companyDepartment: string;
  duration: string;
  mentorName: string;
  createdAt: string;
  updatedAt: string;
}
const internshipSchema = new Schema(
  {
    id: { type: String, index: true },
    internshipId: { type: String, index: true },
    internshipTitle: { type: String },
    companyDepartment: { type: String },
    duration: { type: String, default: '' },
    mentorName: { type: String, default: '' },
    createdAt: { type: String },
    updatedAt: { type: String },
  },
  { ...baseOptions, strict: false },
);
export const InternshipModel = makeModel<InternshipDoc>('Internship', internshipSchema, 'internships');
