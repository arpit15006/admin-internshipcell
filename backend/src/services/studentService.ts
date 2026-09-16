import type { Student, UpdateStudentOriginInput } from '@admin/shared';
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
