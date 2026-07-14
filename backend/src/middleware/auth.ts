import type { Request, Response, NextFunction } from 'express';
import { ACCESS_COOKIE } from '../config/env';
import { verifyAccessToken } from '../utils/auth';
import { ForbiddenError, UnauthorizedError } from '../utils/errors';
import type { ActorContext } from '../services/context';

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[ACCESS_COOKIE];
  if (!token) throw new UnauthorizedError();
  try {
    req.user = verifyAccessToken(token);
    next();
  } catch {
    throw new UnauthorizedError('Session expired');
  }
}

/** Enforce admin-only access. Applied to every non-auth route. */
export function requireRole(role: 'admin') {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) throw new UnauthorizedError();
    if (req.user.role !== role) throw new ForbiddenError();
    next();
  };
}

export function clientIp(req: Request): string {
  return (
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.socket.remoteAddress ||
    'unknown'
  );
}

export function actorFrom(req: Request): ActorContext {
  if (!req.user) throw new UnauthorizedError();
  return { userId: req.user.sub, userName: req.user.name, role: req.user.role, ip: clientIp(req) };
}
