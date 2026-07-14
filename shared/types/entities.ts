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
  status: UserStatus;
  passwordHash: string;
  lastLoginAt: string | null;
  isDeleted: boolean;
  deletedAt: string | null;
}
export type SafeUser = Omit<User, 'passwordHash'>;

// ---------------------------------------------------------------------------
// Department
// ---------------------------------------------------------------------------
export interface Department_ extends BaseEntity {
  name: string;
  code: string;
  coordinatorId: string | null;
  coordinatorName: string | null;
  status: EntityStatus;
  description: string;
  isDeleted: boolean;
  deletedAt: string | null;
  // denormalized counters
  userCount: number;
}

// ---------------------------------------------------------------------------
// Cell
// ---------------------------------------------------------------------------
export interface Cell extends BaseEntity {
  name: string;
  officerId: string | null;
  officerName: string | null;
  departments: Department[];
  status: EntityStatus;
  description: string;
  isDeleted: boolean;
  deletedAt: string | null;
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
// Application (system-wide, read-only in admin — for analytics)
// ---------------------------------------------------------------------------
export interface Application extends BaseEntity {
  advertisementId: string;
  advertisementTitle: string;
  studentName: string;
  enrollmentNumber: string;
  department: Department;
  cgpa: number;
  status: ApplicationStatus;
  appliedDate: string;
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
export interface Settings {
  general: {
    portalName: string;
    supportEmail: string;
    organizationName: string;
  };
  auth: {
    accessTokenMinutes: number;
    refreshTokenDays: number;
    passwordMinLength: number;
    passwordRequireUppercase: boolean;
    passwordRequireNumber: boolean;
  };
  email: {
    smtpHost: string;
    smtpPort: number;
    smtpUsername: string;
    smtpPassword: string;
    fromAddress: string;
  };
  security: {
    rateLimitThreshold: number;
    accountLockThreshold: number;
    sessionTimeoutMinutes: number;
  };
  updatedAt: string;
}
