import { z } from 'zod';
import { PAGINATION } from '../constants';

/** Rejects HTML-ish tags, trims. */
export const noHtmlString = (max = 5000) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((v: string) => !/<[^>]*>/.test(v), { message: 'HTML tags are not allowed' });

export const requiredText = (label: string, min = 1, max = 200) =>
  noHtmlString(max).pipe(z.string().min(min, `${label} is required`).max(max));

export const idSchema = z
  .string()
  .trim()
  .min(1, 'Invalid id')
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid id');

export const isoDate = z
  .string()
  .trim()
  .refine(
    (v: string) => /^\d{4}-\d{2}-\d{2}/.test(v) && !Number.isNaN(new Date(v).getTime()),
    { message: 'Invalid date' },
  );

export const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(PAGINATION.DEFAULT_PAGE),
  limit: z.coerce.number().int().min(1).max(PAGINATION.MAX_LIMIT).default(PAGINATION.DEFAULT_LIMIT),
  sortBy: z.string().trim().max(50).optional(),
  sortDir: z.enum(['asc', 'desc']).default('desc'),
});
export type PaginationQuery = z.infer<typeof paginationQuery>;

export const paramsWithId = z.object({ id: idSchema });
