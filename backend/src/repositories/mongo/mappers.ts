import type { Application, Cell, Department_ } from '@admin/shared';
import { clean } from './helpers';
import { canonicalDept } from '../../db/departmentAliases';

/** Coerce any date-ish value (BSON Date, number, string) to an ISO string. */
function toIso(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'number') return new Date(v).toISOString();
  try {
    return new Date(v as string).toISOString();
  } catch {
    return '';
  }
}

/**
 * Normalizers for SHARED collections. The database is shared with sibling apps
 * that use different field names (their schema is the agreed standard). These
 * functions map a raw stored document (either shape) → the entity type the
 * Admin app's controllers/services expect, so app logic stays unchanged.
 */

// Friend's cell shape: { id/cellId, cellName, department, coordinatorName, coordinatorEmail, loginId }
// Our cell entity:     { id, name, officerName, departments[], status, isDeleted, ... }
export function toCell(raw: Record<string, unknown>): Cell {
  const d = clean<Record<string, unknown>>(raw);
  const name = (d.name as string) ?? (d.cellName as string) ?? '';
  const rawDepts =
    (d.departments as string[]) ??
    (d.department ? [d.department as string] : []);
  const departments = rawDepts.map((x) => canonicalDept(x)).filter(Boolean);
  return {
    id: (d.id as string) ?? (d.cellId as string) ?? '',
    name,
    officerId: (d.officerId as string) ?? null,
    officerName: (d.officerName as string) ?? (d.coordinatorName as string) ?? null,
    departments,
    status: (d.status as Cell['status']) ?? 'active',
    description: (d.description as string) ?? '',
    isDeleted: (d.isDeleted as boolean) ?? false,
    deletedAt: (d.deletedAt as string) ?? null,
    createdAt: (d.createdAt as string) ?? '',
    updatedAt: (d.updatedAt as string) ?? '',
    loginId: (d.loginId as string) ?? undefined,
    loginPassword: (d.loginPassword as string) ?? undefined,
  };
}

export function toCells(raws: unknown[]): Cell[] {
  return raws.map((r) => toCell(r as Record<string, unknown>));
}

// Department shape already matches across apps; just clean it.
export function toDepartment(raw: Record<string, unknown>): Department_ {
  return clean<Department_>(raw);
}

// Friend's application → Admin Application entity (analytics/read-only).
// Coerces dates to strings and applicationStatus → status so the analytics
// service (which expects string dates + `status`) never crashes.
export function toApplication(raw: Record<string, unknown>): Application {
  const d = clean<Record<string, unknown>>(raw);
  const snap = (d.internshipSnapshot as Record<string, unknown>) ?? {};
  return {
    id: (d.id as string) ?? (d.applicationId as string) ?? '',
    advertisementId: (d.advertisementId as string) ?? (d.internshipId as string) ?? '',
    advertisementTitle:
      (d.advertisementTitle as string) ?? (snap.internshipTitle as string) ?? '',
    studentName: (d.studentName as string) ?? '',
    enrollmentNumber: (d.enrollmentNumber as string) ?? (d.userId as string) ?? '',
    department: canonicalDept(d.department) as Application['department'],
    cgpa: (d.cgpa as number) ?? 0,
    status: (d.status as Application['status']) ?? (d.applicationStatus as Application['status']),
    appliedDate: toIso(d.appliedDate ?? d.createdAt),
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
  };
}

export function toApplications(raws: unknown[]): Application[] {
  return raws.map((r) => toApplication(r as Record<string, unknown>));
}
