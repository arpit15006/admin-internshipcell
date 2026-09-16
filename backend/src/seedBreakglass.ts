/**
 * Break-glass administrator — a sealed, emergency-only admin account.
 *
 * This is NOT a master password. It opens exactly ONE account (role `admin`,
 * Admin portal only). It does not open any student, officer or coordinator
 * account, and it has no special power beyond a normal admin: it exists so that
 * if every day-to-day admin is somehow locked out, there is one guaranteed way
 * back in.
 *
 * Keep its password sealed (a password manager, or an envelope in a drawer).
 * Use it only in an emergency, then rotate it.
 *
 * Credentials come from the environment — there is NO built-in password:
 *   BREAKGLASS_ADMIN_EMAIL, BREAKGLASS_ADMIN_PASSWORD   (required)
 *   BREAKGLASS_ADMIN_NAME                               (optional)
 *
 * SAFE + idempotent. The account is upserted by email and the password hash is
 * written with $setOnInsert, so re-running NEVER changes an existing account's
 * password. To deliberately rotate it, re-run with BREAKGLASS_FORCE=true.
 *
 * The password is NEVER printed or logged.
 *
 * The account is hidden from Admin > User Management (isBreakGlass), because
 * its credentials are handed to the University directly rather than managed in
 * the portal. It is not hidden from anything that matters for oversight: it
 * still logs in normally, and everything it does is recorded in the audit log
 * and the Security Center under its own name. Because it is off the roster,
 * nobody can suspend or delete it from the UI — to retire it, change it here.
 *
 * On a deployment where it was seeded before that flag existed, re-running this
 * sets the flag WITHOUT touching the password (the flag is in $set, the hash in
 * $setOnInsert).
 *
 * Run: npm run seed:breakglass
 */
import { connectMongo, disconnectMongo } from './db/mongoose';
import { UserModel } from './db/models';
import { hashPassword } from './utils/auth';
import { makeId, nowIso } from './utils/ids';
import { logger } from './config/logger';

function required(key: string): string {
  const v = process.env[key];
  if (!v || !v.trim()) {
    throw new Error(
      `Missing required environment variable: ${key}. ` +
        'Set BREAKGLASS_ADMIN_EMAIL and BREAKGLASS_ADMIN_PASSWORD before seeding the break-glass admin.',
    );
  }
  return v.trim();
}

/**
 * A break-glass credential is sealed and rarely typed, so it should be strong:
 * at least 20 characters spanning four character classes, and not a well-known
 * default. This is deliberately stricter than the day-to-day admin bar.
 */
function assertStrong(key: string, password: string): void {
  if (password.length < 20) {
    throw new Error(`${key} must be at least 20 characters (got ${password.length}).`);
  }
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
  if (classes < 4) {
    throw new Error(`${key} must mix lower-case, upper-case, digits and symbols (found ${classes} of 4 classes).`);
  }
  const weak = ['password', 'changeme', 'admin', 'parul', 'internship'];
  if (weak.some((w) => password.toLowerCase().includes(w))) {
    throw new Error(`${key} contains a predictable word — choose something less guessable.`);
  }
}

async function main() {
  await connectMongo();

  const email = required('BREAKGLASS_ADMIN_EMAIL').toLowerCase();
  const password = required('BREAKGLASS_ADMIN_PASSWORD');
  assertStrong('BREAKGLASS_ADMIN_PASSWORD', password);

  const force = process.env.BREAKGLASS_FORCE === 'true';
  const ts = nowIso();
  const passwordHash = await hashPassword(password);

  const set: Record<string, unknown> = {
    name: process.env.BREAKGLASS_ADMIN_NAME?.trim() || 'Break-glass Administrator',
    role: 'admin',
    status: 'active',
    // Keeps it out of the User Management roster — see userSchema.
    isBreakGlass: true,
    isDeleted: false,
    deletedAt: null,
    updatedAt: ts,
  };
  const setOnInsert: Record<string, unknown> = {
    id: makeId('usr'),
    email,
    createdAt: ts,
    lastLoginAt: null,
  };
  // Password lives in $setOnInsert so a re-seed cannot silently reset it.
  if (force) set.passwordHash = passwordHash;
  else setOnInsert.passwordHash = passwordHash;

  const res = await UserModel.updateOne(
    { email },
    { $set: set, $setOnInsert: setOnInsert },
    { upsert: true },
  );

  // Never log the password — only the outcome.
  if (res.upsertedCount) logger.info(`Break-glass admin created: ${email}`);
  else if (force) logger.info(`Break-glass admin already existed: ${email} (password rotated as requested)`);
  else logger.info(`Break-glass admin already existed: ${email} (password left unchanged)`);

  await disconnectMongo();
  process.exit(0);
}

main().catch((err) => {
  logger.error('Break-glass seed failed', { err: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
