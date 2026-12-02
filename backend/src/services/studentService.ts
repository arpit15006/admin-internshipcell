import mongoose from 'mongoose';
import type { Student, UpdateStudentEnrollmentInput, UpdateStudentOriginInput } from '@admin/shared';
import { InstituteModel, StudentModel } from '../db/models';
import { NotFoundError, ValidationError } from '../utils/errors';
import { recordAudit } from './auditService';
import type { ActorContext } from './context';

/**
 * ARCHITECTURAL NOTE — single-writer exception.
 *
 * The `students` collection is OWNED by the Student Portal; every other portal
 * reads it. This module is a deliberate, narrowly-scoped exception sanctioned
 * by CHANGE_REQUESTS.md Part B.4: a student's institute + academic department
 * are chosen at signup, are immutable to the student, and "only an Admin can
 * change them later" — so the correction has to live here, in the only portal
 * the Admin uses. Same shape as the coordinator's reject/terminate
 * command-writes: one command, one purpose, a fixed set of fields.
 *
 * The write below touches `institute` and `department` and NOTHING else. Do not
 * widen it — profile, enrollment and workflow fields stay with their owner.
 */

/** The two fields this portal is allowed to write on a student document. */
type StudentOrigin = Pick<UpdateStudentOriginInput, 'institute' | 'department'>;

/**
 * Resolve a student by either of the two identifiers sibling portals use.
 * Older documents carry only `studentId`, newer ones a canonical `id`, and the
 * roster listing surfaces whichever the document happens to have.
 */
async function findStudent(id: string): Promise<(Student & { institute?: string }) | null> {
  return (await StudentModel.findOne({ $or: [{ id }, { studentId: id }] }).lean()) as
    | (Student & { institute?: string })
    | null;
}

/**
 * Validate the institute/department pair against the Admin-owned `institutes`
 * master data. The department must belong to THAT institute — accepting a
 * department that merely exists somewhere would let an admin recreate exactly
 * the mismatched pair the signup cascade is designed to prevent.
 */
async function assertKnownOrigin(input: StudentOrigin): Promise<StudentOrigin> {
  const institute = await InstituteModel.findOne({ code: input.institute }).lean();
  if (!institute) {
    throw new ValidationError('Unknown institute', { institute: ['Select an institute from the list'] });
  }
  // Compare case-insensitively but store the master-data spelling, so the value
  // written always matches what the signup dropdown would have produced.
  const match = (institute.departments ?? []).find(
    (d) => d.name.trim().toLowerCase() === input.department.trim().toLowerCase(),
  );
  if (!match) {
    throw new ValidationError('Department does not belong to the selected institute', {
      department: [`"${input.department}" is not a department of ${institute.code}`],
    });
  }
  return { institute: institute.code, department: match.name };
}

/**
 * Admin-only correction of a student's origin (institute + academic
 * department). Returns the student document as it now stands.
 */
export async function updateStudentOrigin(
  actor: ActorContext,
  id: string,
  input: UpdateStudentOriginInput,
): Promise<Student> {
  const existing = await findStudent(id);
  if (!existing) throw new NotFoundError('Student');

  const origin = await assertKnownOrigin(input);

  // $set of exactly the two sanctioned fields — never a spread of `input`, so
  // no extra property can ride along into another portal's collection.
  // `updatedAt` is the document's own metadata (every writer maintains it), not
  // a business field, and without it a sibling portal cannot tell the record
  // changed.
  const updatedAt = new Date().toISOString();
  await StudentModel.updateOne(
    { $or: [{ id }, { studentId: id }] },
    { $set: { institute: origin.institute, department: origin.department, updatedAt } },
  );

  // Audit BEFORE returning: an origin change is an override of a field the
  // student cannot touch, so it must be reconstructable from the log.
  await recordAudit({
    actor,
    action: 'STUDENT_ORIGIN_CHANGED',
    entity: 'student',
    entityId: existing.id || existing.studentId || id,
    previousValue: { institute: existing.institute ?? '', department: existing.department ?? '' },
    newValue: origin,
  });

  return { ...existing, ...origin, updatedAt };
}

/**
 * Correct or release a student's enrollment number.
 *
 * Enrollment is self-asserted at signup and gated only on uniqueness within the
 * `students` collection, so a number can end up on the wrong account — a typo,
 * or someone claiming a number that is not theirs. Nothing else in the system
 * can free it: this portal cannot create student accounts, and deleting the
 * user soft-deletes the `users` document while leaving the `students`
 * document, and its claim, in place. Without this command the displaced student
 * can never register.
 *
 * Passing `null` RELEASES the claim: the account stays, the number becomes
 * available. The write touches this one field and nothing else.
 */
