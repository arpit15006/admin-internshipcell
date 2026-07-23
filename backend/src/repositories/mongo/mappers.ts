import type { Application, Cell, Department_ } from '@admin/shared';
import { normaliseStatus } from '../../utils/compatibility';
import { canonicalDept } from '../../db/departmentAliases';

/**
 * Mappers for SHARED collections.
 *
 * Design rules enforced here:
 * 1. ONE-WAY: legacy field names → canonical entity fields. Never the reverse.
 * 2. Status translation uses `normaliseStatus` (compatibility layer boundary).
 *    Legacy values (Pending, Shortlisted, Round1Completed, etc.) are mapped
 *    to canonical ApplicationWorkflowState values on read and never stored back.
 * 3. Profile data (education, references, resume) is NOT extracted from the
 *    application document — source these from the Student collection via studentId.
 * 4. `roundOne` is NOT present in the canonical Application entity.
 *    Old Round1Completed applications are mapped to Interview Scheduled.
 */

/** Coerce any date-ish value (BSON Date, number, string) to an ISO string. */
function toIso(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'number') return new Date(v).toISOString();
  try { return new Date(v as string).toISOString(); } catch { return ''; }
}

/** Safely coerce an unknown value to a string, defaulting to empty. */
function str(v: unknown): string {
  return v == null ? '' : String(v);
}

/** Safely coerce an unknown value to a number, defaulting to 0. */
function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

// ---------------------------------------------------------------------------
// Application mapper
// ---------------------------------------------------------------------------

/**
 * Map a raw shared-collection application document to the canonical
 * Admin Portal Application entity.
 *
 * Handles both the Admin Portal's own documents and sibling-portal shapes:
 *   - {id/applicationId, studentId, internshipId/advertisementId,
 *      applicationStatus/status, timeline, rejection, interviewDetails,
 *      interviewResult, joiningDetails, ...}
 */
export function toApplication(raw: Record<string, unknown>): Application {
  // Resolve the canonical id
  const id = str(raw.id ?? raw.applicationId);

  // Resolve the student id — canonical join key
  const studentId = str(raw.studentId ?? raw.userId);

  // Resolve advertisement id from multiple possible field names
  const advertisementId = str(raw.advertisementId ?? raw.internshipId);

  // Resolve advertisement title from direct field or nested snapshot
  const snap = (raw.internshipSnapshot as Record<string, unknown>) ?? {};
  const advertisementTitle = str(
    raw.advertisementTitle ?? snap.internshipTitle,
  );

  // Display snapshots — kept for list views without a student join
  const studentName = str(raw.studentName ?? raw.fullName);
  const enrollmentNumber = str(raw.enrollmentNumber ?? raw.userId);
  const department = canonicalDept(
    raw.department ?? raw.departmentName,
  ) as Application['department'];

  // CGPA at time of application (snapshot, may differ from current)
  const cgpa = num(raw.cgpa);

  // Canonical status — normaliseStatus handles ALL legacy mappings
  // (Pending → Applied, Shortlisted → Interview Scheduled, etc.)
  const status = normaliseStatus(
    raw.status ?? raw.applicationStatus,
  ) as Application['status'];

  const appliedDate = toIso(raw.appliedDate ?? raw.createdAt);

  // Workflow lifecycle fields (application-specific, not student-profile data)
  const timeline = Array.isArray(raw.timeline)
    ? (raw.timeline as Application['timeline'])
    : [];

  const rejection = raw.rejection
    ? (raw.rejection as Application['rejection'])
    : null;

  const interviewDetails = raw.interviewDetails
    ? (raw.interviewDetails as Application['interviewDetails'])
    : null;

  const interviewResult = raw.interviewResult
    ? (raw.interviewResult as Application['interviewResult'])
    : null;

  const joiningDetails = raw.joiningDetails
    ? (raw.joiningDetails as Application['joiningDetails'])
    : null;

  return {
    id,
    studentId,
    advertisementId,
    assignedCellId: str(raw.assignedCellId) || null,
    assignedDepartment: str(raw.assignedDepartment) || null,
    trainingId: str(raw.trainingId) || null,
    officerId: str(raw.officerId) || null,
    coordinatorId: str(raw.coordinatorId) || null,
    studentName,
    enrollmentNumber,
    advertisementTitle,
    department,
    cgpa,
    status,
    appliedDate,
    timeline,
    rejection,
    interviewDetails,
    interviewResult,
    joiningDetails,
    createdAt: toIso(raw.createdAt),
    updatedAt: toIso(raw.updatedAt),
  };
}

export function toApplications(raws: unknown[]): Application[] {
  return raws.map((r) => toApplication(r as Record<string, unknown>));
}

// ---------------------------------------------------------------------------
// Cell mapper
// ---------------------------------------------------------------------------

/**
 * Map a raw cell document (either Admin Portal shape or sibling-portal shape)
 * to the canonical Cell entity.
 *
 * Sibling shape:
 *   { cellId, cellName, department (string), coordinatorName, coordinatorEmail, loginId }
 * Admin Portal shape:
 *   { id, name, officerName, departments (array), officerId, ... }
 */
export function toCell(raw: Record<string, unknown>): Cell {
  const name = str(raw.name ?? raw.cellName);
  const rawDepts =
    (raw.departments as string[]) ??
    (raw.department ? [raw.department as string] : []);
  const departments = rawDepts
    .map((x) => canonicalDept(x))
    .filter(Boolean) as Cell['departments'];

  return {
    id: str(raw.id ?? raw.cellId),
    name,
    officerId: str(raw.officerId) || null,
    officerName: str(raw.officerName ?? raw.coordinatorName) || null,
    departments,
    status: (raw.status as Cell['status']) ?? 'active',
    description: str(raw.description),
    isDeleted: (raw.isDeleted as boolean) ?? false,
    deletedAt: str(raw.deletedAt) || null,
    createdAt: str(raw.createdAt),
    updatedAt: str(raw.updatedAt),
    loginId: str(raw.loginId) || undefined,
    loginPassword: str(raw.loginPassword) || undefined,
  };
}

export function toCells(raws: unknown[]): Cell[] {
  return raws.map((r) => toCell(r as Record<string, unknown>));
}

// ---------------------------------------------------------------------------
// Department mapper
// ---------------------------------------------------------------------------

/** Department documents are consistent across portals; just clean and cast. */
export function toDepartment(raw: Record<string, unknown>): Department_ {
  return {
    id: str(raw.id),
    name: str(raw.name),
    code: str(raw.code),
    coordinatorId: str(raw.coordinatorId) || null,
    coordinatorName: str(raw.coordinatorName) || null,
    status: (raw.status as Department_['status']) ?? 'active',
    description: str(raw.description),
    isDeleted: (raw.isDeleted as boolean) ?? false,
    deletedAt: str(raw.deletedAt) || null,
    userCount: num(raw.userCount),
    createdAt: str(raw.createdAt),
    updatedAt: str(raw.updatedAt),
  };
}
