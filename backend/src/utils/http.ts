import type { Response } from 'express';
import type { ApiSuccess, Paginated } from '@admin/shared';

export function ok<T>(res: Response, data: T, message?: string, status = 200) {
  const body: ApiSuccess<T> = { success: true, data, message };
  return res.status(status).json(body);
}
export function created<T>(res: Response, data: T, message?: string) {
  return ok(res, data, message, 201);
}
export function paginate<T>(items: T[], total: number, page: number, limit: number): Paginated<T> {
  return { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
}
