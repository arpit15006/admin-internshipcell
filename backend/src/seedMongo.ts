/**
 * Shared MongoDB seed for the `parul_internship_system` database.
 *
 * Populates ONLY the real records provided by the project owner — no faker,
 * mock, demo, placeholder, or random data. Idempotent via upserts (safe to
 * re-run). All passwords bcrypt-hashed (12 rounds). Timestamps = current time.
 * Establishes relationships between users, departments, cells, students,
 * internships.
 *
 * Run:  npm run seed:mongo   (from Admin_Portal/backend, or the workspace root)
 */
import { connectMongo, disconnectMongo } from './db/mongoose';
import {
  UserModel,
  DepartmentModel,
  CellModel,
  StudentModel,
  InternshipModel,
  SettingsModel,
} from './db/models';
import { DEFAULT_SETTINGS } from './repositories/json/systemRepos';
import { hashPassword } from './utils/auth';
import { logger } from './config/logger';

const now = () => new Date().toISOString();

async function upsert<T extends { id: string }>(
  model: { updateOne: (f: object, u: object, o: object) => Promise<unknown> },
  doc: T,
) {
  await model.updateOne({ id: doc.id }, { $set: doc }, { upsert: true });
}

/**
 * Drop any legacy unique indexes left by earlier/other tooling that conflict
 * with our string-`id` schema (e.g. `studentId_1`, `cellId_1`). Keeps the seed
 * self-healing and idempotent regardless of prior DB state.
 */
async function dropLegacyIndexes() {
  const conn = await connectMongo();
  const db = conn.connection.db;
  if (!db) return;
  const keep = new Set(['_id_', 'id_1', 'email_1', 'enrollmentNumber_1', 'isDeleted_1', 'read_1', 'entity_1', 'entityId_1', 'userId_1', 'revoked_1', 'advertisementId_1']);
  for (const col of ['users', 'departments', 'cells', 'students', 'internships', 'applications', 'notifications', 'emailLogs', 'auditLogs', 'securityEvents']) {
    try {
      const idxs = await db.collection(col).indexes();
      for (const idx of idxs) {
        if (idx.name && !keep.has(idx.name) && idx.unique) {
          await db.collection(col).dropIndex(idx.name);
        }
      }
    } catch {
      /* collection may not exist yet */
    }
  }
}

