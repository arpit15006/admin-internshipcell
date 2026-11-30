import type {
  Advertisement,
  Application,
  AuditLog,
  AuditQuery,
  Cell,
  CellQuery,
  Department_,
  DepartmentQuery,
  EmailLog,
  EmailQuery,
  Notification,
  NotificationQuery,
  Paginated,
  SecurityEvent,
  SecurityQuery,
  Session,
  Settings,
  User,
  UserQuery,
} from '@admin/shared';

export interface UserRepository {
  list(query: UserQuery): Promise<Paginated<User>>;
  findById(id: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  create(doc: User): Promise<User>;
  update(id: string, patch: Partial<User>): Promise<User | null>;
  all(): Promise<User[]>;
}

export interface DepartmentRepository {
  list(query: DepartmentQuery): Promise<Paginated<Department_>>;
  findById(id: string): Promise<Department_ | null>;
  create(doc: Department_): Promise<Department_>;
  update(id: string, patch: Partial<Department_>): Promise<Department_ | null>;
  all(): Promise<Department_[]>;
}

export interface CellRepository {
  list(query: CellQuery): Promise<Paginated<Cell>>;
  findById(id: string): Promise<Cell | null>;
  create(doc: Cell): Promise<Cell>;
  update(id: string, patch: Partial<Cell>): Promise<Cell | null>;
  all(): Promise<Cell[]>;
}

export interface AdvertisementRepository {
  all(): Promise<Advertisement[]>;
}
export interface ApplicationRepository {
  all(): Promise<Application[]>;
}

/** Shared `students` collection (owned by sibling apps) — read-only here. */
export interface StudentRepository {
  all(): Promise<Record<string, unknown>[]>;
  count(): Promise<number>;
}

/** Shared `internships` collection (owned by sibling apps) — read-only here. */
export interface InternshipRepository {
  all(): Promise<Record<string, unknown>[]>;
  count(): Promise<number>;
}

export interface AuditLogRepository {
  append(entry: AuditLog): Promise<void>;
  list(query: AuditQuery): Promise<Paginated<AuditLog>>;
  all(): Promise<AuditLog[]>;
}

export interface EmailLogRepository {
  append(entry: EmailLog): Promise<void>;
  list(query: EmailQuery): Promise<Paginated<EmailLog>>;
  findById(id: string): Promise<EmailLog | null>;
  all(): Promise<EmailLog[]>;
  /** Rows per value of `field` (in order of first appearance), optionally filtered. */
  countBy(field: keyof EmailLog, match?: Record<string, unknown>): Promise<{ key: string; count: number }[]>;
}

export interface SecurityEventRepository {
  append(entry: SecurityEvent): Promise<void>;
  list(query: SecurityQuery): Promise<Paginated<SecurityEvent>>;
  all(): Promise<SecurityEvent[]>;
  /** Rows per value of `field` (in order of first appearance), optionally filtered. */
  countBy(field: keyof SecurityEvent, match?: Record<string, unknown>): Promise<{ key: string; count: number }[]>;
}

export interface SessionRepository {
  add(entry: Session): Promise<void>;
  all(): Promise<Session[]>;
  active(): Promise<Session[]>;
  revoke(id: string): Promise<Session | null>;
  findById(id: string): Promise<Session | null>;
  revokeForUser(userId: string): Promise<number>;
}

export interface NotificationRepository {
  add(entry: Notification): Promise<void>;
  list(query: NotificationQuery): Promise<Paginated<Notification>>;
  unreadCount(): Promise<number>;
  markRead(id: string): Promise<Notification | null>;
  markAllRead(): Promise<number>;
}

export interface SettingsRepository {
  get(): Promise<Settings>;
  update(patch: Partial<Settings>): Promise<Settings>;
}
