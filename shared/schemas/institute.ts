import { z } from 'zod';
import { idSchema } from './common';

/**
 * Institute master data — the academic side: 39 institutes, each holding the
 * academic departments students pick at signup.
 *
 * `emailAlias` is the group mailing list an advertisement broadcast is sent to.
 * It is OPTIONAL everywhere: the University supplies these gradually, and a
 * group without an alias is simply skipped when mail goes out rather than being
 * redirected somewhere unintended.
 */

/** Institute codes are stored verbatim on every student record. */
const codeSchema = z
  .string()
  .trim()
  .min(1, 'Institute code is required')
  .max(40, 'Institute code must be at most 40 characters')
  .regex(/^[A-Za-z0-9 &.\-]+$/, 'Use letters, digits, spaces, & . and - only');

const departmentNameSchema = z
  .string()
  .trim()
  .min(1, 'Department name is required')
  .max(200, 'Department name must be at most 200 characters');

/** Blank clears the alias; otherwise it must look like an address. */
const aliasSchema = z
  .union([z.literal(''), z.string().trim().email('Enter a valid email address').max(200)])
  .optional();

export const createInstituteSchema = z.object({
  code: codeSchema,
  emailAlias: aliasSchema,
});
export type CreateInstituteInput = z.infer<typeof createInstituteSchema>;

export const updateInstituteSchema = z
  .object({
    code: codeSchema.optional(),
    emailAlias: aliasSchema,
  })
  .refine((d) => Object.keys(d).length > 0, { message: 'No fields to update' });
export type UpdateInstituteInput = z.infer<typeof updateInstituteSchema>;

export const createInstituteDepartmentSchema = z.object({
  name: departmentNameSchema,
  emailAlias: aliasSchema,
});
export type CreateInstituteDepartmentInput = z.infer<typeof createInstituteDepartmentSchema>;

export const updateInstituteDepartmentSchema = z
  .object({
    name: departmentNameSchema.optional(),
    emailAlias: aliasSchema,
  })
  .refine((d) => Object.keys(d).length > 0, { message: 'No fields to update' });
export type UpdateInstituteDepartmentInput = z.infer<typeof updateInstituteDepartmentSchema>;

/**
 * Params for the per-department routes.
 *
 * `validate(..., 'params')` REPLACES req.params with the parsed object, and a
 * Zod object strips keys it does not declare — so a schema covering only `id`
 * would silently drop `:name` and every department route would 404. The name
 * is declared here, and validated as a plain string, which is also what keeps
 * it safe to use in a query filter.
 */
export const instituteDepartmentParams = z.object({
  id: idSchema,
  name: departmentNameSchema,
});
