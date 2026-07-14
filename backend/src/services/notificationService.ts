import type { Notification, NotificationType } from '@admin/shared';
import { repos } from '../repositories';
import { makeId, nowIso } from '../utils/ids';
import { logger } from '../config/logger';

interface NotifyParams {
  title: string;
  message: string;
  type: NotificationType;
  entityId?: string | null;
  link?: string | null;
}

/** Create a notification (best-effort — never breaks the primary action). */
export async function notify(params: NotifyParams): Promise<void> {
  try {
    const entry: Notification = {
      id: makeId('notif'),
      title: params.title,
      message: params.message,
      type: params.type,
      entityId: params.entityId ?? null,
      link: params.link ?? null,
      read: false,
      createdAt: nowIso(),
    };
    await repos.notifications.add(entry);
  } catch (err) {
    logger.error('notify failed', { err });
  }
}
