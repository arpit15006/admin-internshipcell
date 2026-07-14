import { z } from 'zod';
import { ENTITY_STATUSES } from '../constants';
import { idSchema, noHtmlString, paginationQuery, requiredText } from './common';

export const createDepartmentSchema = z.object({
  name: requiredText('Department name', 2, 120),
  code: requiredText('Department code', 2, 12)
    .transform((v: string) => v.toUpperCase()),
  coordinatorId: idSchema.optional(),
  status: z.enum(ENTITY_STATUSES).default('active'),
  description: noHtmlString(2000).optional().default(''),
});
export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>;

export const updateDepartmentSchema = z
  .object({
    name: requiredText('Department name', 2, 120).optional(),
    code: requiredText('Department code', 2, 12).transform((v: string) => v.toUpperCase()).optional(),
    coordinatorId: idSchema.optional().or(z.literal('')),
    status: z.enum(ENTITY_STATUSES).optional(),
    description: noHtmlString(2000).optional(),
  })
  .refine((d: Record<string, unknown>) => Object.keys(d).length > 0, { message: 'No fields to update' });
export type UpdateDepartmentInput = z.infer<typeof updateDepartmentSchema>;

export const departmentQuerySchema = paginationQuery.extend({
  status: z.enum(ENTITY_STATUSES).optional(),
  search: z.string().trim().max(120).optional(),
  includeDeleted: z.coerce.boolean().optional().default(false),
});
export type DepartmentQuery = z.infer<typeof departmentQuerySchema>;
