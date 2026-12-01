import type { Incident, IncidentInput, IncidentUpdate, Paginated, ProblemLog, ProblemQuery, ProblemSummary } from '@admin/shared';
import { IncidentModel, ProblemLogModel } from '../db/models';
import { NotFoundError } from '../utils/errors';
import { makeId, nowIso } from '../utils/ids';
import { paginate } from '../utils/http';
import { recordAudit } from './auditService';
import type { ActorContext } from './context';

/**
 * Admin → Problem Log.
 *
 * Problems: rows every backend writes through utils/problemLog (and the deploy
 * scripts through mongosh) into the shared `problemLogs` collection. Read-only
 * here; paged in the database.
 *
 * Incident history: what went wrong in production, why, and how it was fixed.
 * Owned by Admin. BUILT_IN_INCIDENTS are added once at startup (insert-only,
 * so edits made in the portal stay).
 */

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function strip<T>(doc: Record<string, unknown>): T {
  const { _id: _ignored, expireAt: _expire, ...rest } = doc;
  return rest as T;
}

export async function listProblems(q: ProblemQuery): Promise<Paginated<ProblemLog>> {
  const filter: Record<string, unknown> = {};
  if (q.source) filter.source = q.source;
  if (q.level) filter.level = q.level;
  if (q.causeKey) filter.causeKey = q.causeKey === 'unknown' ? null : q.causeKey;
  if (q.dateFrom || q.dateTo) {
    const range: Record<string, string> = {};
    if (q.dateFrom) range.$gte = q.dateFrom;
    if (q.dateTo) range.$lte = q.dateTo.length === 10 ? `${q.dateTo}T23:59:59.999Z` : q.dateTo;
    filter.lastAt = range;
  }
  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), 'i');
    filter.$or = [{ message: rx }, { detail: rx }, { cause: rx }];
  }
  const [total, rows] = await Promise.all([
    ProblemLogModel.countDocuments(filter),
    ProblemLogModel.find(filter)
      .sort({ lastAt: -1, _id: -1 })
      .skip((q.page - 1) * q.limit)
      .limit(q.limit)
      .lean(),
  ]);
  return paginate(rows.map((r) => strip<ProblemLog>(r as Record<string, unknown>)), total, q.page, q.limit);
}

export async function problemSummary(): Promise<ProblemSummary> {
  const now = Date.now();
  const since24h = new Date(now - 24 * 60 * 60 * 1000).toISOString();
  const since7d = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
  const [byLevel, bySource, byCause] = await Promise.all([
    ProblemLogModel.aggregate([
      { $match: { lastAt: { $gte: since24h } } },
      { $group: { _id: '$level', n: { $sum: { $ifNull: ['$count', 1] } } } },
    ]),
    ProblemLogModel.aggregate([
      { $match: { lastAt: { $gte: since7d } } },
      { $group: { _id: '$source', n: { $sum: { $ifNull: ['$count', 1] } } } },
      { $sort: { n: -1 } },
    ]),
    ProblemLogModel.aggregate([
      { $match: { lastAt: { $gte: since7d } } },
      {
        $group: {
          _id: '$causeKey',
          n: { $sum: { $ifNull: ['$count', 1] } },
          cause: { $first: '$cause' },
          lastAt: { $max: '$lastAt' },
        },
      },
      { $sort: { n: -1 } },
      { $limit: 6 },
    ]),
  ]);
  const level = (l: string) => (byLevel as { _id: string; n: number }[]).find((r) => r._id === l)?.n ?? 0;
  return {
    last24h: { errors: level('error'), warnings: level('warn') },
    bySource7d: (bySource as { _id: string; n: number }[]).map((r) => ({ source: r._id ?? '', count: r.n })),
    topCauses7d: (byCause as { _id: string | null; n: number; cause: string | null; lastAt: string }[]).map((r) => ({
      causeKey: r._id ?? null,
      cause: r.cause ?? null,
      count: r.n,
      lastAt: r.lastAt,
    })),
  };
}

// --- Incident history --------------------------------------------------------

export async function listIncidents(): Promise<Incident[]> {
  const rows = await IncidentModel.find({}).sort({ startedAt: -1 }).lean();
  return rows.map((r) => strip<Incident>(r as Record<string, unknown>));
}

