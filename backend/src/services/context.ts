import type { Role } from '@admin/shared';

/** The acting user + request metadata threaded into services for auditing. */
export interface ActorContext {
  userId: string;
  userName: string;
  role: Role;
  ip: string;
}

export const SYSTEM_ACTOR: ActorContext = {
  userId: 'system',
  userName: 'System',
  role: 'admin',
  ip: '0.0.0.0',
};
