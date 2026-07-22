import { z } from 'zod';
import { USER_STATUSES } from '../constants';

/** Roles Admin may mint in bulk — students self-register on the Student Portal. */
export const BULK_IMPORT_ROLES = ['admin', 'internship_cell', 'coordinator'] as const;

export const bulkImportItemSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().trim().toLowerCase().email('Must be a valid email'),
  phone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, 'Phone must be a valid 10-digit mobile number'),
  role: z.enum(BULK_IMPORT_ROLES, {
    errorMap: () => ({ message: 'Role must be admin, internship_cell, or coordinator' }),
  }),
  department: z.string().trim().optional().nullable(),
});
export type BulkImportItem = z.infer<typeof bulkImportItemSchema>;

export const bulkImportSchema = z.object({
  users: z.array(bulkImportItemSchema).min(1, 'Import list cannot be empty'),
});
export type BulkImportInput = z.infer<typeof bulkImportSchema>;

export const bulkStatusSchema = z.object({
  ids: z.array(z.string()).optional(),
  department: z.string().optional(),
  status: z.enum(USER_STATUSES),
});
export type BulkStatusInput = z.infer<typeof bulkStatusSchema>;
