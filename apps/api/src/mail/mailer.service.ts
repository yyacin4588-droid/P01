import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env.js';
import {
  normalizeMailLocale,
  renderPasswordResetEmail,
  renderVerificationEmail,
  type MailLocale,
} from './mail-templates.js';

export type MailKind = 'verification' | 'password-reset';

export interface OutboxMessage {
  readonly kind: MailKind;
  readonly to: string;
  readonly from: string;
  readonly subject: string;
  readonly text: string;
  readonly html: string;
  readonly url: string;
  readonly locale: MailLocale;
  readonly sentAt: string;
}

export interface MailRecipient {
  readonly to: string;
  readonly name: string;
  readonly url: string;
  readonly locale?: string | null;
}

@Injectable()
export class MailerService implements OnModuleDestroy {
  private readonly logger = new Logger(MailerService.name);
  private readonly outbox: OutboxMessage[] = [];
  private transporter: Transporter | null = null;

  get driver(): 'smtp' | 'memory' {
    return env.mail.driver;
  }

  getOutbox(): readonly OutboxMessage[] {
    return [...this.outbox];
  }

  clearOutbox(): void {
    this.outbox.length = 0;
  }

  async sendVerificationEmail(input: MailRecipient): Promise<void> {
    const locale = normalizeMailLocale(input.locale);
    const template = renderVerificationEmail(locale, { name: input.name, url: input.url });
    await this.deliver({
      kind: 'verification',
      to: input.to,
      from: env.mail.from,
      subject: template.subject,
      text: template.text,
      html: template.html,
      url: input.url,
      locale,
    });
  }

  async sendPasswordResetEmail(input: MailRecipient): Promise<void> {
    const locale = normalizeMailLocale(input.locale);
    const template = renderPasswordResetEmail(locale, { name: input.name, url: input.url });
    await this.deliver({
      kind: 'password-reset',
      to: input.to,
      from: env.mail.from,
      subject: template.subject,
      text: template.text,
      html: template.html,
      url: input.url,
      locale,
    });
  }

  private async deliver(message: Omit<OutboxMessage, 'sentAt'>): Promise<void> {
    const record: OutboxMessage = { ...message, sentAt: new Date().toISOString() };
    if (env.mail.driver === 'memory') {
      this.outbox.push(record);
      return;
    }

    await this.getTransporter().sendMail({
      from: record.from,
      to: record.to,
      subject: record.subject,
      text: record.text,
      html: record.html,
    });
  }

  private getTransporter(): Transporter {
    if (!this.transporter) {
      this.transporter = nodemailer.createTransport({
        host: env.mail.host,
        port: env.mail.port,
        secure: env.mail.secure,
        auth: {
          user: env.mail.user,
          pass: env.mail.password,
        },
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
      });
    }
    return this.transporter;
  }

  onModuleDestroy(): void {
    if (this.transporter) {
      this.transporter.close();
      this.transporter = null;
      this.logger.debug('SMTP transport closed');
    }
  }
}
