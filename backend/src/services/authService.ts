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
import { validatePasswordPolicy } from '../utils/passwordPolicy';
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
    throw new ForbiddenError('Account is suspended. Contact an administrator to restore access.');
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    // Fetch the lockout threshold from settings (default: 10)
    const settings = await repos.settings.get();
    const threshold = settings.security?.accountLockThreshold ?? 10;
    const attempts = (user.failedLoginAttempts ?? 0) + 1;

    if (attempts >= threshold) {
      // Threshold reached — suspend the user and revoke all sessions
      await repos.users.update(user.id, {
        failedLoginAttempts: attempts,
        status: 'suspended',
        updatedAt: nowIso(),
      });
      await repos.sessions.revokeForUser(user.id);
      await recordSecurityEvent({
        type: 'ACCOUNT_LOCKED',
        userId: user.id,
        userName: user.name,
        ip,
        severity: 'high',
        message: `Account ${user.email} locked after ${attempts} failed login attempts.`,
      });
      throw new ForbiddenError(
        `Account locked after ${attempts} failed attempts. Contact an administrator to restore access.`,
      );
    }

    // Threshold not yet reached — increment counter and reject
    await repos.users.update(user.id, {
      failedLoginAttempts: attempts,
      updatedAt: nowIso(),
    });
    await recordSecurityEvent({
      type: 'LOGIN_FAILED',
      userId: user.id,
      userName: user.name,
      ip,
      severity: 'low',
      message: `Incorrect password for ${user.email} (attempt ${attempts}/${threshold}).`,
    });
    throw new UnauthorizedError('Invalid email or password');
  }

  // Successful login — reset failure counter
  await repos.users.update(user.id, {
    lastLoginAt: nowIso(),
    failedLoginAttempts: 0,
    lockoutUntil: null,
    updatedAt: nowIso(),
  });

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

  // Both tokens carry the session id so revocation is enforceable on either.
  const tokens: AuthTokens = {
    accessToken: accessTokenFor(user, session.id),
    refreshToken: signRefreshToken(user, session.id),
  };
  await recordAudit({
    actor: { userId: user.id, userName: user.name, role: user.role, ip },
    action: 'AUTH_LOGIN',
    entity: 'auth',
    entityId: user.id,
  });

  return { user: toSafeUser(user), tokens };
}

export async function refresh(userId: string, sid?: string): Promise<AuthTokens> {
  const user = await repos.users.findById(userId);
  if (!user || user.isDeleted || user.status === 'suspended') {
    throw new UnauthorizedError('Session expired');
  }
  // Re-check revocation here too. Without it a stolen refresh cookie renewed
  // itself for seven days at a time regardless of what an administrator did,
  // because a password reset leaves the account active.
  if (!sid) throw new UnauthorizedError('Session expired');
  const session = await repos.sessions.findById(sid);
  if (!session || session.revoked) throw new UnauthorizedError('Session revoked');

  return {
    accessToken: accessTokenFor(user, sid),
    refreshToken: signRefreshToken(user, sid),
  };
}

export async function me(userId: string): Promise<SafeUser> {
  const user = await repos.users.findById(userId);
  if (!user) throw new NotFoundError('User');
  return toSafeUser(user);
}

export async function logout(actor: ActorContext, sid?: string): Promise<void> {
  // Clearing cookies only affects a cooperating client; revoke the session so a
  // captured token stops working too.
  if (sid) await repos.sessions.revoke(sid);
  await recordAudit({ actor, action: 'AUTH_LOGOUT', entity: 'auth', entityId: actor.userId });
}

export async function changePassword(actor: ActorContext, input: ChangePasswordInput): Promise<void> {
  const user = await repos.users.findById(actor.userId);
  if (!user) throw new NotFoundError('User');
  const valid = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!valid) throw new AppError('Current password is incorrect', 400);

  // Enforce password policy before hashing
  const settings = await repos.settings.get();
  validatePasswordPolicy(input.newPassword, settings);

  await repos.users.update(user.id, {
    passwordHash: await hashPassword(input.newPassword),
    // Successful password change clears any lingering lockout state
    failedLoginAttempts: 0,
    lockoutUntil: null,
    updatedAt: nowIso(),
  });
}
