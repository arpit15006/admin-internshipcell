import { Schema, model, models, type Model } from 'mongoose';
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
  type Session,
  type Settings,
  type User,
} from '@admin/shared';

/**
 * Mongoose models for the shared `parul_internship_system` database — the SAME
 * database used by the Internship Cell Portal. Documents keep their string `id`
 * field; the ObjectId `_id`/`__v` are hidden via toJSON/toObject transforms so
 * returned plain objects match the shared entity types exactly.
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

function makeModel<T>(name: string, schema: Schema, collection: string): Model<T> {
  return (models[name] as Model<T>) ?? model<T>(name, schema, collection);
}

const S = { type: String };
const idField = { type: String, required: true, unique: true, index: true };

// --- User -------------------------------------------------------------------
const userSchema = new Schema(
  {
    id: idField,
    name: { type: String, required: true },
    email: { type: String, required: true, index: true },
    // Not enum-restricted: real seed data uses roles like 'super_admin'/'coordinator'
    // that extend the app's ROLES set; store exactly as provided.
    role: { type: String, required: true },
    department: { type: String, default: null },
    status: { type: String, enum: USER_STATUSES, default: 'active' },
    passwordHash: { type: String, required: true },
    lastLoginAt: { type: String, default: null },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: String, default: null },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  baseOptions,
);
export const UserModel = makeModel<User>('User', userSchema, 'users');

// --- Department -------------------------------------------------------------
const departmentSchema = new Schema(
  {
    id: idField,
    name: { type: String, required: true },
    code: { type: String, default: '' },
    coordinatorId: { type: String, default: null },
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
export const DepartmentModel = makeModel<Department_>('Department', departmentSchema, 'departments');

// --- Cell -------------------------------------------------------------------
// SHARED collection: friend's apps also write cells with a different shape
// (cellId, cellName, department, coordinatorName, coordinatorEmail, loginId).
// strict:false preserves those fields; the repo maps them to the Cell entity.
const cellSchema = new Schema(
  {
    id: { type: String, index: true },
    name: { type: String },
    officerId: { type: String, default: null },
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

// --- Advertisement (read-only in admin, analytics) --------------------------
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
  { ...baseOptions, strict: false }, // tolerate extra fields written by the Cell Portal
);
export const AdvertisementModel = makeModel<Advertisement>(
  'Advertisement',
  advertisementSchema,
  'advertisements',
);

// --- Application (read-only in admin, analytics) ----------------------------
const applicationSchema = new Schema(
  {
    id: idField,
    advertisementId: { type: String, default: '' },
    advertisementTitle: { type: String, default: '' },
    studentName: { type: String, default: '' },
    enrollmentNumber: { type: String, default: '' },
    department: { type: String, enum: DEPARTMENTS },
    cgpa: { type: Number, default: 0 },
    status: { type: String, enum: APPLICATION_STATUSES },
    appliedDate: { type: String, default: '' },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { ...baseOptions, strict: false },
);
export const ApplicationModel = makeModel<Application>('Application', applicationSchema, 'applications');

// --- Audit log --------------------------------------------------------------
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
  },
  baseOptions,
);
export const AuditLogModel = makeModel<AuditLog>('AuditLog', auditSchema, 'auditLogs');

// --- Email log --------------------------------------------------------------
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
  },
  { ...baseOptions, strict: false }, // Cell Portal writes an applicationId field too
);
export const EmailLogModel = makeModel<EmailLog>('EmailLog', emailSchema, 'emailLogs');

// --- Security event ---------------------------------------------------------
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
export const SecurityEventModel = makeModel<SecurityEvent>('SecurityEvent', securitySchema, 'securityEvents');

// --- Session ----------------------------------------------------------------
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
export const SessionModel = makeModel<Session>('Session', sessionSchema, 'sessions');

// --- Notification -----------------------------------------------------------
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
export const NotificationModel = makeModel<Notification>('Notification', notificationSchema, 'notifications');

// --- Settings (single document) ---------------------------------------------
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
export const SettingsModel = makeModel<Settings & { _key: string }>('Settings', settingsSchema, 'settings');

// --- Student (SHARED — friend's schema is the standard) ---------------------
// Fields: studentId, studentName, enrollmentNumber, department, semester,
// email, contactNumber, cgpa, skills[], address.
export interface StudentDoc {
  id: string;
  studentId: string;
  studentName: string;
  enrollmentNumber: string;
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
const studentSchema = new Schema(
  {
    id: { type: String, index: true },
    studentId: { type: String, index: true },
    studentName: { type: String },
    enrollmentNumber: { type: String, index: true },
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
export const StudentModel = makeModel<StudentDoc>('Student', studentSchema, 'students');

// --- Internship (SHARED — friend's schema is the standard) ------------------
// Fields: internshipId, internshipTitle, companyDepartment, duration, mentorName.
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
