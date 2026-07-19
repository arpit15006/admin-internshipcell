import type { Request, Response, NextFunction } from 'express';
import type { ApiError } from '@admin/shared';
import { GENERIC_ERROR_MESSAGE } from '@admin/shared';
import { AppError } from '../utils/errors';
import { logger } from '../config/logger';

export function notFoundHandler(_req: Request, res: Response) {
  const body: ApiError = { success: false, message: 'Route not found' };
  // `error` mirrors `message` for cross-portal envelope consistency; `message`
  // is retained for the Admin frontend, which reads it.
  res.status(404).json({ ...body, error: body.message });
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    const body: ApiError = { success: false, message: err.message };
    if (err.fieldErrors) body.errors = err.fieldErrors;
    if (err.statusCode >= 500) logger.error('operational 5xx', { err, path: req.path });
    return res.status(err.statusCode).json({ ...body, error: body.message });
  }
  logger.error('unhandled error', {
    message: err instanceof Error ? err.message : String(err),
    stack: err instanceof Error ? err.stack : undefined,
    path: req.path,
    method: req.method,
  });
  const body: ApiError = { success: false, message: GENERIC_ERROR_MESSAGE };
  return res.status(500).json({ ...body, error: body.message });
}
