import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { isConnectionError, smtpAddress } from './smtpAddress';
import { repos } from '../repositories';

/**
 * Where the SMTP credentials come from.
 *
 * System Settings is the authority: whatever an administrator saves there is
 * what the system sends with, and saving rebuilds the transport immediately —
 * no restart, no server access needed.
 *
 * The environment is only a fallback, for a fresh install whose settings row is
 * still blank. Without it a new deployment would silently stop sending mail
 * until someone happened to open the settings page.
 */
const SETTINGS_TTL_MS = 60_000;
let cachedSmtp: {
  host: string; port: number; secure: boolean; user: string; pass: string; from: string; source: string;
} | null = null;
let cachedAt = 0;

async function resolveSmtp(): Promise<{
  host: string; port: number; secure: boolean; user: string; pass: string; from: string; source: string;
}> {
  // Admin resets the transport itself when settings are saved, so this cache is
  // only a backstop — it keeps the behaviour identical to the other three
  // portals, which have no way to be told and re-read on a timer.
  if (cachedSmtp && Date.now() - cachedAt < SETTINGS_TTL_MS) return cachedSmtp;
  let saved: Awaited<ReturnType<typeof repos.settings.get>> | null = null;
  try {
    saved = await repos.settings.get();
  } catch (err) {
    // A settings read must never be the reason an email cannot be sent.
    logger.warn('Could not read settings for SMTP — using environment', { err });
  }

  const e = saved?.email;
  if (e?.smtpHost && e.smtpUsername) {
    cachedAt = Date.now();
    cachedSmtp = {
      host: e.smtpHost,
      port: e.smtpPort || 587,
      // 465 is implicit TLS; everything else upgrades with STARTTLS.
      secure: (e.smtpPort || 587) === 465,
      user: e.smtpUsername,
      // A blank stored password means "the one already in the environment" —
      // an administrator editing the host should not have to retype it.
      pass: e.smtpPassword || env.email.pass,
      from: e.fromAddress || env.email.from,
      source: 'system settings',
    };
    return cachedSmtp;
  }

  cachedAt = Date.now();
  cachedSmtp = {
    host: env.email.host,
    port: env.email.port || 587,
    secure: env.email.secure,
    user: env.email.user,
    pass: env.email.pass,
    from: env.email.from,
    source: 'environment',
  };
  return cachedSmtp;
}

export interface EmailAttachment {
  filename: string;
  content?: Buffer | string;
  path?: string;
  contentType?: string;
}

export interface SendArgs {
  to: string;
  subject: string;
  html: string;
  text: string;
  cc?: string;
  attachments?: EmailAttachment[];
}
export interface SendResult {
  status: 'sent' | 'failed';
  previewUrl: string | null;
  error: string | null;
  messageId: string | null;
}
export interface EmailProvider {
  send(args: SendArgs): Promise<SendResult>;
  /** Verify SMTP connectivity/auth. Resolves true if the transport is usable. */
  verify(): Promise<boolean>;
  /** Rebuild the transport from current settings on the next send. */
  reset(): void;
}

/**
 * Outside production no mail may reach a real person. Local copies of the
 * portals read the same SMTP settings as the server, so without this a click
 * on a laptop mails a real student. Every message goes to EMAIL_DEV_REDIRECT
 * instead, with the intended recipient kept in the subject; with no redirect
 * set, nothing is sent at all.
 */
function routeOutsideProduction(args: SendArgs): SendArgs | null {
  if (env.isProd) return args;
  const redirect = env.email.devRedirect;
  if (!redirect) {
    logger.warn('Email not sent: outside production and EMAIL_DEV_REDIRECT is unset', { to: args.to });
    return null;
  }
  const intended = [args.to, args.cc].filter(Boolean).join(', ');
  logger.info('Email redirected outside production', { intended, to: redirect });
  return { ...args, to: redirect, cc: undefined, subject: `[DEV → ${intended}] ${args.subject}` };
}

