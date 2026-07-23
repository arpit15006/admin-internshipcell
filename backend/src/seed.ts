/**
 * Seed — deterministic, realistic, system-wide dataset for the Admin Portal so
 * the dashboard, analytics, audit, email, and security modules feel real.
 *   - super admin (bcrypt; creds from .env) + a few admins
 *   - internship officers, coordinators, ~500 students
 *   - 10 departments, internship cells
 *   - advertisements + applications (for analytics)
 *   - audit logs, email logs, security events, sessions, settings
 *
 * Deterministic (seeded PRNG) + idempotent. Run with `npm run seed`.
 */
import type {
  Advertisement,
  Application,
  AuditLog,
  Cell,
  Department_,
  EmailLog,
  SecurityEvent,
  Session,
  Settings,
  User,
} from '@admin/shared';
import { DEPARTMENTS } from '@admin/shared';
import { env } from './config/env';
import { overwriteCollection, writeDocument } from './repositories/jsonStore';
import { hashPassword } from './utils/auth';
import { logger } from './config/logger';
import { DEFAULT_SETTINGS } from './repositories/json/systemRepos';

// --- deterministic PRNG -------------------------------------------------------
function mulberry32(seed: number) {
  return function rng() {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(20260624);
const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)];
const int = (min: number, max: number) => Math.floor(rng() * (max - min + 1)) + min;
const float = (min: number, max: number, dp = 2) => parseFloat((rng() * (max - min) + min).toFixed(dp));

const FIRST = ['Rahul', 'Priya', 'Aarav', 'Ananya', 'Vivaan', 'Diya', 'Aditya', 'Ishita', 'Arjun', 'Kavya', 'Reyansh', 'Saanvi', 'Kabir', 'Anika', 'Vihaan', 'Myra', 'Ayaan', 'Aadhya', 'Rohan', 'Navya', 'Karan', 'Riya', 'Dhruv', 'Tara', 'Ved', 'Sara', 'Yash', 'Mira', 'Krish', 'Pooja'];
const LAST = ['Sharma', 'Verma', 'Patel', 'Gupta', 'Singh', 'Kumar', 'Reddy', 'Nair', 'Iyer', 'Das', 'Mehta', 'Joshi', 'Rao', 'Chopra', 'Malhotra', 'Bose', 'Banerjee', 'Mishra', 'Agarwal', 'Kapoor'];
const ROLES_TITLES = ['Frontend Intern', 'Backend Intern', 'Full Stack Intern', 'Data Science Intern', 'ML Engineer Intern', 'DevOps Intern', 'QA Intern', 'Mobile App Intern', 'UI/UX Design Intern', 'Cloud Engineer Intern', 'Cybersecurity Intern', 'Research Intern', 'Business Analyst Intern', 'Product Intern'];
const APP_STATUSES = ['Pending', 'Pending', 'Under Review', 'Under Review', 'Shortlisted', 'Shortlisted', 'Rejected', 'Round1Completed'] as const;
const AD_STATUSES = ['Published', 'Published', 'Published', 'Draft', 'Closed', 'Archived'] as const;

const BASE = new Date('2026-06-24T09:00:00.000Z').getTime();
const DAY = 24 * 60 * 60 * 1000;
const days = (d: number) => new Date(BASE + d * DAY).toISOString();
const name = () => `${pick(FIRST)} ${pick(LAST)}`;
const slug = (n: string, i: number) => `${n.toLowerCase().replace(/\s+/g, '.')}.${i}`;

