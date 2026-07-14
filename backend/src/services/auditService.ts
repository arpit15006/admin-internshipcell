import type { AuditAction, AuditLog } from '@admin/shared';
import { repos } from '../repositories';
import { auditLogger } from '../config/logger';
import { makeId, nowIso } from '../utils/ids';
import type { ActorContext } from './context';

interface RecordParams {
  actor: ActorContext;
  action: AuditAction;
  entity: string;
  entityId: string;
  previousValue?: unknown;
  newValue?: unknown;
}

/** Append an immutable audit entry to both audit.log and auditLogs.json. */
export async function recordAudit(params: RecordParams): Promise<void> {
  const entry: AuditLog = {
    id: makeId('aud'),
    action: params.action,
    userId: params.actor.userId,
    userName: params.actor.userName,
    role: params.actor.role,
    entity: params.entity,
    entityId: params.entityId,
    previousValue: params.previousValue ?? null,
    newValue: params.newValue ?? null,
    ip: params.actor.ip,
    timestamp: nowIso(),
  };
  await repos.audit.append(entry);
  auditLogger.info('audit', entry);
}
