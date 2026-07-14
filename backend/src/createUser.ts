/**
 * Non-destructive: upserts the super-admin login user into the `users`
 * collection in MongoDB. Does NOT touch any other collection.
 * Usage: tsx src/createUser.ts   (reads SEED_ADMIN_* from .env)
 */
import { connectMongo, disconnectMongo } from './db/mongoose';
import { UserModel } from './db/models';
import { env } from './config/env';
import { hashPassword } from './utils/auth';
import { makeId, nowIso } from './utils/ids';
import { logger } from './config/logger';

async function main() {
  await connectMongo();
  const email = env.seed.email.toLowerCase();
  const passwordHash = await hashPassword(env.seed.password);
  const now = nowIso();

  const existing = await UserModel.findOne({ email }).lean();
  if (existing) {
    await UserModel.updateOne(
      { email },
      { $set: { passwordHash, name: env.seed.name, role: 'admin', status: 'active', updatedAt: now } },
    );
    logger.info(`Admin user updated: ${email}`);
  } else {
    await UserModel.create({
      id: makeId('usr'),
      email,
      name: env.seed.name,
      role: 'admin',
      department: null,
      status: 'active',
      passwordHash,
      createdAt: now,
      updatedAt: now,
    });
    logger.info(`Admin user created: ${email}`);
  }
  logger.info(`Login -> ${email} / ${env.seed.password}`);
  await disconnectMongo();
  process.exit(0);
}

main().catch((err) => {
  logger.error('createUser failed', { err });
  process.exit(1);
});
