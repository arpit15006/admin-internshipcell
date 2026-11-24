import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

function required(key: string, fallback?: string): string {
  const v = process.env[key] ?? fallback;
  if (v === undefined) throw new Error(`Missing required environment variable: ${key}`);
  return v;
}

export const env = {
  port: parseInt(process.env.PORT ?? '4100', 10),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProd: process.env.NODE_ENV === 'production',
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:3100',
  /**
   * Sign-in URL per role. The Admin portal only accepts role 'admin', so a
   * welcome/reset email must point each user at the portal that will actually
   * let them in — officers at the TEC portal, coordinators at the Coordinator
   * portal. Defaults are the local dev ports.
   */
  portalUrls: {
    admin: (process.env.FRONTEND_ORIGIN ?? 'http://localhost:3100').split(',')[0].trim(),
    internship_cell: (process.env.TEC_PORTAL_URL ?? 'http://localhost:3000').split(',')[0].trim(),
    coordinator: (process.env.COORDINATOR_PORTAL_URL ?? 'http://localhost:5174').split(',')[0].trim(),
    student: (process.env.STUDENT_PORTAL_URL ?? 'http://localhost:5173').split(',')[0].trim(),
  } as Record<string, string>,

  /**
   * Where the sibling portals keep generated files, for permanent user delete.
   * Defaults follow the deploy layout (the four repos side by side, backends
   * started from their own folder), which holds on the server and locally.
   */
  siblingStorage: {
    tec: path.resolve(process.env.TEC_STORAGE_DIR ?? path.resolve(process.cwd(), '../../internship_officer/backend/storage')),
    coordinator: path.resolve(
      process.env.COORDINATOR_STORAGE_DIR ?? path.resolve(process.cwd(), '../../Parul-respective-cell-portal/server/storage'),
    ),
  },

  jwt: {
    // REQUIRED — the server must never run with default authentication secrets
    // (parity with the Student, Coordinator & TEC portals). Fails fast if missing.
    accessSecret: required('JWT_ACCESS_SECRET'),
    refreshSecret: required('JWT_REFRESH_SECRET'),
    accessTtl: process.env.ACCESS_TOKEN_TTL ?? '15m',
    refreshTtl: process.env.REFRESH_TOKEN_TTL ?? '7d',
  },
  bcryptRounds: parseInt(process.env.BCRYPT_ROUNDS ?? '12', 10),

  seed: {
    email: process.env.SEED_ADMIN_EMAIL ?? 'admin@icmp.local',
    password: process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMe@123',
    name: process.env.SEED_ADMIN_NAME ?? 'System Administrator',
  },

  db: 'mongo' as const,
  mongoUri: process.env.MONGODB_URI ?? '',
  mongoDbName: process.env.MONGODB_DB_NAME ?? 'parul_internship_system',

  email: {
    // Outside production every mail goes here instead (see email/provider.ts).
    devRedirect: (process.env.EMAIL_DEV_REDIRECT ?? '').trim(),
    host: process.env.SMTP_HOST ?? '',
    port: process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT, 10) : 0,
    // SMTP_SECURE overrides the port-based heuristic (true => 465/implicit TLS).
    secure: process.env.SMTP_SECURE
      ? process.env.SMTP_SECURE === 'true'
      : parseInt(process.env.SMTP_PORT ?? '0', 10) === 465,
    user: process.env.SMTP_USER ?? '',
    pass: process.env.SMTP_PASS ?? '',
    from:
      process.env.MAIL_FROM ??
      process.env.EMAIL_FROM ??
      'Admin Portal <no-reply@icmp.local>',
    // Human-readable provider label recorded on every email log entry.
    // SMTP connection-pool throughput (tune via .env; raise for university SMTP).
    poolMaxConnections: parseInt(process.env.EMAIL_MAX_CONNECTIONS ?? '15', 10),
    poolMaxMessages: parseInt(process.env.EMAIL_MAX_MESSAGES ?? '300', 10),
    poolRateDelta: parseInt(process.env.EMAIL_RATE_DELTA ?? '1000', 10),
    poolRateLimit: parseInt(process.env.EMAIL_RATE_LIMIT ?? '25', 10),
    provider: process.env.SMTP_HOST ? 'gmail-smtp' : 'ethereal',
  },
};

// COOKIE_SAMESITE=none is required when the frontend and backend live on
// different sites (e.g. Vercel frontend → Render backend); 'none' forces
// Secure per the spec. Defaults to 'strict' for same-origin deployments.
const rawSameSite = (process.env.COOKIE_SAMESITE ?? 'strict').toLowerCase();
const cookieSameSite = (['strict', 'lax', 'none'].includes(rawSameSite) ? rawSameSite : 'strict') as
  | 'strict'
  | 'lax'
  | 'none';
export const cookieOptions = {
  httpOnly: true as const,
  secure: cookieSameSite === 'none' ? true : env.isProd,
  sameSite: cookieSameSite,
  path: '/',
};

export const ACCESS_COOKIE = 'admin_access';
export const REFRESH_COOKIE = 'admin_refresh';
