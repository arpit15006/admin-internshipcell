/**
 * Remove the data left behind by the retired advertisement email feature.
 *
 * Advertisement mail is now sent by the college by hand, outside the system.
 * The code that picked a mailing list per institute / department and mailed it
 * on publish is gone; this clears what it stored:
 *
 *   - institutes: `emailAlias` on every institute and every academic department
 *   - settings:   the university-wide `universityEmailAlias`
 *   - ads:        the `targeting` and `sendEmail` chosen at posting time
 *   - email logs: every `new_advertisement` entry (the history of those mails)
 *
 * Institutes and departments themselves are untouched, as is everything else on
 * an advertisement and every other email log. Safe to re-run: a second pass
 * finds nothing to do.
 *
 *   npm run cleanup:ad-email            # report only, changes nothing
 *   npm run cleanup:ad-email -- --apply # make the change
 */
import mongoose from 'mongoose';
import { connectMongo, disconnectMongo } from './db/mongoose';
import { logger } from './config/logger';
import { resolveActiveAliases } from './utils/compatibility';

async function main() {
  const apply = process.argv.includes('--apply');
  await connectMongo();
  const db = mongoose.connection.db;
  if (!db) throw new Error('No database connection');

  const report: string[] = [];

  // ── institutes: institute-level and department-level aliases ───────────────
  const institutes = db.collection('institutes');
  const instWithAlias = await institutes.countDocuments({ emailAlias: { $exists: true } });
  const deptWithAlias = await institutes.countDocuments({ 'departments.emailAlias': { $exists: true } });
  report.push(`institutes: ${instWithAlias} carry an institute alias, ${deptWithAlias} carry department aliases`);
  if (apply && (instWithAlias || deptWithAlias)) {
    await institutes.updateMany({ emailAlias: { $exists: true } }, { $unset: { emailAlias: '' } });
    // `$[]` reaches every element of the array, so no department keeps one.
    await institutes.updateMany(
      { 'departments.emailAlias': { $exists: true } },
      { $unset: { 'departments.$[].emailAlias': '' } },
    );
  }

  // ── settings: the university-wide alias ────────────────────────────────────
  const settings = db.collection('settings');
  const uni = await settings.countDocuments({ universityEmailAlias: { $exists: true } });
  report.push(`settings: ${uni} document(s) carry universityEmailAlias`);
  if (apply && uni) {
    await settings.updateMany({ universityEmailAlias: { $exists: true } }, { $unset: { universityEmailAlias: '' } });
  }

  // ── advertisements: targeting + the send toggle ────────────────────────────
  // Every collection the ads have ever lived in, not just the current one.
  for (const name of await resolveActiveAliases('advertisements')) {
    const col = db.collection(name);
    const filter = { $or: [{ targeting: { $exists: true } }, { sendEmail: { $exists: true } }] };
    const n = await col.countDocuments(filter);
    report.push(`${name}: ${n} advertisement(s) carry targeting / sendEmail`);
    if (apply && n) await col.updateMany(filter, { $unset: { targeting: '', sendEmail: '' } });
  }

  // ── email logs: the history of advertisement mails ─────────────────────────
  for (const name of await resolveActiveAliases('emailLogs')) {
    const col = db.collection(name);
    const n = await col.countDocuments({ template: 'new_advertisement' });
    report.push(`${name}: ${n} new_advertisement log entr${n === 1 ? 'y' : 'ies'}`);
    if (apply && n) await col.deleteMany({ template: 'new_advertisement' });
  }

  for (const line of report) logger.info(line);
  logger.info(apply
    ? 'Applied. Run again without --apply to confirm everything reads 0.'
    : 'Report only — nothing changed. Re-run with --apply to remove the above.');

  await disconnectMongo();
}

main().catch((err) => {
  logger.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