class NodemailerProvider implements EmailProvider {
  private transporter: Transporter | null = null;
  private initializing: Promise<Transporter> | null = null;
  /** From-address of the transport currently built. */
  private from: string = env.email.from;

  /**
   * Drop the cached transport so the next send rebuilds it from the current
   * settings. Called when an administrator saves the email settings — without
   * this the pooled connection would keep using the old credentials until the
   * process restarted, and the save would look like it had no effect.
   */
  reset(): void {
    cachedSmtp = null;
    cachedAt = 0;
    if (this.transporter) {
      try {
        this.transporter.close();
      } catch {
        /* closing a pool that is already gone is not an error worth raising */
      }
    }
    this.transporter = null;
    this.initializing = null;
    logger.info('Email transport reset — will rebuild from current settings');
  }

  private async getTransporter(): Promise<Transporter> {
    if (this.transporter) return this.transporter;
    if (this.initializing) return this.initializing;
    this.initializing = (async () => {
      const smtp = await resolveSmtp();
      this.from = smtp.from;
      if (smtp.host && smtp.user) {
        // Connects by IP when the server's DNS cannot resolve the host (see smtpAddress).
        const addr = await smtpAddress(smtp.host);
        this.transporter = nodemailer.createTransport({
          host: addr.host,
          ...(addr.servername ? { servername: addr.servername, tls: { servername: addr.servername } } : {}),
          port: smtp.port,
          secure: smtp.secure,
          auth: { user: smtp.user, pass: smtp.pass },
          // Reuse SMTP connections + rate-limit for fast multi-recipient sends.
          pool: true,
          maxConnections: env.email.poolMaxConnections,
          maxMessages: env.email.poolMaxMessages,
          rateDelta: env.email.poolRateDelta,
          rateLimit: env.email.poolRateLimit,
        });
        logger.info('Email transport: configured SMTP (pooled)', { host: smtp.host, connectTo: addr.host, via: addr.via, source: smtp.source });
      } else {
        const testAccount = await nodemailer.createTestAccount();
        this.transporter = nodemailer.createTransport({
          host: 'smtp.ethereal.email',
          port: 587,
          secure: false,
          auth: { user: testAccount.user, pass: testAccount.pass },
        });
        logger.info('Email transport: Ethereal test account created', { user: testAccount.user });
      }
      return this.transporter;
    })();
    return this.initializing;
  }

  async send(original: SendArgs): Promise<SendResult> {
    const args = routeOutsideProduction(original);
    if (!args) {
      return { status: 'failed', previewUrl: null, error: 'Not sent: outside production and EMAIL_DEV_REDIRECT is unset', messageId: null };
    }
    try {
      const transporter = await this.getTransporter();
      const info = await transporter.sendMail({
        from: this.from,
        to: args.to,
        cc: args.cc,
        subject: args.subject,
        text: args.text,
        html: args.html,
        attachments: args.attachments,
      });
      const previewUrl = nodemailer.getTestMessageUrl(info) || null;
      return {
        status: 'sent',
        previewUrl: previewUrl ? String(previewUrl) : null,
        error: null,
        messageId: info.messageId ?? null,
      };
    } catch (err) {
      logger.error('Email send failed', { err, to: args.to });
      // A network or DNS failure: rebuild the transport on the next attempt so
      // the address is looked up again (and DNS-over-HTTPS kicks in if needed).
      if (isConnectionError(err)) this.reset();
      return {
        status: 'failed',
        previewUrl: null,
        error: err instanceof Error ? err.message : 'Unknown email error',
        messageId: null,
      };
    }
  }

  /**
   * Verify SMTP connectivity + auth. Used at startup so a misconfigured mailbox
   * surfaces immediately in the logs — but never throws, so the server keeps
   * serving with email gracefully disabled.
   */
  async verify(): Promise<boolean> {
    try {
      const transporter = await this.getTransporter();
      await transporter.verify();
      return true;
    } catch (err) {
      logger.error('Email transport verify failed', { err });
      return false;
    }
  }
}

export const emailProvider: EmailProvider = new NodemailerProvider();