export async function updateStudentEnrollment(
  actor: ActorContext,
  id: string,
  input: UpdateStudentEnrollmentInput,
): Promise<Student> {
  const existing = await findStudent(id);
  if (!existing) throw new NotFoundError('Student');

  const next = input.enrollmentNumber;

  if (next) {
    // Uniqueness is checked here because the collection's index is not unique in
    // practice (the model declares it, but the deployed index was created
    // without the flag and Mongoose will not alter an existing index). Excluding
    // this student keeps a no-op edit from colliding with itself.
    const clash = await StudentModel.findOne({
      enrollmentNumber: next,
      id: { $ne: existing.id },
      studentId: { $ne: existing.id },
    }).lean();
    if (clash) {
      throw new ValidationError('That enrollment number is already claimed', {
        enrollmentNumber: [
          `${next} belongs to another account. Release it there first, then set it here.`,
        ],
      });
    }
  }

  const updatedAt = new Date().toISOString();
  await StudentModel.updateOne(
    { $or: [{ id }, { studentId: id }] },
    { $set: { enrollmentNumber: next ?? null, updatedAt } },
  );

  await recordAudit({
    actor,
    action: next ? 'STUDENT_ENROLLMENT_CHANGED' : 'STUDENT_ENROLLMENT_RELEASED',
    entity: 'student',
    entityId: existing.id || existing.studentId || id,
    previousValue: { enrollmentNumber: existing.enrollmentNumber ?? null },
    newValue: { enrollmentNumber: next ?? null, reason: input.reason },
  });

  return { ...existing, enrollmentNumber: next ?? null, updatedAt } as Student;
}

export interface StudentApplicationRow {
  /**
   * Stable row identity, always present (the Mongo _id). A few live rows carry
   * no application id, and such a row is still a real application — dropping
   * it would hide something the student actually submitted.
   */
  key: string;
  /** The application id. Empty when the row was written without one. */
  id: string;
  advertisementTitle: string;
  department: string;
  status: string;
  appliedDate: string;
  /** When the application reached its current status (latest timeline entry for it). */
  statusDate: string;
  assignedDepartment: string;
}

export interface StudentDetail {
  student: Student & Record<string, unknown>;
  applications: StudentApplicationRow[];
  training: Record<string, unknown> | null;
}

/**
 * One student's full picture: their record, every application they have made,
 * and their training if one exists.
 *
 * Applications are matched on the several identifiers sibling portals use —
 * `studentId`, `userId` and `enrollmentNumber` — because a record written by
 * one portal does not always carry the same key as another's.
 */
export async function getStudentDetail(id: string): Promise<StudentDetail> {
  const student = await findStudent(id);
  if (!student) throw new NotFoundError('Student');

  const conn = mongoose.connection.db;
  if (!conn) throw new Error('No database connection');

  const keys = [student.id, (student as { studentId?: string }).studentId, (student as { userId?: string }).userId]
    .filter((k): k is string => Boolean(k));
  const enrollment = String((student as { enrollmentNumber?: unknown }).enrollmentNumber ?? '').trim();

  const or: Record<string, unknown>[] = [{ studentId: { $in: keys } }, { userId: { $in: keys } }];
  if (enrollment) or.push({ enrollmentNumber: enrollment });

  const [apps, training] = await Promise.all([
    conn.collection('applications').find({ $or: or }).toArray(),
    conn.collection('trainings').findOne({ studentId: { $in: keys } }),
  ]);

  const text = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);

  const applications: StudentApplicationRow[] = apps
    .map((a) => {
      const d = a as Record<string, unknown>;
      const fd = (d.formData ?? {}) as Record<string, unknown>;
      const status = text(d.status) || text(d.applicationStatus) || 'Applied';
      const timeline = (Array.isArray(d.timeline) ? d.timeline : []) as Record<string, unknown>[];
      const at = (e: Record<string, unknown>) => text(e.at) || text(e.timestamp);
      const forStatus = timeline.filter((e) => text(e.currentStatus) === status).map(at).filter(Boolean).sort();
      const latest = timeline.map(at).filter(Boolean).sort();
      return {
        key: String(d._id),
        id: text(d.id) || text(d.applicationId),
        advertisementTitle: text(d.advertisementTitle) || text(fd.position) || '(untitled)',
        department: text(d.department),
        // The shared collection carries both spellings depending on the writer.
        status,
        appliedDate: text(d.appliedDate) || text(d.createdAt),
        statusDate:
          forStatus[forStatus.length - 1] || latest[latest.length - 1] || text(d.updatedAt) || text(d.appliedDate) || text(d.createdAt),
        assignedDepartment: text(d.assignedDepartment),
      };
    })
    .sort((a, b) => (b.appliedDate || '').localeCompare(a.appliedDate || ''));

  return {
    student: student as Student & Record<string, unknown>,
    applications,
    training: (training as Record<string, unknown> | null) ?? null,
  };
}
