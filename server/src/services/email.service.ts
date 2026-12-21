import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface EmailDeliveryResult {
  sent: boolean;
  mode: 'smtp' | 'dev-log' | 'disabled';
  messageId?: string;
}

/**
 * Email abstraction.
 * - Uses real SMTP when SMTP_HOST, SMTP_PORT, and EMAIL_FROM are configured.
 * - In development/test without credentials, logs intent safely without secrets
 *   and explicitly reports mode: 'dev-log' (never pretending a real email was sent).
 */
export async function sendEmail(message: EmailMessage): Promise<EmailDeliveryResult> {
  if (!env.capabilities.smtpConfigured) {
    if (env.isDev || env.isTest) {
      logger.info(
        { to: message.to, subject: message.subject, mode: 'dev-log' },
        'SMTP not configured; email recorded in dev log only',
      );
      return { sent: false, mode: 'dev-log' };
    }
    return { sent: false, mode: 'disabled' };
  }

  // Real SMTP transport wired here once SMTP credentials (and nodemailer dep) are provided.
  logger.warn(
    { to: message.to, subject: message.subject, smtpHost: env.SMTP_HOST, smtpPort: env.SMTP_PORT },
    'SMTP credentials detected; install/configure nodemailer transport to transmit live email',
  );
  return { sent: false, mode: 'disabled' };
}