export async function createIncident(actor: ActorContext, input: IncidentInput): Promise<Incident> {
  const ts = nowIso();
  const doc: Incident = {
    id: makeId('inc'),
    title: input.title,
    status: input.status,
    startedAt: input.startedAt,
    endedAt: input.endedAt ?? null,
    affected: input.affected ?? [],
    impact: input.impact ?? '',
    cause: input.cause ?? '',
    fix: input.fix ?? '',
    prevention: input.prevention ?? '',
    causeKey: input.causeKey ?? null,
    createdAt: ts,
    updatedAt: ts,
  };
  await IncidentModel.create(doc);
  await recordAudit({ actor, action: 'INCIDENT_CREATED', entity: 'incident', entityId: doc.id, newValue: { title: doc.title } });
  return doc;
}

export async function updateIncident(actor: ActorContext, id: string, input: IncidentUpdate): Promise<Incident> {
  const existing = await IncidentModel.findOne({ id }).lean();
  if (!existing) throw new NotFoundError('Incident');
  const updated = await IncidentModel.findOneAndUpdate(
    { id },
    { $set: { ...input, updatedAt: nowIso() } },
    { new: true },
  ).lean();
  await recordAudit({ actor, action: 'INCIDENT_UPDATED', entity: 'incident', entityId: id, newValue: input });
  return strip<Incident>(updated as Record<string, unknown>);
}

export async function deleteIncident(actor: ActorContext, id: string): Promise<void> {
  const res = await IncidentModel.deleteOne({ id });
  if (!res.deletedCount) throw new NotFoundError('Incident');
  await recordAudit({ actor, action: 'INCIDENT_DELETED', entity: 'incident', entityId: id });
}

/**
 * Production history up to 30 Nov 2026, written from the project's own record.
 * Added once (by id); after that the rows are the portal's to edit.
 */
