/**
 * Email-alias-only seed.
 *
 * The college will hand over the real group addresses (one per institute and,
 * where they have one, per academic department) long after the institutes
 * themselves are live in the database. This script applies just those
 * addresses. It NEVER creates, renames or deletes an institute or a
 * department — if the sheet names one the database does not have, it is
 * reported and skipped, because institute codes and department names are
 * stored as plain text on every student record.
 *
 * Input: a JSON file in the same shape as src/data/institutes.json —
 *
 *   {
 *     "universityAlias": "tec@paruluniversity.ac.in",      // optional
 *     "institutes": [
 *       { "code": "PIET",
 *         "emailAlias": "piet.tec@paruluniversity.ac.in",  // optional
 *         "departments": [
 *           { "name": "Computer Science & Engineering",
 *             "emailAlias": "cse.piet@paruluniversity.ac.in" }
 *         ] }
 *     ]
 *   }
 *
 * Anything you leave out is left alone, so a partial sheet is fine: send the
 * ten institutes you have today, the rest tomorrow. An empty string ("")
 * clears an alias that was set by mistake.
 *
 * Usage:
 *   ALIAS_FILE=./aliases.json npm run seed:aliases            # dry run, shows the diff
 *   ALIAS_FILE=./aliases.json ALIAS_APPLY=true npm run seed:aliases
 */
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { connectMongo } from './db/mongoose';
import { InstituteModel } from './db/models';
import { nowIso } from './utils/ids';
import { logger } from './config/logger';

interface AliasFile {
  universityAlias?: string;
  institutes?: Array<{
    code: string;
    emailAlias?: string;
    departments?: Array<{ name: string; emailAlias?: string }>;
  }>;
}

// Deliberately permissive: this runs against addresses typed by the college,
// and a too-clever regex that rejects a valid address is worse than a loose
// one that lets a typo through to the dry-run diff a human reads.
function validEmail(value: string): boolean {
  return value === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

interface Change {
  what: string;
  from: string;
  to: string;
}

async function main() {
  const file = process.env.ALIAS_FILE;
  if (!file) {
    throw new Error('ALIAS_FILE is required — point it at the JSON file of aliases (see the header of this script)');
  }
  const apply = process.env.ALIAS_APPLY === 'true';

  const raw = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')) as AliasFile;

  await connectMongo();
  const db = mongoose.connection.db;
  if (!db) throw new Error('No DB connection');

  const ts = nowIso();
  const changes: Change[] = [];
  const skipped: string[] = [];
  const invalid: string[] = [];

  for (const row of raw.institutes ?? []) {
    const code = String(row.code ?? '').trim();
    if (!code) continue;

    const current = await InstituteModel.findOne({ code }).lean();
    if (!current) {
      skipped.push(`institute ${code} — not in the database`);
      continue;
    }

    const set: Record<string, string> = {};

    if (row.emailAlias !== undefined) {
      const next = String(row.emailAlias).trim();
      if (!validEmail(next)) {
        invalid.push(`institute ${code}: "${next}"`);
      } else if (next !== (current.emailAlias ?? '')) {
        set.emailAlias = next;
        changes.push({ what: `${code} (institute)`, from: current.emailAlias ?? '', to: next });
      }
    }

    // Departments are matched case-insensitively on name, so the college's
    // sheet does not have to reproduce our exact capitalisation. Positional
    // $set keeps every other department in the array untouched.
    const departments = current.departments ?? [];
    for (const d of row.departments ?? []) {
      const name = String(d.name ?? '').trim();
      if (!name || d.emailAlias === undefined) continue;

      const idx = departments.findIndex(
        (x) => String(x?.name ?? '').trim().toLowerCase() === name.toLowerCase(),
      );
      if (idx === -1) {
        skipped.push(`department ${code} / ${name} — not in the database`);
        continue;
      }

      const next = String(d.emailAlias).trim();
      if (!validEmail(next)) {
        invalid.push(`department ${code} / ${name}: "${next}"`);
        continue;
      }
      if (next !== (departments[idx]?.emailAlias ?? '')) {
        set[`departments.${idx}.emailAlias`] = next;
        changes.push({
          what: `${code} / ${departments[idx]?.name}`,
          from: departments[idx]?.emailAlias ?? '',
          to: next,
        });
      }
    }

    if (apply && Object.keys(set).length) {
      await InstituteModel.updateOne({ code }, { $set: { ...set, updatedAt: ts } });
    }
  }

  // University-wide fallback alias lives on the settings singleton.
  if (raw.universityAlias !== undefined) {
    const next = String(raw.universityAlias).trim();
    if (!validEmail(next)) {
      invalid.push(`universityAlias: "${next}"`);
    } else {
      // universityEmailAlias is not declared on settingsSchema, and a strict
      // Mongoose schema silently drops undeclared fields — so read and write it
      // through the raw collection, exactly as seedMaster.ts does.
      const settings = await db.collection('settings').findOne({ _key: 'singleton' });
      const from = String(settings?.universityEmailAlias ?? '');
      if (next !== from) {
        changes.push({ what: 'university-wide alias', from, to: next });
        if (apply) {
          await db
            .collection('settings')
            .updateOne(
              { _key: 'singleton' },
              { $set: { universityEmailAlias: next, updatedAt: ts } },
              { upsert: true },
            );
        }
      }
    }
  }

  for (const c of changes) logger.info(`  ${c.what}: "${c.from}" -> "${c.to}"`);
  for (const s of skipped) logger.warn(`  SKIPPED ${s}`);
  for (const i of invalid) logger.warn(`  INVALID, not an email address — ${i}`);

  logger.info(
    apply
      ? `Applied ${changes.length} alias change(s); ${skipped.length} skipped, ${invalid.length} invalid.`
      : `DRY RUN — ${changes.length} alias change(s) would be applied; ${skipped.length} skipped, ${invalid.length} invalid. Re-run with ALIAS_APPLY=true to write them.`,
  );

  await mongoose.disconnect();
}

main().catch((err) => {
  logger.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
