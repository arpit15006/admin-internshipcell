import { z } from 'zod';
import { DEPARTMENTS, ROLES, USER_STATUSES } from '../constants';
import { noHtmlString, paginationQuery, requiredText } from './common';

export const createUserSchema = z.object({
  name: requiredText('Name', 2, 120),
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  role: z.enum(ROLES),
  department: z.enum(DEPARTMENTS).optional(),
  status: z.enum(USER_STATUSES).default('active'),
  // Optional explicit password; when omitted the system generates one.
  password: z.string().min(8).max(128).optional(),
});
export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = z
  .object({
    name: requiredText('Name', 2, 120).optional(),
    email: z.string().trim().toLowerCase().email('Enter a valid email').optional(),
    role: z.enum(ROLES).optional(),
    department: z.enum(DEPARTMENTS).optional(),
    status: z.enum(USER_STATUSES).optional(),
  })
  .refine((d: Record<string, unknown>) => Object.keys(d).length > 0, { message: 'No fields to update' });
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const userStatusActionSchema = z.object({
  status: z.enum(USER_STATUSES),
});

export const userQuerySchema = paginationQuery.extend({
  role: z.enum(ROLES).optional(),
  department: z.enum(DEPARTMENTS).optional(),
  status: z.enum(USER_STATUSES).optional(),
  search: z.string().trim().max(120).optional(),
  includeDeleted: z.coerce.boolean().optional().default(false),
});
export type UserQuery = z.infer<typeof userQuerySchema>;

export const resetPasswordSchema = z.object({
  // Optional explicit new password; omitted = system-generated.
  newPassword: z.string().min(8).max(128).optional(),
  notifyUser: z.boolean().optional().default(true),
});
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

// Misc note field used elsewhere
export const noteSchema = z.object({ note: noHtmlString(1000).optional().default('') });
