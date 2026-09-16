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
