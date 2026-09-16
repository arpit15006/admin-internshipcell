import { z } from 'zod';
import { requiredText } from './common';

/**
 * Institute + academic department are captured once at student signup and are
 * immutable to the student (enforced in the Student Portal, client and server).
 * This is the ONLY payload that may change them, and only an Admin may send it.
 *
 * Both fields are required together: a department is meaningless without the
 * institute it belongs to, so the pair is always revalidated as a unit against
 * the `institutes` master data on the server.
 */
export const updateStudentOriginSchema = z.object({
  institute: requiredText('Institute', 1, 200),
  department: requiredText('Department', 1, 200),
});
export type UpdateStudentOriginInput = z.infer<typeof updateStudentOriginSchema>;

/**
 * Correct or release a student's enrollment number.
 *
 * Enrollment is self-asserted at signup and checked only for uniqueness, so a
 * number can be claimed by the wrong account — deliberately or by typo. Without
 * an administrative correction the real student can never register, because
 * nothing else in the system can free the number: Admin cannot create student
 * accounts, and deleting the user leaves the `students` document (and its
 * claim) in place.
 *
 * `null` RELEASES the claim, leaving the account intact but freeing the number
 * for whoever it belongs to. The same shape as the signup rule otherwise:
 * alphanumeric, at most 40 characters.
 */
export const updateStudentEnrollmentSchema = z.object({
  enrollmentNumber: z
    .union([
      z
        .string()
        .trim()
        .min(1, 'Enrollment number is required')
        .max(40, 'Enrollment number must be at most 40 characters')
        .regex(/^[A-Za-z0-9]+$/, 'Enrollment number must be letters and digits only'),
      z.null(),
    ])
    .describe('null releases the claim'),
  reason: z
    .string()
    .trim()
    .min(3, 'Give a short reason — this is recorded in the audit log')
    .max(300),
});
export type UpdateStudentEnrollmentInput = z.infer<typeof updateStudentEnrollmentSchema>;