async function generate() {
  const adminHash = await hashPassword(env.seed.password);
  const commonHash = await hashPassword('Password@123');

  const users: User[] = [];

  // Super admin
  users.push({
    id: 'usr_admin_001',
    name: env.seed.name,
    email: env.seed.email.toLowerCase(),
    role: 'admin',
    department: null,
    status: 'active',
    passwordHash: adminHash,
    lastLoginAt: days(-1),
    isDeleted: false,
    deletedAt: null,
    createdAt: days(-200),
    updatedAt: days(-1),
  });
  // A couple more admins
  for (let i = 0; i < 2; i++) {
    const n = name();
    users.push(mkUser(`usr_admin_${i + 2}`, n, slug(n, 900 + i) + '@icmp.local', 'admin', null, commonHash));
  }
  // Internship officers (one per few depts)
  for (let i = 0; i < 5; i++) {
    const n = name();
    users.push(mkUser(`usr_off_${i + 1}`, n, slug(n, 800 + i) + '@icmp.local', 'internship_cell', pick(DEPARTMENTS), commonHash));
  }
  // Coordinators (one per department)
  const coordinators: User[] = [];
  DEPARTMENTS.forEach((dept, i) => {
    const n = name();
    const u = mkUser(`usr_coord_${i + 1}`, n, slug(n, 700 + i) + '@icmp.local', 'coordinator', dept, commonHash);
    coordinators.push(u);
    users.push(u);
  });
  // Students (~500)
  for (let i = 0; i < 500; i++) {
    const n = name();
    const dept = pick(DEPARTMENTS);
    users.push({
      id: `usr_stu_${String(i + 1).padStart(4, '0')}`,
      name: n,
      email: slug(n, i) + '@university.edu',
      role: 'student',
      department: dept,
      status: rng() < 0.04 ? 'suspended' : 'active',
      passwordHash: commonHash,
      lastLoginAt: rng() < 0.7 ? days(-int(0, 60)) : null,
      isDeleted: rng() < 0.02,
      deletedAt: null,
      createdAt: days(-int(10, 180)),
      updatedAt: days(-int(0, 10)),
    });
  }
  users.forEach((u) => {
    if (u.isDeleted) u.deletedAt = days(-int(1, 10));
  });

  function mkUser(id: string, n: string, email: string, role: User['role'], dept: User['department'], hash: string): User {
    return {
      id, name: n, email, role, department: dept, status: 'active', passwordHash: hash,
      lastLoginAt: days(-int(0, 20)), isDeleted: false, deletedAt: null,
      createdAt: days(-int(30, 200)), updatedAt: days(-int(0, 10)),
    };
  }

  // Departments (10) — coordinator assigned from coordinators list
  const departments: Department_[] = DEPARTMENTS.map((d, i) => {
    const coord = coordinators[i];
    const userCount = users.filter((u) => !u.isDeleted && u.department === d).length;
    return {
      id: `dep_${String(i + 1).padStart(3, '0')}`,
      name: d,
      code: d.split(/[\s&]+/).map((w) => w[0]).join('').toUpperCase().slice(0, 4),
      coordinatorId: coord.id,
      coordinatorName: coord.name,
      status: i === 9 ? 'archived' : 'active',
      description: `${d} department of the institute.`,
      isDeleted: false,
      deletedAt: null,
      userCount,
      createdAt: days(-int(100, 200)),
      updatedAt: days(-int(0, 30)),
    };
  });

  // Cells
  const officers = users.filter((u) => u.role === 'internship_cell');
  const cells: Cell[] = Array.from({ length: 4 }).map((_, i) => {
    const off = officers[i % officers.length];
    return {
      id: `cell_${String(i + 1).padStart(3, '0')}`,
      name: `${pick(['Central', 'North Campus', 'Engineering', 'Sciences'])} Internship Cell`,
      officerId: off.id,
      officerName: off.name,
      departments: DEPARTMENTS.slice(i * 2, i * 2 + 3),
      status: 'active',
      description: 'Manages internship advertisements and selections.',
      isDeleted: false,
      deletedAt: null,
      createdAt: days(-int(80, 160)),
      updatedAt: days(-int(0, 20)),
      loginId: off.email,
      loginPassword: 'ChangeMe@123',
    };
  });

  // Advertisements (~80)
  const officerName = officers[0]?.name ?? 'Internship Officer';
  const ads: Advertisement[] = Array.from({ length: 80 }).map((_, i) => ({
    id: `adv_${String(i + 1).padStart(3, '0')}`,
    title: pick(ROLES_TITLES),
    department: pick(DEPARTMENTS),
    vacancy: int(2, 20),
    status: pick(AD_STATUSES),
    createdByName: officerName,
    applicationsCount: 0,
    createdAt: days(-int(5, 150)),
    updatedAt: days(-int(0, 5)),
  }));

  // Applications (~500), spread over last 60 days for trend charts.
  // Legacy demo seed: minimal shape, cast below (seed:master is the real seed).
  const apps = Array.from({ length: 500 }).map((_, i) => {
    const ad = pick(ads);
    const appliedOffset = -int(0, 60);
    return {
      id: `app_${String(i + 1).padStart(4, '0')}`,
      advertisementId: ad.id,
      advertisementTitle: ad.title,
      studentName: name(),
      enrollmentNumber: `2023${ad.department.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 3)}${1000 + i}`,
      department: ad.department,
      cgpa: float(5.5, 9.8),
      status: pick(APP_STATUSES),
      appliedDate: days(appliedOffset),
      createdAt: days(appliedOffset),
      updatedAt: days(appliedOffset),
    };
  });
  const counts = new Map<string, number>();
  for (const a of apps) counts.set(a.advertisementId, (counts.get(a.advertisementId) ?? 0) + 1);
  for (const ad of ads) ad.applicationsCount = counts.get(ad.id) ?? 0;

  // Email logs (~120)
  const EMAIL_TPL = ['shortlist', 'interview_call', 'rejection', 'round_completion', 'account_created', 'password_reset'] as const;
  const emails: EmailLog[] = Array.from({ length: 120 }).map((_, i) => {
    const n = name();
    const failed = rng() < 0.08;
    const sentOffset = -int(0, 45);
    const tpl = pick(EMAIL_TPL);
    return {
      id: `eml_${String(i + 1).padStart(4, '0')}`,
      recipient: slug(n, i) + '@university.edu',
      recipientName: n,
      template: tpl,
      subject: `${tpl.replace(/_/g, ' ')} notification`,
      html: `<p>Dear ${n}, this is a ${tpl.replace(/_/g, ' ')} email.</p>`,
      sentBy: officers[0]?.id ?? 'usr_off_1',
      sentByName: officerName,
      sentAt: days(sentOffset),
      deliveryStatus: failed ? 'failed' : 'sent',
      previewUrl: failed ? null : `https://ethereal.email/message/seed-${i}`,
      error: failed ? 'Mailbox unavailable' : null,
    };
  });

  // Security events (~60)
  const SEC_TYPES = ['LOGIN_FAILED', 'LOGIN_FAILED', 'LOGIN_FAILED', 'RATE_LIMIT_HIT', 'PASSWORD_RESET', 'ROLE_CHANGED', 'USER_SUSPENDED', 'SUSPICIOUS_ACTIVITY', 'ACCOUNT_LOCKED'] as const;
  const SEV: Record<string, 'low' | 'medium' | 'high' | 'critical'> = {
    LOGIN_FAILED: 'low', RATE_LIMIT_HIT: 'low', PASSWORD_RESET: 'medium', ROLE_CHANGED: 'high',
    USER_SUSPENDED: 'medium', SUSPICIOUS_ACTIVITY: 'high', ACCOUNT_LOCKED: 'medium', MASS_DELETION_ATTEMPT: 'critical',
  };
  const security: SecurityEvent[] = Array.from({ length: 60 }).map((_, i) => {
    const type = pick(SEC_TYPES);
    const u = pick(users);
    return {
      id: `sec_${String(i + 1).padStart(4, '0')}`,
      type,
      userId: rng() < 0.7 ? u.id : null,
      userName: rng() < 0.7 ? u.name : null,
      ip: `10.${int(0, 255)}.${int(0, 255)}.${int(1, 254)}`,
      severity: SEV[type] ?? 'low',
      message: `${type.replace(/_/g, ' ')} event recorded.`,
      timestamp: days(-int(0, 30)),
    };
  });

  // Active sessions (~15)
  const activeUsers = users.filter((u) => !u.isDeleted && u.status === 'active');
  const sessions: Session[] = Array.from({ length: 15 }).map((_, i) => {
    const u = pick(activeUsers);
    return {
      id: `sess_${String(i + 1).padStart(4, '0')}`,
      userId: u.id,
      userName: u.name,
      role: u.role,
      ip: `10.${int(0, 255)}.${int(0, 255)}.${int(1, 254)}`,
      userAgent: pick(['Chrome/126 macOS', 'Firefox/127 Windows', 'Safari/17 iOS', 'Edge/126 Windows']),
      createdAt: days(-int(0, 3)),
      lastActiveAt: days(-int(0, 1)),
      revoked: false,
    };
  });

  // Audit logs (~80) — recent governance actions
  const ACTIONS = ['USER_CREATED', 'USER_EDITED', 'USER_SUSPENDED', 'DEPARTMENT_CREATED', 'CELL_CREATED', 'SETTINGS_UPDATED', 'EMAIL_RESENT', 'USER_ROLE_CHANGED'] as const;
  const admin = users[0];
  const audit: AuditLog[] = Array.from({ length: 80 }).map((_, i) => ({
    id: `aud_${String(i + 1).padStart(4, '0')}`,
    action: pick(ACTIONS),
    userId: admin.id,
    userName: admin.name,
    role: 'admin',
    entity: pick(['user', 'department', 'cell', 'settings', 'email']),
    entityId: `ent_${int(1, 500)}`,
    previousValue: null,
    newValue: { sample: true },
    ip: `10.0.0.${int(1, 254)}`,
    timestamp: days(-int(0, 40)),
  }));

  const settings: Settings = {
    ...DEFAULT_SETTINGS,
    updatedAt: days(-30),
  };

  return { users, departments, cells, ads, apps, emails, security, sessions, audit, settings };
}

