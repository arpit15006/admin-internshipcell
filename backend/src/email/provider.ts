import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env';
import { logger } from '../config/logger';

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
}

class NodemailerProvider implements EmailProvider {
  private transporter: Transporter | null = null;
  private initializing: Promise<Transporter> | null = null;

  private async getTransporter(): Promise<Transporter> {
    if (this.transporter) return this.transporter;
    if (this.initializing) return this.initializing;
    this.initializing = (async () => {
      if (env.email.host && env.email.user) {
        this.transporter = nodemailer.createTransport({
          host: env.email.host,
          port: env.email.port || 587,
          secure: env.email.secure,
          auth: { user: env.email.user, pass: env.email.pass },
          // Reuse SMTP connections + rate-limit for fast multi-recipient sends.
          pool: true,
          maxConnections: env.email.poolMaxConnections,
          maxMessages: env.email.poolMaxMessages,
          rateDelta: env.email.poolRateDelta,
          rateLimit: env.email.poolRateLimit,
        });
        logger.info('Email transport: configured SMTP (pooled)', { host: env.email.host });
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

  async send(args: SendArgs): Promise<SendResult> {
    try {
      const transporter = await this.getTransporter();
      const info = await transporter.sendMail({
        from: env.email.from,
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
