import type { Request, Response } from 'express';
import type {
  CreateUserInput,
  ResetPasswordInput,
  UpdateUserInput,
  UserQuery,
  userStatusActionSchema,
} from '@admin/shared';
import { z } from 'zod';
import * as svc from '../services/userService';
import * as impersonation from '../services/impersonationService';
import * as sessions from '../services/sessionService';
import { actorFrom, clientIp } from '../middleware/auth';
import { validatedQuery } from '../middleware/validate';
import { created, ok } from '../utils/http';
import { ACCESS_COOKIE, cookieOptions } from '../config/env';
import { verifyAccessToken } from '../utils/auth';
import { UnauthorizedError } from '../utils/errors';
import { purgeUser } from '../services/userPurgeService';

const IMPERSONATOR_COOKIE = 'admin_impersonator_access';
const ACCESS_MAX_AGE = 15 * 60 * 1000;

export async function list(req: Request, res: Response) {
  return ok(res, await svc.listUsers(validatedQuery<UserQuery>(req)));
}
export async function getOne(req: Request, res: Response) {
  return ok(res, await svc.getUser(req.params.id));
}
export async function create(req: Request, res: Response) {
  const result = await svc.createUser(actorFrom(req), req.body as CreateUserInput);
  return created(res, result, 'User created');
}
export async function update(req: Request, res: Response) {
  return ok(res, await svc.updateUser(actorFrom(req), req.params.id, req.body as UpdateUserInput), 'User updated');
}
export async function setStatus(req: Request, res: Response) {
  const { status } = req.body as z.infer<typeof userStatusActionSchema>;
  return ok(res, await svc.setUserStatus(actorFrom(req), req.params.id, status), `User ${status}`);
}
export async function resetPassword(req: Request, res: Response) {
  return ok(res, await svc.resetUserPassword(actorFrom(req), req.params.id, req.body as ResetPasswordInput), 'Password reset');
}
export async function remove(req: Request, res: Response) {
  await svc.deleteUser(actorFrom(req), req.params.id);
  return ok(res, { deleted: true }, 'User deleted');
}
export async function purge(req: Request, res: Response) {
  const summary = await purgeUser(actorFrom(req), req.params.id);
  return ok(res, summary, 'User permanently deleted');
}
export async function impersonate(req: Request, res: Response) {
  const adminToken = req.cookies?.[ACCESS_COOKIE];
  const { accessToken, user } = await impersonation.startImpersonation(actorFrom(req), req.params.id);

  // Store the admin's original token in the backup cookie, and set the main cookie to the impersonated user's token
  res.cookie(IMPERSONATOR_COOKIE, adminToken, { ...cookieOptions, maxAge: ACCESS_MAX_AGE });
  res.cookie(ACCESS_COOKIE, accessToken, { ...cookieOptions, maxAge: ACCESS_MAX_AGE });

  return ok(res, user, 'Impersonation started');
}

export async function stopImpersonating(req: Request, res: Response) {
  const backupToken = req.cookies?.[IMPERSONATOR_COOKIE];
  if (!backupToken) {
    throw new UnauthorizedError('No active impersonation session found');
  }

  // Restore the admin session
  const adminPayload = verifyAccessToken(backupToken);
  const targetUserId = req.user!.sub;
  const adminActor = {
    userId: adminPayload.sub,
    userName: adminPayload.name,
    role: adminPayload.role,
    ip: clientIp(req),
  };

  await impersonation.stopImpersonation(adminActor, targetUserId);

  res.cookie(ACCESS_COOKIE, backupToken, { ...cookieOptions, maxAge: ACCESS_MAX_AGE });
  res.clearCookie(IMPERSONATOR_COOKIE, cookieOptions);

  const adminUser = await svc.getUser(adminPayload.sub);
  return ok(res, adminUser, 'Impersonation stopped');
}

export async function forceLogout(req: Request, res: Response) {
  return ok(res, await sessions.forceLogoutUser(actorFrom(req), req.params.id), 'User sessions revoked');
}

export async function rosterSearch(req: Request, res: Response) {
  const role = req.query.role as 'coordinator' | 'internship_cell';
  const q = req.query.q as string | undefined;

  if (role !== 'coordinator' && role !== 'internship_cell') {
    return res.status(400).json({ success: false, message: 'Invalid or missing role parameter' });
  }

  const items = await svc.searchRosterUsers(role, q);
  return ok(res, items);
}

export async function bulkImport(req: Request, res: Response) {
  const { users } = req.body as { users: any[] };
  const result = await svc.bulkCreateUsers(actorFrom(req), users);
  return ok(res, result, 'Bulk import complete');
}

export async function bulkStatus(req: Request, res: Response) {
  const input = req.body as any;
  const result = await svc.bulkUpdateUserStatus(actorFrom(req), input);
  return ok(res, result, 'Bulk status update complete');
}
