import type { EmailLog, EmailQuery } from '@admin/shared';
import { repos } from '../repositories';
import { emailProvider } from '../email/provider';
import { makeId, nowIso } from '../utils/ids';
import { NotFoundError, ValidationError } from '../utils/errors';
import { recordAudit } from './auditService';
import { notify } from './notificationService';
import type { ActorContext } from './context';

export async function listEmails(query: EmailQuery) {
  return repos.emails.list(query);
}

export async function getEmail(id: string): Promise<EmailLog> {
  const log = await repos.emails.findById(id);
  if (!log) throw new NotFoundError('Email');
  return log;
}

/** Resend an existing email (re-dispatches the stored HTML, logs a new entry). */
export async function resendEmail(actor: ActorContext, id: string): Promise<EmailLog> {
  const original = await repos.emails.findById(id);
  if (!original) throw new NotFoundError('Email');

  // Credential mails cannot be resent: the stored body is redacted (see
  // email/mailer.ts), so a resend would deliver "[REDACTED]" to the user and
  // write a second copy of a now-meaningless record. Issue a fresh password
  // through the reset flow instead.
  if (original.template === 'account_created' || original.template === 'password_reset') {
    throw new ValidationError(
      'Credential emails cannot be resent. Use Reset Password to issue a new one.',
    );
  }

  const result = await emailProvider.send({
    to: original.recipient,
    subject: original.subject,
    html: original.html,
    text: original.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
  });

  const log: EmailLog = {
    id: makeId('eml'),
    recipient: original.recipient,
    recipientName: original.recipientName,
    template: original.template,
    subject: original.subject,
    html: original.html,
    sentBy: actor.userId,
    sentByName: actor.userName,
    sentAt: nowIso(),
    deliveryStatus: result.status,
    previewUrl: result.previewUrl,
    error: result.error,
  };
  await repos.emails.append(log);
  await recordAudit({
    actor,
    action: 'EMAIL_RESENT',
    entity: 'email',
    entityId: log.id,
    newValue: { recipient: log.recipient, deliveryStatus: log.deliveryStatus },
  });
  await notify({
    title: 'Email resent',
    message: `${original.subject} resent to ${original.recipientName}.`,
    type: 'email',
    link: '/emails',
  });
  return log;
}
