import type { ChangePasswordInput, LoginInput, SafeUser, Session } from '@admin/shared';
import { repos } from '../repositories';
import {
  accessTokenFor,
  hashPassword,
  signRefreshToken,
  toSafeUser,
  verifyPassword,
} from '../utils/auth';
import { makeId, nowIso } from '../utils/ids';
import { AppError, ForbiddenError, NotFoundError, UnauthorizedError } from '../utils/errors';
import { recordAudit } from './auditService';
import { recordSecurityEvent } from './securityService';
import type { ActorContext } from './context';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export async function login(
  input: LoginInput,
  ip: string,
  userAgent: string,
): Promise<{ user: SafeUser; tokens: AuthTokens }> {
  const user = await repos.users.findByEmail(input.email);

  if (!user || user.isDeleted) {
    await recordSecurityEvent({
      type: 'LOGIN_FAILED',
      ip,
      severity: 'low',
      message: `Failed login for unknown email ${input.email}.`,
    });
    throw new UnauthorizedError('Invalid email or password');
  }
  // Only admins may sign into the Admin Portal.
  if (user.role !== 'admin') {
    await recordSecurityEvent({
      type: 'SUSPICIOUS_ACTIVITY',
      userId: user.id,
      userName: user.name,
      ip,
      severity: 'medium',
      message: `Non-admin ${user.email} attempted to access the Admin Portal.`,
    });
    throw new ForbiddenError('Admin access only');
  }
  if (user.status === 'suspended') {
    await recordSecurityEvent({
      type: 'ACCOUNT_LOCKED',
      userId: user.id,
      userName: user.name,
      ip,
      severity: 'medium',
      message: `Suspended account ${user.email} attempted login.`,
    });
    throw new ForbiddenError('Account is suspended');
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    await recordSecurityEvent({
      type: 'LOGIN_FAILED',
      userId: user.id,
      userName: user.name,
      ip,
      severity: 'low',
      message: `Incorrect password for ${user.email}.`,
    });
    throw new UnauthorizedError('Invalid email or password');
  }

  await repos.users.update(user.id, { lastLoginAt: nowIso() });

  const session: Session = {
    id: makeId('sess'),
    userId: user.id,
    userName: user.name,
    role: user.role,
    ip,
    userAgent,
    createdAt: nowIso(),
    lastActiveAt: nowIso(),
    revoked: false,
  };
  await repos.sessions.add(session);

  const tokens: AuthTokens = {
    accessToken: accessTokenFor(user),
    refreshToken: signRefreshToken(user),
  };
  await recordAudit({
    actor: { userId: user.id, userName: user.name, role: user.role, ip },
    action: 'AUTH_LOGIN',
    entity: 'auth',
    entityId: user.id,
  });

  return { user: toSafeUser(user), tokens };
}

export async function refresh(userId: string): Promise<AuthTokens> {
  const user = await repos.users.findById(userId);
  if (!user || user.isDeleted || user.status === 'suspended') {
    throw new UnauthorizedError('Session expired');
  }
  return { accessToken: accessTokenFor(user), refreshToken: signRefreshToken(user) };
}

export async function me(userId: string): Promise<SafeUser> {
  const user = await repos.users.findById(userId);
  if (!user) throw new NotFoundError('User');
  return toSafeUser(user);
}

export async function logout(actor: ActorContext): Promise<void> {
  await recordAudit({ actor, action: 'AUTH_LOGOUT', entity: 'auth', entityId: actor.userId });
}

export async function changePassword(actor: ActorContext, input: ChangePasswordInput): Promise<void> {
  const user = await repos.users.findById(actor.userId);
  if (!user) throw new NotFoundError('User');
  const valid = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!valid) throw new AppError('Current password is incorrect', 400);
  await repos.users.update(user.id, { passwordHash: await hashPassword(input.newPassword) });
}
