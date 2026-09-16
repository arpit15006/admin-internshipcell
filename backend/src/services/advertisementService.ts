import mongoose from 'mongoose';
import { ConflictError, NotFoundError } from '../utils/errors';
import { nowIso } from '../utils/ids';
import { recordAudit } from './auditService';
import type { ActorContext } from './context';

/**
 * Advertisements are OWNED by the TEC portal. This module is deliberately
 * narrow: Admin reads them, and may retire one (close or archive) as an
 * oversight control. It cannot create, edit or publish — publishing fans out a
 * mass email to institute mailing lists, and duplicating that flow here would
 * mean two independent implementations of the same rules drifting apart, which
 * is exactly how the Student portal ended up with a parallel write path that
 * bypassed every TEC-side check.
 *
 * The two writes it does make are a single status field plus a timestamp, and
 * both are audited.
 */

export interface AdvertisementRow {
  id: string;
  title: string;
  department: string;
  placementDepartments: string[];
  vacancy: number;
  stipend: string;
  duration: string;
  minCGPA: number | null;
  status: string;
  createdByName: string;
  applicationsCount: number;
  applicationDeadline: string;
  interviewDate: string;
  createdAt: string;
  isDeleted: boolean;
}

/** The ad's full posted content plus who has applied — the detail view. */
export interface AdvertisementDetail extends AdvertisementRow {
  description: string;
  responsibilities: string;
  eligibilityCriteria: string;
  requiredSkills: string[];
  interviewTime: string;
  venue: string;
  sendEmail: boolean;
  /**
   * Who the broadcast went to. 'none' is a real outcome, not a missing value:
   * TEC skips the mail entirely when an ad carries no targeting, so an empty
   * institute list must not be read as "everyone".
   */
  audience: 'all' | 'institutes' | 'none';
  targetedInstitutes: string[];
  applicants: AdvertisementApplicantRow[];
}

export interface AdvertisementApplicantRow {
  id: string;
  studentName: string;
  enrollmentNumber: string;
  email: string;
  status: string;
  appliedDate: string;
}

const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

function toRow(d: Record<string, unknown>, counted: number): AdvertisementRow {
  return {
    id: str(d.id),
    title: str(d.title, '(untitled)'),
    department: str(d.department),
    placementDepartments: Array.isArray(d.placementDepartments)
      ? (d.placementDepartments as unknown[]).map((x) => str(x)).filter(Boolean)
      : [],
    vacancy: num(d.vacancy),
    stipend: str(d.stipend),
    duration: str(d.duration),
    minCGPA: typeof d.minCGPA === 'number' ? d.minCGPA : null,
    status: str(d.status, 'Draft'),
    createdByName: str(d.createdByName),
    // Trust the live count over the denormalised one: the stored counter has
    // drifted before when a sibling portal wrote applications directly.
    applicationsCount: counted,
    applicationDeadline: str(d.applicationDeadline),
    interviewDate: str(d.interviewDate),
    createdAt: str(d.createdAt),
    isDeleted: d.isDeleted === true,
  };
}

function db() {
  const conn = mongoose.connection.db;
  if (!conn) throw new Error('No database connection');
  return conn;
}

export async function listAdvertisements(): Promise<AdvertisementRow[]> {
  const [ads, counts] = await Promise.all([
    db().collection('advertisements').find({}).toArray(),
    db()
      .collection('applications')
      .aggregate([{ $group: { _id: '$advertisementId', n: { $sum: 1 } } }])
      .toArray(),
  ]);
  const byAd = new Map(counts.map((c) => [String(c._id), Number(c.n) || 0]));
  return ads
    .map((a) => toRow(a as Record<string, unknown>, byAd.get(String((a as { id?: unknown }).id)) ?? 0))
    .filter((a) => a.id)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export async function getAdvertisement(id: string): Promise<AdvertisementDetail> {
  const doc = await db().collection('advertisements').findOne({ id: String(id) });
  if (!doc) throw new NotFoundError('Advertisement');
  const d = doc as Record<string, unknown>;

  const apps = await db().collection('applications').find({ advertisementId: String(id) }).toArray();

  const applicants: AdvertisementApplicantRow[] = apps
    .map((a) => {
      const r = a as Record<string, unknown>;
      const fd = (r.formData ?? {}) as Record<string, unknown>;
      return {
        id: str(r.id) || str(r.applicationId),
        studentName: str(r.studentName) || str(fd.fullName),
        enrollmentNumber: str(r.enrollmentNumber) || str(fd.enrollmentNumber),
        email: str(r.email) || str(fd.email),
        // Sibling portals write one spelling or the other.
        status: str(r.status) || str(r.applicationStatus, 'Applied'),
        appliedDate: str(r.appliedDate) || str(r.createdAt),
      };
    })
    .filter((a) => a.id)
    .sort((a, b) => (b.appliedDate || '').localeCompare(a.appliedDate || ''));

  // targeting is an optional sub-document written by TEC; read it defensively.
  // Its institutes are objects ({ code, allDepartments, departments }), not
  // strings, so pull the code out of each.
  const targeting = d.targeting as Record<string, unknown> | undefined;
  const targetedInstitutes = Array.isArray(targeting?.institutes)
    ? (targeting.institutes as unknown[])
        .map((x) => str((x as Record<string, unknown>)?.code))
        .filter(Boolean)
    : [];
  const audience: AdvertisementDetail['audience'] = !targeting
    ? 'none'
    : targeting.allInstitutes === true
      ? 'all'
      : targetedInstitutes.length
        ? 'institutes'
        : 'none';

  return {
    ...toRow(d, applicants.length),
    description: str(d.description),
    responsibilities: str(d.responsibilities),
    eligibilityCriteria: str(d.eligibilityCriteria),
    requiredSkills: Array.isArray(d.requiredSkills)
      ? (d.requiredSkills as unknown[]).map((x) => str(x)).filter(Boolean)
      : [],
    interviewTime: str(d.interviewTime),
    venue: str(d.venue),
    sendEmail: d.sendEmail === true,
    audience,
    targetedInstitutes,
    applicants,
  };
}

/** Retire an advertisement. `Closed` stops new applications; `Archived` hides it. */
async function transition(
  actor: ActorContext,
  id: string,
  next: 'Closed' | 'Archived',
  action: 'ADVERTISEMENT_CLOSED' | 'ADVERTISEMENT_ARCHIVED',
): Promise<AdvertisementRow> {
  const existing = await db().collection('advertisements').findOne({ id: String(id) });
  if (!existing) throw new NotFoundError('Advertisement');
  const current = str((existing as Record<string, unknown>).status, 'Draft');
  if (current === next) throw new ConflictError(`This advertisement is already ${next.toLowerCase()}`);

  await db()
    .collection('advertisements')
    .updateOne({ id: String(id) }, { $set: { status: next, updatedAt: nowIso() } });

  await recordAudit({
    actor,
    action,
    entity: 'advertisement',
    entityId: String(id),
    previousValue: { status: current },
    newValue: { status: next },
  });
  return getAdvertisement(id);
}

export const closeAdvertisement = (actor: ActorContext, id: string) =>
  transition(actor, id, 'Closed', 'ADVERTISEMENT_CLOSED');

export const archiveAdvertisement = (actor: ActorContext, id: string) =>
  transition(actor, id, 'Archived', 'ADVERTISEMENT_ARCHIVED');
