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
import { actorFrom } from '../middleware/auth';
import { validatedQuery } from '../middleware/validate';
import { created, ok } from '../utils/http';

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
export async function impersonate(req: Request, res: Response) {
  return ok(res, await impersonation.startImpersonation(actorFrom(req), req.params.id), 'Impersonation token issued');
}
export async function forceLogout(req: Request, res: Response) {
  return ok(res, await sessions.forceLogoutUser(actorFrom(req), req.params.id), 'User sessions revoked');
}
