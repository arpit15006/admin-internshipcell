import { z } from 'zod';
import { noHtmlString } from './common';

/**
 * An email From header: either `user@example.com` or `Display Name <user@example.com>`.
 *
 * This cannot use noHtmlString — the display-name form contains angle brackets,
 * so the generic "no HTML" check rejects every correctly formed From address.
 * Matching the two legal shapes is both stricter and correct: `<script>` is not
 * a valid address in either of them.
 */
const fromAddressSchema = z
  .string()
  .trim()
  .max(200)
  .refine(
    (v) =>
      v === '' ||
      /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(v) ||
      /^[^<>]{1,120}<[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>$/.test(v),
    { message: 'Use an address, or a name and address like: Internship Portal <mail@paruluniversity.ac.in>' },
  );

/**
 * System settings — PATCH accepts any subset of these groups.
 *
 * Only settings the running system actually reads are accepted. See the
 * Settings type for why the others were removed.
 */
export const updateSettingsSchema = z
  .object({
    auth: z
      .object({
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
        // Not noHtmlString: a password is opaque and may contain anything.
        smtpPassword: z.string().max(200).optional(),
        fromAddress: fromAddressSchema.optional(),
        // A plain address (no display name), or blank to use the server's env value.
        internshipCellInbox: z
          .string()
          .trim()
          .max(160)
          .refine((v) => v === '' || /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(v), { message: 'Enter one email address, e.g. internship.communication@paruluniversity.ac.in' })
          .optional(),
      })
      .partial()
      .optional(),
    security: z
      .object({
        accountLockThreshold: z.coerce.number().int().min(3).max(50).optional(),
      })
      .partial()
      .optional(),
  })
  .refine((d: Record<string, unknown>) => Object.keys(d).length > 0, { message: 'No settings to update' });
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
