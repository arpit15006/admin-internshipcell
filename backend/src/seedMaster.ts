/**
 * Master-data seed for the college restructure (see CHANGE_REQUESTS.md):
 *   1. Fills in institutes + academic departments (institutes collection) from
 *      src/data/institutes.json  (student signup + ad audience targeting).
 *   2. Upserts the administrative departments from src/data/adminDepartments.json
 *      (placement/coordinators).
 *   3. Stores the university-wide email alias in the settings singleton.
 *
 * SAFE + idempotent: this seed only ADDS master data. It never deletes
 * students, applications, trainings, notifications or users, so it can be
 * re-run against a live production database.
 *
 * Institutes are INSERT-ONLY. Admin > Institute Management is the authority on
 * them, so a re-run adds an institute the database is missing and appends
 * departments missing from one it has — it never renames, deletes, or
 * overwrites an alias someone set in the UI. Institute codes and department
 * names are plain text on every student record; an overwrite would orphan them.
 *
 * To load the college's real email aliases in bulk, use the alias-only seed
 * instead: npm run seed:aliases  (dry run by default, see src/seedAliases.ts).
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

  // --- 1. Institutes (insert-only; the Admin portal owns this data) -----------
  //
  // The UI is authoritative. Institutes, their departments and their email
  // aliases are managed from Admin > Institute Management, so this seed only
  // FILLS GAPS: it inserts institutes the database does not have and appends
  // departments missing from one it does. It never renames, never deletes, and
  // never overwrites an alias someone has already set.
  //
  // That matters because institute codes and department names are stored as
  // plain text on every student record — an overwrite here would orphan them.
  let added = 0;
  let deptsAdded = 0;
  for (const i of inst.institutes) {
    const current = await InstituteModel.findOne({ code: i.code }).lean();

    if (!current) {
      await InstituteModel.create({
        id: makeId('inst'),
        code: i.code,
        emailAlias: i.emailAlias ?? '',
        departments: i.departments ?? [],
        createdAt: ts,
        updatedAt: ts,
      });
      added += 1;
      continue;
    }

    // Append only the departments this institute does not already have.
    const have = new Set(
      (current.departments ?? []).map((d) => String(d?.name ?? '').trim().toLowerCase()),
    );
    const missing = (i.departments ?? []).filter((d) => !have.has(d.name.trim().toLowerCase()));
    if (missing.length) {
      await InstituteModel.updateOne(
        { code: i.code },
        { $push: { departments: { $each: missing } }, $set: { updatedAt: ts } },
      );
      deptsAdded += missing.length;
    }
  }
  logger.info(`Institutes: ${added} added, ${deptsAdded} departments appended (existing rows untouched)`);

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
