/**
 * Master-data seed for the college restructure (see CHANGE_REQUESTS.md):
 *   1. Seeds the 39 institutes + 211 academic departments (institutes collection)
 *      from src/data/institutes.json  (student signup + ad audience targeting).
 *   2. Replaces the departments collection with the 78 administrative
 *      departments from src/data/adminDepartments.json (placement/coordinators).
 *   3. Wipes demo/test data: cells, students, applications, trainings,
 *      notifications, email logs, and student/coordinator users.
 *      KEEPS admin + internship_cell users so portal logins still work.
 *
 * Idempotent — safe to re-run. Run with: npm run seed:master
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

  // --- 2. Administrative departments (replace collection content) ------------
  const keepNames = new Set(adm.departments);
  // delete departments that are not in the master list (old demo depts)
  await DepartmentModel.deleteMany({ name: { $nin: [...keepNames] } });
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

  // --- 3. Wipe demo/test data ------------------------------------------------
  const wipe = ['cells', 'students', 'applications', 'trainings', 'notifications', 'emailLogs', 'internships', 'advertisements'];
  for (const col of wipe) {
    try {
      const r = await db.collection(col).deleteMany({});
      logger.info(`Wiped ${col}: ${r.deletedCount} docs`);
    } catch {
      /* collection may not exist */
    }
  }
  // demo users: drop students + old cell coordinators; keep admin + internship_cell
  const ru = await db.collection('users').deleteMany({ role: { $in: ['student', 'coordinator'] } });
  logger.info(`Wiped student/coordinator users: ${ru.deletedCount}`);
  await db.collection('sessions').deleteMany({}).catch(() => {});

  logger.info('Master seed complete.');
  await mongoose.disconnect();
}

main().catch((err) => {
  logger.error('Master seed failed', { err: String(err) });
  process.exit(1);
});
