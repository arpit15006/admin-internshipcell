import { randomBytes } from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Role, SafeUser, User } from '@admin/shared';
import { env } from '../config/env';

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, env.bcryptRounds);
}
export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export interface TokenPayload {
  sub: string;
  email: string;
  role: Role;
  name: string;
  /**
   * Session id. Revocation is enforced against this on every request, so a
   * token without it is not accepted — see middleware/auth.ts.
   */
  sid: string;
  /** When impersonating, the original admin id is preserved here. */
  impersonatorId?: string;
}

export function signAccessToken(payload: Omit<TokenPayload, 'iat' | 'exp'>): string {
  return jwt.sign(payload, env.jwt.accessSecret, { expiresIn: env.jwt.accessTtl } as jwt.SignOptions);
}
export function signRefreshToken(user: User | SafeUser, sid: string): string {
  return jwt.sign({ sub: user.id, sid }, env.jwt.refreshSecret, {
    expiresIn: env.jwt.refreshTtl,
  } as jwt.SignOptions);
}
export function verifyAccessToken(token: string): TokenPayload {
  return jwt.verify(token, env.jwt.accessSecret) as TokenPayload;
}
export function verifyRefreshToken(token: string): { sub: string; sid?: string } {
  return jwt.verify(token, env.jwt.refreshSecret) as { sub: string; sid?: string };
}
export function toSafeUser(user: User): SafeUser {
  const { passwordHash, ...safe } = user;
  return safe;
}
export function accessTokenFor(
  user: User | SafeUser,
  sid: string,
  impersonatorId?: string,
): string {
  return signAccessToken({
    sub: user.id,
    sid,
    email: user.email,
    role: user.role,
    name: user.name,
    ...(impersonatorId ? { impersonatorId } : {}),
  });
}

/** Generate a readable random temp password. */
export function generatePassword(): string {
  // CSPRNG. Math.random() is a general-purpose PRNG, not a security primitive:
  // its output is a function of recoverable internal state, and it was minting
  // every temporary password for admins, officers and coordinators.
  // 24 bytes base64url ~ 192 bits, and the shape stays recognisably temporary.
  return `Tmp-${randomBytes(24).toString('base64url')}`;
}
