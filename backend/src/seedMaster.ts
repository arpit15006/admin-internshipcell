/**
 * Master-data seed for the college restructure (see CHANGE_REQUESTS.md):
 *   1. Seeds the 39 institutes + 211 academic departments (institutes collection)
 *      from src/data/institutes.json  (student signup + ad audience targeting).
 *   2. Upserts the 78 administrative departments from src/data/adminDepartments.json
 *      (placement/coordinators).
 *   3. Stores the university-wide email alias in the settings singleton.
 *
 * SAFE + idempotent: this seed only ADDS/UPDATES master data. It never deletes
 * students, applications, trainings, notifications or users, so it can be
 * re-run against a live production database to refresh master data (e.g. when
 * the college supplies the real email aliases).
 *
 * Departments present in the DB but absent from the sheet are left untouched —
 * the college adds extra departments through the Admin portal, and a master
 * refresh must not delete one (which would orphan its coordinator).
 *
 * Run with: npm run seed:master
 * The DESTRUCTIVE demo-data wipe is a separate script: npm run seed:wipe-demo
 */
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { connectMongo } from './db/mongoose';
import { DepartmentModel, InstituteModel } from './db/models';
import { makeId, nowIso } from './utils/ids';
import { logger } from './config/logger';

interface InstitutesFile {
  universityAlias: string;
  institutes: Array<{ code: string; emailAlias: string; departments: Array<{ name: string; emailAlias: string }> }>;
}
interface AdminDeptsFile {
  departments: string[];
}

async function main() {
  await connectMongo();
  const db = mongoose.connection.db;
  if (!db) throw new Error('No DB connection');

  const dataDir = path.resolve(__dirname, 'data');
  const inst = JSON.parse(fs.readFileSync(path.join(dataDir, 'institutes.json'), 'utf8')) as InstitutesFile;
  const adm = JSON.parse(fs.readFileSync(path.join(dataDir, 'adminDepartments.json'), 'utf8')) as AdminDeptsFile;
  const ts = nowIso();

  // --- 1. Institutes (upsert by code; replaces dept list each run) -----------
  for (const i of inst.institutes) {
    await InstituteModel.updateOne(
      { code: i.code },
      {
        $set: { emailAlias: i.emailAlias, departments: i.departments, updatedAt: ts },
        $setOnInsert: { id: makeId('inst'), code: i.code, createdAt: ts },
      },
      { upsert: true },
    );
  }
  // remove institutes no longer in the sheet
  await InstituteModel.deleteMany({ code: { $nin: inst.institutes.map((i) => i.code) } });
  logger.info(`Institutes seeded: ${inst.institutes.length} (academic depts: ${inst.institutes.reduce((n, i) => n + i.departments.length, 0)})`);

  // --- 2. Administrative departments (upsert only — never delete) ------------
  // Departments outside the sheet are intentionally preserved: the college adds
  // extra ones through the Admin portal, and deleting one here would orphan its
  // coordinator (users.department references a department by name).
  for (const name of adm.departments) {
    await DepartmentModel.updateOne(
      { name },
      {
        $set: { status: 'active', isDeleted: false, deletedAt: null, updatedAt: ts },
        $setOnInsert: {
          id: makeId('dept'),
          name,
          code: '',
          coordinatorId: null,
          coordinatorName: null,
          description: '',
          userCount: 0,
          createdAt: ts,
        },
      },
      { upsert: true },
    );
  }
  logger.info(`Administrative departments seeded: ${adm.departments.length}`);

  // --- 3. University-wide email alias -> settings singleton ------------------
  // This value previously sat unused in institutes.json. The TEC ad broadcast
  // reads it from here for the "Parul University" (everyone) audience toggle,
  // so swapping in the real alias is a data change, not a code change.
  if (inst.universityAlias) {
    await db.collection('settings').updateOne(
      { _key: 'singleton' },
      { $set: { universityEmailAlias: inst.universityAlias, updatedAt: ts } },
      { upsert: true },
    );
    logger.info(`University email alias set: ${inst.universityAlias}`);
  }

  logger.info('Master seed complete.');
  await mongoose.disconnect();
}

main().catch((err) => {
  logger.error('Master seed failed', { err: String(err) });
  process.exit(1);
});
