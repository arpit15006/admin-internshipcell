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
  /** When impersonating, the original admin id is preserved here. */
  impersonatorId?: string;
}

export function signAccessToken(payload: Omit<TokenPayload, 'iat' | 'exp'>): string {
  return jwt.sign(payload, env.jwt.accessSecret, { expiresIn: env.jwt.accessTtl } as jwt.SignOptions);
}
export function signRefreshToken(user: User | SafeUser): string {
  return jwt.sign({ sub: user.id }, env.jwt.refreshSecret, {
    expiresIn: env.jwt.refreshTtl,
  } as jwt.SignOptions);
}
export function verifyAccessToken(token: string): TokenPayload {
  return jwt.verify(token, env.jwt.accessSecret) as TokenPayload;
}
export function verifyRefreshToken(token: string): { sub: string } {
  return jwt.verify(token, env.jwt.refreshSecret) as { sub: string };
}
export function toSafeUser(user: User): SafeUser {
  const { passwordHash, ...safe } = user;
  return safe;
}
export function accessTokenFor(user: User | SafeUser, impersonatorId?: string): string {
  return signAccessToken({
    sub: user.id,
    email: user.email,
    role: user.role,
    name: user.name,
    ...(impersonatorId ? { impersonatorId } : {}),
  });
}

/** Generate a readable random temp password. */
export function generatePassword(): string {
  const part = () => Math.random().toString(36).slice(2, 6);
  return `Tmp-${part()}-${part().toUpperCase()}1`;
}
