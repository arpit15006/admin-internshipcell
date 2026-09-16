import type { Request, Response, NextFunction } from 'express';
import { ACCESS_COOKIE } from '../config/env';
import { verifyAccessToken, type TokenPayload } from '../utils/auth';
import { repos } from '../repositories';
import { asyncHandler } from '../utils/asyncHandler';
import { ForbiddenError, UnauthorizedError } from '../utils/errors';
import type { ActorContext } from '../services/context';

/**
 * Authenticate the request AND enforce revocation.
 *
 * Verifying the signature alone is not enough: "force logout", session revoke
 * and password reset all write `revoked` on the session row, but nothing read
 * it, so a captured token stayed valid to expiry and the refresh cookie kept
 * renewing indefinitely. The session lookup below is what makes those actions
 * actually terminate access.
 *
 * A token with no `sid` predates this change and is rejected, which forces a
 * fresh sign-in rather than silently accepting an unrevokable credential.
 */
export const requireAuth = asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
  const token = req.cookies?.[ACCESS_COOKIE];
  if (!token) throw new UnauthorizedError();

  let payload: TokenPayload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    throw new UnauthorizedError('Session expired');
  }

  if (!payload.sid) throw new UnauthorizedError('Session expired');
  const session = await repos.sessions.findById(payload.sid);
  if (!session || session.revoked) throw new UnauthorizedError('Session revoked');

  req.user = payload;
  next();
});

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