async function main() {
  logger.info('Seeding Admin Portal mock database…');
  const data = await generate();

  await overwriteCollection('users', data.users);
  await overwriteCollection('departments', data.departments);
  await overwriteCollection('cells', data.cells);
  await overwriteCollection('advertisements', data.ads);
  await overwriteCollection('applications', data.apps);
  await overwriteCollection('emailLogs', data.emails);
  await overwriteCollection('securityEvents', data.security);
  await overwriteCollection('sessions', data.sessions);
  await overwriteCollection('auditLogs', data.audit);
  await overwriteCollection('notifications', [
    {
      id: 'notif_welcome',
      title: 'Welcome to the Admin Portal',
      message: 'System command center ready. Review users, security, and analytics.',
      type: 'system',
      entityId: null,
      link: '/dashboard',
      read: false,
      createdAt: new Date(BASE).toISOString(),
    },
  ]);
  await writeDocument('settings', data.settings);

  logger.info(
    `Seed complete: ${data.users.length} users, ${data.departments.length} departments, ${data.cells.length} cells, ${data.ads.length} ads, ${data.apps.length} applications`,
  );
  logger.info(`Login -> ${env.seed.email} / ${env.seed.password}`);
  process.exit(0);
}

main().catch((err) => {
  logger.error('Seed failed', { err });
  process.exit(1);
});
