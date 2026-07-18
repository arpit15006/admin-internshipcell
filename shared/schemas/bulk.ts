import { z } from 'zod';
import { ROLES, USER_STATUSES } from '../constants';

export const bulkImportItemSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().trim().toLowerCase().email('Must be a valid email'),
  role: z.enum(ROLES, { errorMap: () => ({ message: 'Role must be student, coordinator, internship_cell, or admin' }) }),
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
