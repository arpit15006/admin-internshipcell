import type { SafeUser } from '@admin/shared';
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
  const accessToken = accessTokenFor(target, actor.userId);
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
