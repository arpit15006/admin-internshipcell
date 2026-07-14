/**
 * One-off / idempotent normalizer for the SHARED database.
 *
 * Unifies department naming across collections to the canonical LONG form
 * (e.g. "Internship" -> "Internship Cell", "TEC" -> "TEC Cell") so filters and
 * joins line up across all four portals. Only touches department-like fields;
 * every other field is left exactly as the owning app wrote it. Safe to re-run.
 *
 * Run:  npm run normalize   (from Admin_Portal/backend or the workspace root)
 */
import { connectMongo, disconnectMongo } from './db/mongoose';
import { canonicalDept } from './db/departmentAliases';
import { logger } from './config/logger';

async function main() {
  const conn = await connectMongo();
  const db = conn.connection.db;
  if (!db) throw new Error('No DB handle');

  let changed = 0;

  // Collections + the department-like field(s) to canonicalize.
  const targets: { col: string; fields: string[] }[] = [
    { col: 'students', fields: ['department'] },
    { col: 'applications', fields: ['department'] },
    { col: 'cells', fields: ['department'] }, // friend's cells use a scalar
    { col: 'internships', fields: ['companyDepartment'] },
    { col: 'users', fields: ['department'] },
  ];

  for (const { col, fields } of targets) {
    const cursor = db.collection(col).find({});
    for await (const doc of cursor) {
      const set: Record<string, unknown> = {};
      for (const f of fields) {
        const cur = doc[f];
        if (typeof cur === 'string' && cur) {
          const canon = canonicalDept(cur);
          if (canon !== cur) set[f] = canon;
        }
      }
      // Cells that use an array of departments (our shape).
      if (col === 'cells' && Array.isArray(doc.departments)) {
        const canon = doc.departments.map((x: unknown) => canonicalDept(x)).filter(Boolean);
        if (JSON.stringify(canon) !== JSON.stringify(doc.departments)) set.departments = canon;
      }
      if (Object.keys(set).length > 0) {
        await db.collection(col).updateOne({ _id: doc._id }, { $set: set });
        changed += 1;
      }
    }
  }

  logger.info(`Normalized department naming across shared collections. Docs updated: ${changed}`);
  await disconnectMongo();
  process.exit(0);
}

main().catch((err) => {
  logger.error('normalizeShared failed', { err });
  process.exit(1);
});
