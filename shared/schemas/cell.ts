import { z } from 'zod';
import { DEPARTMENTS, ENTITY_STATUSES } from '../constants';
import { idSchema, noHtmlString, paginationQuery, requiredText } from './common';

export const createCellSchema = z.object({
  name: requiredText('Cell name', 2, 120),
  officerId: idSchema.optional().or(z.literal('')),
  departments: z.array(z.enum(DEPARTMENTS)).max(20).optional().default([]),
  status: z.enum(ENTITY_STATUSES).default('active'),
  description: noHtmlString(2000).optional().default(''),
});
export type CreateCellInput = z.infer<typeof createCellSchema>;

export const updateCellSchema = z
  .object({
    name: requiredText('Cell name', 2, 120).optional(),
    officerId: idSchema.optional().or(z.literal('')),
    departments: z.array(z.enum(DEPARTMENTS)).max(20).optional(),
    status: z.enum(ENTITY_STATUSES).optional(),
    description: noHtmlString(2000).optional(),
  })
  .refine((d: Record<string, unknown>) => Object.keys(d).length > 0, { message: 'No fields to update' });
export type UpdateCellInput = z.infer<typeof updateCellSchema>;

export const cellQuerySchema = paginationQuery.extend({
  status: z.enum(ENTITY_STATUSES).optional(),
  search: z.string().trim().max(120).optional(),
  includeDeleted: z.coerce.boolean().optional().default(false),
});
export type CellQuery = z.infer<typeof cellQuerySchema>;