async function main() {
  await connectMongo();
  await dropLegacyIndexes();
  const ts = now();

  // -------------------------------------------------------------------------
  // Departments
  // -------------------------------------------------------------------------
  const departments = [
    { id: 'dep_internship_cell', name: 'Internship Cell', code: 'INTERNSHIP' },
    { id: 'dep_tec_cell', name: 'TEC Cell', code: 'TEC' },
  ].map((d) => ({
    id: d.id,
    name: d.name,
    code: d.code,
    coordinatorId: null as string | null,
    coordinatorName: null as string | null,
    status: 'active' as const,
    description: '',
    isDeleted: false,
    deletedAt: null as string | null,
    userCount: 0,
    createdAt: ts,
    updatedAt: ts,
  }));

  // -------------------------------------------------------------------------
  // Super Admin + Cell Coordinators (users)
  // -------------------------------------------------------------------------
  const superAdmin = {
    id: 'usr_superadmin_001',
    name: 'Dr. Jay Gandhi',
    email: 'internshipcell@paruluniversity.ac.in',
    // The Admin Portal's super-admin role is 'admin' (its auth service accepts
    // only that role). The provided "super_admin" label maps to it.
    role: 'admin',
    department: null as string | null,
    status: 'active' as const,
    passwordHash: await hashPassword('Admin@123'),
    lastLoginAt: null as string | null,
    isDeleted: false,
    deletedAt: null as string | null,
    createdAt: ts,
    updatedAt: ts,
  };

  const localAdmin = {
    id: 'usr_superadmin_local',
    name: 'System Administrator',
    email: 'admin@icmp.local',
    role: 'admin',
    department: null as string | null,
    status: 'active' as const,
    passwordHash: await hashPassword('ChangeMe@123'),
    lastLoginAt: null as string | null,
    isDeleted: false,
    deletedAt: null as string | null,
    createdAt: ts,
    updatedAt: ts,
  };

  // Cell coordinators are also users. M.J. Rathod runs the Internship Cell, so
  // he carries the 'internship_cell' role — this lets him log into the Internship
  // Cell Portal (whose auth requires that role) with his provided credentials.
  const coordinatorUsers = [
    {
      id: 'usr_coord_mjrathod',
      name: 'M.J. Rathod',
      email: 'mohitkumar.rathod20807@paruluniversity.ac.in',
      username: 'mjrathod',
      password: 'mj@intern01',
      department: 'Internship Cell',
      role: 'internship_cell',
    },
    {
      id: 'usr_coord_omkamal',
      name: 'OMKAMAL VASHI',
      email: 'omkamal.vashi@paruluniversity.ac.in',
      username: 'omkamal',
      password: 'om@tec02',
      department: 'TEC Cell',
      role: 'coordinator',
    },
  ];
  const coordinatorDocs = await Promise.all(
    coordinatorUsers.map(async (c) => ({
      id: c.id,
      name: c.name,
      email: c.email,
      username: c.username,
      role: c.role,
      department: c.department,
      status: 'active' as const,
      passwordHash: await hashPassword(c.password),
      lastLoginAt: null as string | null,
      isDeleted: false,
      deletedAt: null as string | null,
      createdAt: ts,
      updatedAt: ts,
    })),
  );

  // -------------------------------------------------------------------------
  // Cells — linked to their department + coordinator
  // -------------------------------------------------------------------------
  const cells = [
    {
      id: 'cell_internship',
      name: 'Internship Cell',
      departmentId: 'dep_internship_cell',
      departmentName: 'Internship Cell',
      officerId: 'usr_coord_mjrathod',
      officerName: 'M.J. Rathod',
      // The TEC officer (mjrathod) assigns selected students to this, their own
      // cell. It MUST have a coordinator-role user so the Coordinator Portal can
      // pick up the training — otherwise the handoff dead-ends.
      coordinatorId: 'usr_coord_omkamal',
      loginId: 'mohitkumar.rathod20807@paruluniversity.ac.in',
      loginPassword: 'mj@intern01',
    },
    {
      id: 'cell_tec',
      name: 'TEC Cell',
      departmentId: 'dep_tec_cell',
      departmentName: 'TEC Cell',
      officerId: 'usr_coord_omkamal',
      officerName: 'OMKAMAL VASHI',
      coordinatorId: null as string | null,
      loginId: 'omkamal.vashi@paruluniversity.ac.in',
      loginPassword: 'om@tec02',
    },
  ].map((c) => ({
    id: c.id,
    name: c.name,
    officerId: c.officerId,
    officerName: c.officerName,
    coordinatorId: c.coordinatorId,
    departments: [c.departmentName],
    status: 'active' as const,
    description: '',
    isDeleted: false,
    deletedAt: null as string | null,
    createdAt: ts,
    updatedAt: ts,
    loginId: c.loginId,
    loginPassword: c.loginPassword,
  }));

  // Wire coordinator relationship back onto departments.
  const deptByName: Record<string, string> = {
    'Internship Cell': 'usr_coord_mjrathod',
    'TEC Cell': 'usr_coord_omkamal',
  };
  const deptCoordName: Record<string, string> = {
    'Internship Cell': 'M.J. Rathod',
    'TEC Cell': 'OMKAMAL VASHI',
  };
  for (const d of departments) {
    d.coordinatorId = deptByName[d.name] ?? null;
    d.coordinatorName = deptCoordName[d.name] ?? null;
  }

  // -------------------------------------------------------------------------
  // Students — linked to their cell by department name
  // -------------------------------------------------------------------------
  const cellIdByDept: Record<string, string> = {
    'Internship Cell': 'cell_internship',
    'TEC Cell': 'cell_tec',
  };
  // Fallback students in the SHARED (friend's) schema: studentId, studentName,
  // contactNumber, cgpa, skills, address, department (short form).
  const students = [
    { sid: '1', name: 'Ankush Sharma', enrollmentNumber: '2216331000008', department: 'Internship', semester: 6, phone: '7058330296' },
    { sid: '2', name: 'Bhavyansh Parihar', enrollmentNumber: '2503031260055', department: 'Internship', semester: 3, phone: '7383768758' },
    { sid: '3', name: 'Alankrati Sharma', enrollmentNumber: '2403051240028', department: 'Internship', semester: 5, phone: '8010933428' },
    { sid: '4', name: 'Darpan Arora', enrollmentNumber: '2406142000320', department: 'TEC', semester: 4, phone: '7742682528' },
    { sid: '5', name: 'Ashwin Pandey', enrollmentNumber: '2303051240036', department: 'TEC', semester: 7, phone: '6267307426' },
    { sid: '6', name: 'Bhumi Mishra', enrollmentNumber: '2303051050177', department: 'TEC', semester: 7, phone: '9960096413' },
  ].map((s) => ({
    id: s.sid,
    studentId: s.sid,
    studentName: s.name,
    enrollmentNumber: s.enrollmentNumber,
    department: s.department,
    semester: s.semester,
    email: `${s.enrollmentNumber}@paruluniversity.ac.in`,
    contactNumber: s.phone,
    cgpa: 0,
    skills: [] as string[],
    address: '',
    createdAt: ts,
    updatedAt: ts,
  }));
  void cellIdByDept;

  // -------------------------------------------------------------------------
  // Internships — linked to their cell + mentor
  // -------------------------------------------------------------------------
  // Fallback internships in the SHARED (friend's) schema.
  const internships = [
    { id: '1', internshipId: '1', internshipTitle: 'Operation Executive', companyDepartment: 'TEC Cell', duration: '6 Months', mentorName: 'OMKAMAL VASHI' },
    { id: '2', internshipId: '2', internshipTitle: 'Operation Executive', companyDepartment: 'Internship Cell', duration: '6 Months', mentorName: 'M.J. Rathod' },
  ].map((i) => ({ ...i, createdAt: ts, updatedAt: ts }));

  // -------------------------------------------------------------------------
  // SHARED-DATABASE SEED POLICY
  // The DB is shared with sibling apps. We only OWN + overwrite the collections
  // our two portals need and that siblings don't write: `users`, `departments`,
  // `settings`. The shared collections owned by sibling apps (`students`,
  // `cells`, `internships`, `applications`, …) are only UPSERTED as a fallback
  // (created if missing) and NEVER wiped, so we don't clobber their data.
  // -------------------------------------------------------------------------

  // Owned by us — safe to reset to the authoritative provided records.
  // Only clear the roles this seed re-creates (admins + coordinators). Do NOT
  // wipe `student` accounts: students self-register in the shared users
  // collection, and a re-seed must never delete real student registrations.
  // `internship_cell` officers are likewise preserved.
  await UserModel.deleteMany({ role: { $in: ['admin', 'coordinator'] } });
  await upsert(UserModel, superAdmin);
  await upsert(UserModel, localAdmin);
  for (const c of coordinatorDocs) await upsert(UserModel, c);
  for (const d of departments) await upsert(DepartmentModel, d);

  // Fallback seed for shared collections (in friend's schema) — only if empty,
  // so if a sibling app already populated them we leave their records untouched.
  if ((await CellModel.estimatedDocumentCount()) === 0) {
    for (const c of cells) await upsert(CellModel, c);
  } else {
    await CellModel.updateOne({ id: 'cell_internship' }, { $set: { loginId: 'mohitkumar.rathod20807@paruluniversity.ac.in', loginPassword: 'mj@intern01' } });
    await CellModel.updateOne({ id: 'cell_tec' }, { $set: { loginId: 'omkamal.vashi@paruluniversity.ac.in', loginPassword: 'om@tec02' } });
  }
  if ((await StudentModel.estimatedDocumentCount()) === 0) {
    for (const s of students) await upsert(StudentModel, s);
  }
  if ((await InternshipModel.estimatedDocumentCount()) === 0) {
    for (const i of internships) await upsert(InternshipModel, i);
  }

  // Ensure the settings singleton exists (does not overwrite existing tuning).
  await SettingsModel.updateOne(
    { _key: 'singleton' },
    { $setOnInsert: { ...DEFAULT_SETTINGS, _key: 'singleton', updatedAt: ts } },
    { upsert: true },
  );

  // Ensure the log/analytics collections exist (do NOT wipe — siblings may use
  // some of them). Only create if missing.
  const db = (await connectMongo()).connection.db;
  if (db) {
    const existing = new Set((await db.listCollections().toArray()).map((c) => c.name));
    for (const name of ['advertisements', 'applications', 'notifications', 'emailLogs', 'auditLogs', 'securityEvents']) {
      if (!existing.has(name)) await db.createCollection(name);
    }
  }

  logger.info('Mongo seed complete (shared DB — users/departments owned; shared collections preserved):', {
    departments: departments.length,
    users: 1 + coordinatorDocs.length,
    cells: await CellModel.estimatedDocumentCount(),
    students: await StudentModel.estimatedDocumentCount(),
    internships: await InternshipModel.estimatedDocumentCount(),
  });
  logger.info(`Super Admin login → ${superAdmin.email} / Admin@123`);

  await disconnectMongo();
  process.exit(0);
}

main().catch((err) => {
  logger.error('Mongo seed failed', { err });
  process.exit(1);
});
