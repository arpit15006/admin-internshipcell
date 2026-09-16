/**
 * Shared mailer: the single entry point for all lifecycle emails.
 *
 * - Renders a branded template from the registry
 * - Sends via the Nodemailer provider with automatic retry (up to 3 attempts)
 * - Persists an EmailLog (recipient, subject, template, status, provider,
 *   messageId, sentAt, error, retryCount) to the shared `emailLogs` collection
 * - NEVER throws — a delivery failure is logged, never propagated, so it can
 *   never roll back the business action that triggered it.
 */
import type { EmailLog, EmailTemplate } from '@admin/shared';
import { repos } from '../repositories';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { makeId, nowIso } from '../utils/ids';
import { emailProvider, type SendArgs, type SendResult, type EmailAttachment } from './provider';
import { renderLifecycleTemplate, type TemplateData } from './templates/registry';

const MAX_ATTEMPTS = 3;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface SendOutcome extends SendResult {
  retryCount: number;
}

/**
 * Send with automatic retry. Returns the final result plus how many retries
 * were consumed (0 = succeeded first try). Never throws.
 */
export async function sendWithRetry(args: SendArgs, maxAttempts = MAX_ATTEMPTS): Promise<SendOutcome> {
  let last: SendResult = { status: 'failed', previewUrl: null, error: 'not attempted', messageId: null };
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    last = await emailProvider.send(args);
    if (last.status === 'sent') {
      return { ...last, retryCount: attempt - 1 };
    }
    if (attempt < maxAttempts) {
      logger.warn('Email send attempt failed, retrying', { attempt, to: args.to, error: last.error });
      await sleep(attempt * 500);
    }
  }
  return { ...last, retryCount: maxAttempts - 1 };
}

export interface SendTemplateOptions {
  to: string;
  toName?: string;
  template: EmailTemplate;
  data?: TemplateData;
  attachments?: EmailAttachment[];
  cc?: string;
  applicationId?: string;
  actor?: { userId?: string; userName?: string };
  subjectOverride?: string;
}

/**
 * Render + send + log a lifecycle template email. Best-effort: returns the
 * persisted EmailLog (status 'sent' | 'failed') and never throws.
 */
export async function sendTemplateEmail(opts: SendTemplateOptions): Promise<EmailLog> {
  const rendered = renderLifecycleTemplate(opts.template, opts.data ?? {});
  const subject = opts.subjectOverride || rendered?.subject || opts.template;
  const html = rendered?.html ?? `<p>${subject}</p>`;
  const text = rendered?.text ?? subject;

  let outcome: SendOutcome;
  try {
    outcome = await sendWithRetry({
      to: opts.to,
      cc: opts.cc,
      subject,
      html,
      text,
      attachments: opts.attachments,
    });
  } catch (err) {
    // sendWithRetry already swallows provider errors; this is a final safety net.
    outcome = {
      status: 'failed',
      previewUrl: null,
      error: err instanceof Error ? err.message : 'Unknown email error',
      messageId: null,
      retryCount: MAX_ATTEMPTS - 1,
    };
  }

  // The rendered body is retained for the admin preview, but a transmitted
  // credential must never remain recoverable in the database. account_created
  // and password_reset embed the plaintext temporary password, and this
  // collection has no expiry — so redact before it is stored, not after.
  const secret = opts.data?.tempPassword;
  const storedHtml = secret ? html.split(String(secret)).join('[REDACTED]') : html;

  const log: EmailLog = {
    id: makeId('eml'),
    recipient: opts.to,
    recipientName: opts.toName ?? '',
    template: opts.template,
    subject,
    html: storedHtml,
    sentBy: opts.actor?.userId ?? 'system',
    sentByName: opts.actor?.userName ?? 'System',
    sentAt: nowIso(),
    deliveryStatus: outcome.status,
    previewUrl: outcome.previewUrl,
    error: outcome.error,
    provider: env.email.provider,
    messageId: outcome.messageId,
    retryCount: outcome.retryCount,
  };

  try {
    // `applicationId` is persisted for parity with the TEC email service (the
    // shared `emailLogs` collection carries it); admin never scopes its own
    // lifecycle emails to an application, so it is always the empty string.
    await repos.emails.append({ ...log, applicationId: '' } as EmailLog);
  } catch (err) {
    logger.error('Email log append failed', { err, template: opts.template, to: opts.to });
  }

  if (outcome.status === 'sent') {
    logger.info('Email sent', { template: opts.template, to: opts.to, retryCount: outcome.retryCount });
  } else {
    logger.error('Email delivery failed after retries', { template: opts.template, to: opts.to, error: outcome.error });
  }

  return log;
}

/** Startup connectivity check — logs status, never throws. */
export async function verifyEmailTransport(): Promise<boolean> {
  const ok = await emailProvider.verify();
  if (ok) {
    logger.info('Email transport verified', { provider: env.email.provider, from: env.email.from });
  } else {
    logger.warn('Email transport verification failed — email sending is disabled until fixed', {
      provider: env.email.provider,
    });
  }
  return ok;
}
