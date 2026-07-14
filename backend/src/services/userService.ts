import type {
  CreateUserInput,
  ResetPasswordInput,
  SafeUser,
  UpdateUserInput,
  User,
  UserQuery,
} from '@admin/shared';
import { repos } from '../repositories';
import { generatePassword, hashPassword, toSafeUser } from '../utils/auth';
import { makeId, nowIso } from '../utils/ids';
import { sanitizeText } from '../utils/sanitize';
import { ConflictError, NotFoundError } from '../utils/errors';
import { recordAudit } from './auditService';
import { recordSecurityEvent } from './securityService';
import { notify } from './notificationService';
import type { ActorContext } from './context';

export async function listUsers(query: UserQuery) {
  const result = await repos.users.list(query);
  return { ...result, items: result.items.map(toSafeUser) };
}

export async function getUser(id: string): Promise<SafeUser> {
  const user = await repos.users.findById(id);
  if (!user || user.isDeleted) throw new NotFoundError('User');
  return toSafeUser(user);
}

export async function createUser(
  actor: ActorContext,
  input: CreateUserInput,
): Promise<{ user: SafeUser; tempPassword?: string }> {
  const existing = await repos.users.findByEmail(input.email);
  if (existing && !existing.isDeleted) throw new ConflictError('A user with this email already exists');

  const tempPassword = input.password ?? generatePassword();
  const ts = nowIso();
  const doc: User = {
    id: makeId('usr'),
    name: sanitizeText(input.name),
    email: input.email.toLowerCase(),
    role: input.role,
    department: input.department ?? null,
    status: input.status ?? 'active',
    passwordHash: await hashPassword(tempPassword),
    lastLoginAt: null,
    isDeleted: false,
    deletedAt: null,
    createdAt: ts,
    updatedAt: ts,
  };
  const saved = await repos.users.create(doc);

  await recordAudit({ actor, action: 'USER_CREATED', entity: 'user', entityId: saved.id, newValue: toSafeUser(saved) });
  await notify({
    title: 'User created',
    message: `${saved.name} (${saved.role}) was added.`,
    type: 'user',
    entityId: saved.id,
    link: `/users/${saved.id}`,
  });

  // Surface the generated password once so the admin can share it.
  return { user: toSafeUser(saved), tempPassword: input.password ? undefined : tempPassword };
}

export async function updateUser(actor: ActorContext, id: string, input: UpdateUserInput): Promise<SafeUser> {
  const existing = await repos.users.findById(id);
  if (!existing || existing.isDeleted) throw new NotFoundError('User');

  if (input.email && input.email.toLowerCase() !== existing.email) {
    const clash = await repos.users.findByEmail(input.email);
    if (clash && clash.id !== id && !clash.isDeleted) throw new ConflictError('A user with this email already exists');
  }

  const patch: Partial<User> = { ...input };
  if (input.name) patch.name = sanitizeText(input.name);
  const updated = await repos.users.update(id, patch);
  if (!updated) throw new NotFoundError('User');

  await recordAudit({ actor, action: 'USER_EDITED', entity: 'user', entityId: id, previousValue: toSafeUser(existing), newValue: toSafeUser(updated) });

  if (input.role && input.role !== existing.role) {
    await recordAudit({ actor, action: 'USER_ROLE_CHANGED', entity: 'user', entityId: id, previousValue: { role: existing.role }, newValue: { role: input.role } });
    await recordSecurityEvent({
      type: 'ROLE_CHANGED',
      userId: id,
      userName: updated.name,
      ip: actor.ip,
      severity: 'high',
      message: `${actor.userName} changed ${updated.name}'s role from ${existing.role} to ${input.role}.`,
    });
  }
  return toSafeUser(updated);
}

export async function setUserStatus(actor: ActorContext, id: string, status: 'active' | 'suspended'): Promise<SafeUser> {
  const existing = await repos.users.findById(id);
  if (!existing || existing.isDeleted) throw new NotFoundError('User');
  const updated = await repos.users.update(id, { status });
  if (!updated) throw new NotFoundError('User');

  if (status === 'suspended') {
    await repos.sessions.revokeForUser(id); // force logout on suspend
    await recordAudit({ actor, action: 'USER_SUSPENDED', entity: 'user', entityId: id, newValue: { status } });
    await recordSecurityEvent({
      type: 'USER_SUSPENDED',
      userId: id,
      userName: updated.name,
      ip: actor.ip,
      severity: 'medium',
      message: `${actor.userName} suspended ${updated.name}.`,
    });
    await notify({ title: 'User suspended', message: `${updated.name} was suspended.`, type: 'user', entityId: id, link: `/users/${id}` });
  } else {
    await recordAudit({ actor, action: 'USER_ACTIVATED', entity: 'user', entityId: id, newValue: { status } });
    await notify({ title: 'User activated', message: `${updated.name} was activated.`, type: 'user', entityId: id, link: `/users/${id}` });
  }
  return toSafeUser(updated);
}

export async function resetUserPassword(
  actor: ActorContext,
  id: string,
  input: ResetPasswordInput,
): Promise<{ tempPassword?: string }> {
  const existing = await repos.users.findById(id);
  if (!existing || existing.isDeleted) throw new NotFoundError('User');
  const tempPassword = input.newPassword ?? generatePassword();
  await repos.users.update(id, { passwordHash: await hashPassword(tempPassword) });
  await repos.sessions.revokeForUser(id); // invalidate sessions

  await recordAudit({ actor, action: 'USER_PASSWORD_RESET', entity: 'user', entityId: id, newValue: { reset: true } });
  await recordSecurityEvent({
    type: 'PASSWORD_RESET',
    userId: id,
    userName: existing.name,
    ip: actor.ip,
    severity: 'medium',
    message: `${actor.userName} reset the password for ${existing.name}.`,
  });
  return { tempPassword: input.newPassword ? undefined : tempPassword };
}

export async function deleteUser(actor: ActorContext, id: string): Promise<void> {
  const existing = await repos.users.findById(id);
  if (!existing || existing.isDeleted) throw new NotFoundError('User');
  await repos.users.update(id, { isDeleted: true, deletedAt: nowIso(), status: 'suspended' });
  await repos.sessions.revokeForUser(id);
  await recordAudit({ actor, action: 'USER_DELETED', entity: 'user', entityId: id, previousValue: { isDeleted: false }, newValue: { isDeleted: true } });
  await notify({ title: 'User deleted', message: `${existing.name} was soft-deleted.`, type: 'user', entityId: id });
}
