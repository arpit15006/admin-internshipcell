import type { Session } from '@admin/shared';
import { repos } from '../repositories';
import { NotFoundError } from '../utils/errors';
import { recordAudit } from './auditService';
import { recordSecurityEvent } from './securityService';
import type { ActorContext } from './context';

export async function listSessions(): Promise<Session[]> {
  const all = await repos.sessions.all();
  return all.sort((a, b) => (a.lastActiveAt < b.lastActiveAt ? 1 : -1));
}

export async function revokeSession(actor: ActorContext, id: string): Promise<Session> {
  const session = await repos.sessions.revoke(id);
  if (!session) throw new NotFoundError('Session');
  await recordAudit({ actor, action: 'SESSION_REVOKED', entity: 'session', entityId: id, newValue: { revoked: true } });
  return session;
}

export async function forceLogoutUser(actor: ActorContext, userId: string): Promise<{ revoked: number }> {
  const user = await repos.users.findById(userId);
  if (!user) throw new NotFoundError('User');
  const revoked = await repos.sessions.revokeForUser(userId);
  await recordAudit({ actor, action: 'SESSION_REVOKED', entity: 'user', entityId: userId, newValue: { forceLogout: true, revoked } });
  await recordSecurityEvent({
    type: 'SUSPICIOUS_ACTIVITY',
    userId,
    userName: user.name,
    ip: actor.ip,
    severity: 'medium',
    message: `${actor.userName} force-logged-out ${user.name} (${revoked} session(s)).`,
  });
  return { revoked };
}
