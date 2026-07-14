import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env';
import { logger } from '../config/logger';

export interface SendArgs {
  to: string;
  subject: string;
  html: string;
  text: string;
}
export interface SendResult {
  status: 'sent' | 'failed';
  previewUrl: string | null;
  error: string | null;
}
export interface EmailProvider {
  send(args: SendArgs): Promise<SendResult>;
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
          secure: env.email.port === 465,
          auth: { user: env.email.user, pass: env.email.pass },
        });
        logger.info('Email transport: configured SMTP', { host: env.email.host });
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
        subject: args.subject,
        text: args.text,
        html: args.html,
      });
      const previewUrl = nodemailer.getTestMessageUrl(info) || null;
      return { status: 'sent', previewUrl: previewUrl ? String(previewUrl) : null, error: null };
    } catch (err) {
      logger.error('Email send failed', { err, to: args.to });
      return {
        status: 'failed',
        previewUrl: null,
        error: err instanceof Error ? err.message : 'Unknown email error',
      };
    }
  }
}

export const emailProvider: EmailProvider = new NodemailerProvider();
