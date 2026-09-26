/**
 * Master-data seed for the college restructure (see CHANGE_REQUESTS.md):
 *   1. Fills in institutes + academic departments (institutes collection) from
 *      src/data/institutes.json  (student signup).
 *   2. Upserts the administrative departments from src/data/adminDepartments.json
 *      (placement/coordinators).
 *
 * SAFE + idempotent: this seed only ADDS master data. It never deletes
 * students, applications, trainings, notifications or users, so it can be
 * re-run against a live production database.
 *
 * Institutes are INSERT-ONLY. Admin > Institute Management is the authority on
 * them, so a re-run adds an institute the database is missing and appends
 * departments missing from one it has — it never renames or deletes anything
 * set in the UI. Institute codes and department names are plain text on every
 * student record; an overwrite would orphan them.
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
  institutes: Array<{ code: string; departments: Array<{ name: string }> }>;
}
interface AdminDeptsFile {
  departments: string[];
}

async function main() {
  await connectMongo();

  const dataDir = path.resolve(__dirname, 'data');
  const inst = JSON.parse(fs.readFileSync(path.join(dataDir, 'institutes.json'), 'utf8')) as InstitutesFile;
  const adm = JSON.parse(fs.readFileSync(path.join(dataDir, 'adminDepartments.json'), 'utf8')) as AdminDeptsFile;
  const ts = nowIso();

  // --- 1. Institutes (insert-only; the Admin portal owns this data) -----------
  //
  // The UI is authoritative. Institutes and their departments are managed from
  // Admin > Institute Management, so this seed only FILLS GAPS: it inserts
  // institutes the database does not have and appends departments missing from
  // one it does. It never renames and never deletes.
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

  logger.info('Master seed complete.');
  await mongoose.disconnect();
}

main().catch((err) => {
  logger.error('Master seed failed', { err: String(err) });
  process.exit(1);
});
