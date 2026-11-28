import { env } from '../config';
import { logger } from './logger';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

/** Development/test mailer: logs the message instead of delivering it. */
export class ConsoleMailer implements Mailer {
  readonly sent: MailMessage[] = [];

  constructor(private readonly from: string = env.MAIL_FROM) {}

  async send(message: MailMessage): Promise<void> {
    this.sent.push(message);
    logger.info({ mail: { from: this.from, to: message.to, subject: message.subject } }, `[mail]\n${message.text}`);
  }
}

let current: Mailer = new ConsoleMailer();

/** Indirection so a real transport (SMTP, SES, ...) can be installed at startup or in tests. */
export const mailer: Mailer = {
  send: (message) => current.send(message),
};

export function setMailer(impl: Mailer): void {
  current = impl;
}

export function passwordResetEmail(name: string, resetUrl: string, ttlMinutes: number): Omit<MailMessage, 'to'> {
  return {
    subject: 'Reset your EstateHub password',
    text: [
      `Hi ${name},`,
      '',
      'We received a request to reset your EstateHub password.',
      `Use the link below within ${ttlMinutes} minutes to choose a new one:`,
      '',
      resetUrl,
      '',
      'If you did not request this, you can safely ignore this email.',
    ].join('\n'),
    html: `<p>Hi ${escapeHtml(name)},</p><p>We received a request to reset your EstateHub password.</p><p><a href="${escapeHtml(resetUrl)}">Choose a new password</a> (link valid for ${ttlMinutes} minutes).</p><p>If you did not request this, you can ignore this email.</p>`,
  };
}

export function welcomeEmail(name: string): Omit<MailMessage, 'to'> {
  return {
    subject: 'Welcome to EstateHub',
    text: `Hi ${name},\n\nYour EstateHub account is ready. Start exploring listings at ${env.CLIENT_URL}.\n`,
  };
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
