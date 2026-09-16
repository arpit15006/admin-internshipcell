import type { Request, Response } from 'express';
import type { ChangePasswordInput, LoginInput } from '@admin/shared';
import { ACCESS_COOKIE, REFRESH_COOKIE, cookieOptions } from '../config/env';
import * as authService from '../services/authService';
import type { AuthTokens } from '../services/authService';
import { actorFrom, clientIp } from '../middleware/auth';
import { verifyRefreshToken } from '../utils/auth';
import { UnauthorizedError } from '../utils/errors';
import { ok } from '../utils/http';

const ACCESS_MAX_AGE = 15 * 60 * 1000;
const REFRESH_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

function setAuthCookies(res: Response, tokens: AuthTokens) {
  res.cookie(ACCESS_COOKIE, tokens.accessToken, { ...cookieOptions, maxAge: ACCESS_MAX_AGE });
  res.cookie(REFRESH_COOKIE, tokens.refreshToken, { ...cookieOptions, maxAge: REFRESH_MAX_AGE });
}

export async function login(req: Request, res: Response) {
  const { user, tokens } = await authService.login(
    req.body as LoginInput,
    clientIp(req),
    (req.headers['user-agent'] as string) ?? 'unknown',
  );
  setAuthCookies(res, tokens);
  return ok(res, user, 'Logged in');
}

export async function refresh(req: Request, res: Response) {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (!token) throw new UnauthorizedError('Session expired');
  let sub: string;
  let sid: string | undefined;
  try {
    const payload = verifyRefreshToken(token);
    sub = payload.sub;
    sid = payload.sid;
  } catch {
    throw new UnauthorizedError('Session expired');
  }
  const tokens = await authService.refresh(sub, sid);
  setAuthCookies(res, tokens);
  return ok(res, { refreshed: true });
}

export async function me(req: Request, res: Response) {
  const user = await authService.me(req.user!.sub);
  if (req.user?.impersonatorId) {
    user.impersonatorId = req.user.impersonatorId;
  }
  return ok(res, user);
}

export async function logout(req: Request, res: Response) {
  await authService.logout(actorFrom(req), req.user?.sid);
  res.clearCookie(ACCESS_COOKIE, cookieOptions);
  res.clearCookie(REFRESH_COOKIE, cookieOptions);
  return ok(res, { loggedOut: true }, 'Logged out');
}

export async function changePassword(req: Request, res: Response) {
  await authService.changePassword(actorFrom(req), req.body as ChangePasswordInput);
  return ok(res, { changed: true }, 'Password updated');
}
