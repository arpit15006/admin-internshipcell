import type { SafeUser } from '@admin/shared';
import type { Session } from '@admin/shared';
import { makeId, nowIso } from '../utils/ids';
import { repos } from '../repositories';
import { accessTokenFor, toSafeUser } from '../utils/auth';
import { AppError, NotFoundError } from '../utils/errors';
import { recordAudit } from './auditService';
import type { ActorContext } from './context';

/**
 * Start impersonation: issue a short-lived access token AS the target user, but
 * carry the admin's id in `impersonatorId` so it can be audited / ended.
 * The admin can only impersonate coordinators and internship officers (per PRD).
 */
export async function startImpersonation(
  actor: ActorContext,
  targetUserId: string,
): Promise<{ accessToken: string; user: SafeUser }> {
  const target = await repos.users.findById(targetUserId);
  if (!target || target.isDeleted) throw new NotFoundError('User');
  if (target.role !== 'coordinator' && target.role !== 'internship_cell') {
    throw new AppError('You can only impersonate coordinators and internship officers', 400);
  }
  // An impersonation token needs its own session row, otherwise it carries no
  // revocable identity and requireAuth rejects it. Recording the acting admin
  // on the session keeps the trail attributable.
  const session: Session = {
    id: makeId('sess'),
    userId: target.id,
    userName: target.name,
    role: target.role,
    ip: actor.ip ?? '',
    userAgent: 'impersonation',
    createdAt: nowIso(),
    lastActiveAt: nowIso(),
    revoked: false,
  };
  await repos.sessions.add(session);

  const accessToken = accessTokenFor(target, session.id, actor.userId);
  await recordAudit({
    actor,
    action: 'IMPERSONATION_STARTED',
    entity: 'user',
    entityId: targetUserId,
    newValue: { impersonating: target.email, role: target.role },
  });
  return { accessToken, user: toSafeUser(target) };
}

export async function stopImpersonation(
  actor: ActorContext,
  targetUserId: string,
): Promise<void> {
  await recordAudit({
    actor,
    action: 'IMPERSONATION_STOPPED',
    entity: 'user',
    entityId: targetUserId,
    newValue: { impersonationEnded: true },
  });
}
