/**
 * Production bootstrap seed — creates the FIRST admin account (and optionally
 * the first internship-cell officer) so the portals can be logged into on a
 * fresh database. Nothing else.
 *
 * Credentials come from the environment — there are NO built-in passwords:
 *   SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD   (required)
 *   SEED_ADMIN_NAME                         (optional, default 'System Administrator')
 *   SEED_OFFICER_EMAIL, SEED_OFFICER_PASSWORD, SEED_OFFICER_NAME (optional)
 *
 * SAFE + idempotent. Accounts are upserted by email and the password hash is
 * written with $setOnInsert, so re-running NEVER resets an existing account's
 * password and NEVER deletes anything. To deliberately reset the seeded admin's
 * password, re-run with SEED_ADMIN_FORCE_PASSWORD=true.
 *
 * Master data (39 institutes / 211 academic + 78 administrative departments) is
 * a separate script: npm run seed:master
 *
 * Run: npm run seed:mongo
 */
import { connectMongo, disconnectMongo } from './db/mongoose';
import { UserModel, SettingsModel } from './db/models';
import { DEFAULT_SETTINGS } from './repositories/json/systemRepos';
import { hashPassword } from './utils/auth';
import { makeId, nowIso } from './utils/ids';
import { logger } from './config/logger';

/** Read a required env var, failing loudly rather than falling back to a default. */
function required(key: string): string {
  const v = process.env[key];
  if (!v || !v.trim()) {
    throw new Error(
      `Missing required environment variable: ${key}. ` +
        'Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD before running the bootstrap seed.',
    );
  }
  return v.trim();
}

/** Reject passwords too weak to protect a super-admin account. */
function assertStrong(key: string, password: string) {
  if (password.length < 12) {
    throw new Error(`${key} must be at least 12 characters (got ${password.length}).`);
  }
  const weak = ['admin@123', 'changeme@123', 'password', 'admin123'];
  if (weak.includes(password.toLowerCase())) {
    throw new Error(`${key} is a well-known default password — choose a different one.`);
  }
}

/**
 * Upsert a privileged account by email. The password hash is only written on
 * INSERT, so an existing account keeps whatever password its owner has since
 * set. Returns whether a new account was created.
 */
async function upsertAccount(opts: {
  email: string;
  name: string;
  role: 'admin' | 'internship_cell';
  passwordHash: string;
  forcePassword: boolean;
}): Promise<boolean> {
  const ts = nowIso();
  const setOnInsert: Record<string, unknown> = {
    id: makeId('usr'),
    email: opts.email,
    createdAt: ts,
    lastLoginAt: null,
  };
  const set: Record<string, unknown> = {
    name: opts.name,
    role: opts.role,
    status: 'active',
    isDeleted: false,
    deletedAt: null,
    updatedAt: ts,
  };
  // Password lives in $setOnInsert so a re-seed cannot silently reset it.
  if (opts.forcePassword) set.passwordHash = opts.passwordHash;
  else setOnInsert.passwordHash = opts.passwordHash;

  const res = await UserModel.updateOne(
    { email: opts.email },
    { $set: set, $setOnInsert: setOnInsert },
    { upsert: true },
  );
  return Boolean(res.upsertedCount);
}

async function main() {
  await connectMongo();

  const forcePassword = process.env.SEED_ADMIN_FORCE_PASSWORD === 'true';

  // --- Super admin (required) ------------------------------------------------
  const adminEmail = required('SEED_ADMIN_EMAIL').toLowerCase();
  const adminPassword = required('SEED_ADMIN_PASSWORD');
  assertStrong('SEED_ADMIN_PASSWORD', adminPassword);
  const adminCreated = await upsertAccount({
    email: adminEmail,
    name: process.env.SEED_ADMIN_NAME?.trim() || 'System Administrator',
    role: 'admin',
    passwordHash: await hashPassword(adminPassword),
    forcePassword,
  });
  logger.info(
    adminCreated
      ? `Admin account created: ${adminEmail}`
      : forcePassword
        ? `Admin account already existed: ${adminEmail} (password reset as requested)`
        : `Admin account already existed: ${adminEmail} (password left unchanged)`,
  );

  // --- Internship-cell officer (optional) ------------------------------------
  const officerEmail = process.env.SEED_OFFICER_EMAIL?.trim().toLowerCase();
  const officerPassword = process.env.SEED_OFFICER_PASSWORD?.trim();
  if (officerEmail && officerPassword) {
    assertStrong('SEED_OFFICER_PASSWORD', officerPassword);
    const created = await upsertAccount({
      email: officerEmail,
      name: process.env.SEED_OFFICER_NAME?.trim() || 'Internship Officer',
      role: 'internship_cell',
      passwordHash: await hashPassword(officerPassword),
      forcePassword,
    });
    logger.info(
      created
        ? `Internship officer account created: ${officerEmail}`
        : `Internship officer already existed: ${officerEmail}`,
    );
  } else {
    logger.info('SEED_OFFICER_EMAIL/PASSWORD not set — skipping officer account.');
  }

  // --- Settings singleton (created only if absent) ----------------------------
  await SettingsModel.updateOne(
    { _key: 'singleton' },
    { $setOnInsert: { ...DEFAULT_SETTINGS, _key: 'singleton', updatedAt: nowIso() } },
    { upsert: true },
  );

  logger.info('Bootstrap seed complete. Next: npm run seed:master (institutes + departments).');
  await disconnectMongo();
  process.exit(0);
}

main().catch((err) => {
  logger.error('Bootstrap seed failed', { err: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
