import { z } from 'zod';
import { noHtmlString } from './common';

/** System settings — PATCH accepts any subset of these groups. */
export const updateSettingsSchema = z
  .object({
    general: z
      .object({
        portalName: noHtmlString(120).optional(),
        supportEmail: z.string().trim().toLowerCase().email().optional(),
        organizationName: noHtmlString(160).optional(),
      })
      .partial()
      .optional(),
    auth: z
      .object({
        accessTokenMinutes: z.coerce.number().int().min(1).max(1440).optional(),
        refreshTokenDays: z.coerce.number().int().min(1).max(90).optional(),
        passwordMinLength: z.coerce.number().int().min(6).max(64).optional(),
        passwordRequireUppercase: z.boolean().optional(),
        passwordRequireNumber: z.boolean().optional(),
      })
      .partial()
      .optional(),
    email: z
      .object({
        smtpHost: noHtmlString(200).optional(),
        smtpPort: z.coerce.number().int().min(1).max(65535).optional(),
        smtpUsername: noHtmlString(200).optional(),
        smtpPassword: z.string().max(200).optional(),
        fromAddress: noHtmlString(200).optional(),
      })
      .partial()
      .optional(),
    security: z
      .object({
        rateLimitThreshold: z.coerce.number().int().min(10).max(10000).optional(),
        accountLockThreshold: z.coerce.number().int().min(3).max(50).optional(),
        sessionTimeoutMinutes: z.coerce.number().int().min(5).max(1440).optional(),
      })
      .partial()
      .optional(),
  })
  .refine((d: Record<string, unknown>) => Object.keys(d).length > 0, { message: 'No settings to update' });
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