const BUILT_IN_INCIDENTS: Omit<Incident, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'inc_2026_10_05_server_dns',
    title: 'Server DNS does not work (builds and git pulls failed)',
    status: 'open',
    startedAt: '2026-10-05',
    endedAt: null,
    affected: ['Deploys', 'Email'],
    impact: 'At go-live the server could not resolve any host name. git pull, npm install and the Next.js build (which downloaded Google Fonts) failed.',
    cause: 'The VM resolver (127.0.0.53) answers nothing, although outbound HTTPS by IP works. DNS belongs to the university IT team.',
    fix: 'Workarounds: git uses http.curloptResolve with GitHub IPs; fonts are self-hosted so builds need no network; mail uses DNS-over-HTTPS (see the 27 Nov incident). Adding npm packages still fails on the server.',
    prevention: 'Ask IT to fix DNS, then remove the git workaround: git config --global --unset-all http.curloptResolve.',
    causeKey: 'dns-failure',
  },
  {
    id: 'inc_2026_10_05_mail_after_golive',
    title: 'Mail not sent after go-live',
    status: 'resolved',
    startedAt: '2026-10-05',
    endedAt: '2026-10-06',
    affected: ['Email'],
    impact: 'Backends reported "Email transport verification failed — email sending is disabled" on 5 Oct; students got no mails.',
    cause: 'Not confirmed. It was the day the server DNS problem was found, so DNS is the likely cause; it cleared on 6 Oct without a code change (transport verified at 12:57 IST).',
    fix: 'None needed in code at the time. The same symptom came back on 27 Nov and was then fixed for good.',
    prevention: 'Problem Log now shows mail errors with their cause.',
    causeKey: 'dns-failure',
  },
  {
    id: 'inc_2026_10_06_activation_lockout',
    title: 'Students locked out when the activation mail failed',
    status: 'resolved',
    startedAt: '2026-10-06',
    endedAt: '2026-10-06',
    affected: ['Student'],
    impact: 'A student whose activation mail never arrived could neither log in nor sign up again with the same email or enrollment number.',
    cause: 'An unactivated account held the email and enrollment number forever.',
    fix: 'An unactivated signup frees up 24 hours after its last link; login says "not activated"; "Resend activation link" issues a new link (one per 2 minutes since 30 Nov).',
    prevention: '—',
    causeKey: null,
  },
  {
    id: 'inc_2026_10_07_security_test',
    title: 'Outside security test on the production signup and login',
    status: 'resolved',
    startedAt: '2026-10-07',
    endedAt: '2026-10-07',
    affected: ['Student', 'Admin'],
    impact: 'sectest_* and ratelimit* student signups appeared, and many failed logins hit a non-existent admin@paruluniversity.ac.in. No data was exposed.',
    cause: 'Someone tested the public pages. Role injection was refused, unverified accounts could not log in, the unknown email gave no foothold.',
    fix: 'Test accounts removed in the data clean-up.',
    prevention: 'Signup rate limits are lenient on purpose (campus NAT). Failed-login alerts now count in the database (30 Nov).',
    causeKey: null,
  },
  {
    id: 'inc_2026_11_24_dev_mail',
    title: 'A local development copy mailed a real address',
    status: 'resolved',
    startedAt: '2026-11-24',
    endedAt: '2026-11-24',
    affected: ['Email'],
    impact: 'Testing on a laptop sent portal mails to a real student test account, because local copies use the same SMTP settings as the server.',
    cause: 'Nothing stopped mail outside production.',
    fix: 'When NODE_ENV is not production, every backend sends all mail to EMAIL_DEV_REDIRECT (the owner’s own address), or nothing if it is unset.',
    prevention: 'If this guard ever blocks mail on the server, Problem Log shows "mail-blocked-not-production".',
    causeKey: 'mail-blocked-not-production',
  },
  {
    id: 'inc_2026_11_26_sessions',
    title: 'Student and Coordinator sessions never ended; pages stayed empty',
    status: 'resolved',
    startedAt: '2026-11-26',
    endedAt: '2026-11-26',
    affected: ['Student', 'Coordinator'],
    impact: 'Student logout did not end the session (a reload signed back in). The Coordinator portal stayed "logged in" after 15 minutes with every page empty. Data did not refresh until reload.',
    cause: 'Student logout cleared only the screen; the Coordinator portal trusted a saved session and never renewed its 15-minute token.',
    fix: 'Real logout, token renewal with sign-out when it fails, session check on load and tab focus, and pages that refresh on focus, after saves and every 15–20 s.',
    prevention: '—',
    causeKey: null,
  },
  {
    id: 'inc_2026_11_27_mail_dns',
    title: 'Mail stopped after the 27 Nov deploy',
    status: 'resolved',
    startedAt: '2026-11-27T14:17:00+05:30',
    endedAt: '2026-11-30T09:44:00+05:30',
    affected: ['Email', 'Student', 'Coordinator', 'Internship Cell'],
    impact: 'No portal could send mail for about three days: activation links, application and interview mails, training mails.',
    cause: 'Server DNS (see the 5 Oct incident). Running processes had kept the Gmail address cached since 6 Oct; the deploy restart lost it and every send failed with "getaddrinfo EAI_AGAIN smtp.gmail.com". NODE_ENV was production everywhere, so the dev mail guard was not involved.',
    fix: 'Every backend now resolves the SMTP host itself: system DNS first, then DNS-over-HTTPS (1.1.1.1 / 8.8.8.8) by IP, keeping TLS checks against smtp.gmail.com. Deployed 30 Nov 09:44 IST; logs show via "dns-over-https".',
    prevention: 'Mails that failed in this window were not resent automatically: resend them from Email Monitoring; students can use "Resend activation link" / "Forgot password".',
    causeKey: 'dns-failure',
  },
  {
    id: 'inc_2026_11_30_student_status',
    title: 'Students saw "Applied" after a department rejection or termination',
    status: 'resolved',
    startedAt: '2026-10-27',
    endedAt: '2026-11-30',
    affected: ['Student'],
    impact: 'After "Rejected by Department" or "Terminated" the Student portal showed the application as Applied, counted it as pending and offered Withdraw (which then failed).',
    cause: 'The Student portal status map had no entry for these two statuses and fell back to Applied.',
    fix: 'Both statuses have red badges, a message and a timeline. Students are never shown rejection reasons.',
    prevention: 'Adding a status means updating every portal’s status map (SYSTEM.md, rules for agents).',
    causeKey: null,
  },
  {
    id: 'inc_2026_11_30_review_fixes',
    title: 'Risks found in review and fixed before they caused harm',
    status: 'resolved',
    startedAt: '2026-11-30',
    endedAt: '2026-11-30',
    affected: ['Admin', 'Internship Cell'],
    impact: 'None observed.',
    cause: 'Saving Admin → Settings → Email with a blank password wiped the Gmail App Password; an admin could delete or suspend themselves or the last admin; live-update sockets accepted anyone; pages read whole collections; no automatic backups; nothing restarted the system after a reboot.',
    fix: 'Blank password keeps the stored one; admin lockout guard; socket login check; shared copies and database counts. Automatic backups and reboot recovery are not set up yet (planned).',
    prevention: 'Until automatic backups exist, take a manual mongodump before every deploy; after a server reboot start MongoDB and run pm2 resurrect by hand.',
    causeKey: null,
  },
];

export async function seedIncidents(): Promise<void> {
  const ts = nowIso();
  await Promise.all(
    BUILT_IN_INCIDENTS.map((inc) =>
      IncidentModel.updateOne({ id: inc.id }, { $setOnInsert: { ...inc, createdAt: ts, updatedAt: ts } }, { upsert: true }),
    ),
  );
}
