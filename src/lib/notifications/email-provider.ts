import nodemailer from 'nodemailer';
import type { INotificationProvider, NotificationPayload, NotificationSendResult } from './types';
import { logger } from '@/lib/logger';

export class EmailNotificationProvider implements INotificationProvider {
  readonly channel = 'email' as const;
  readonly providerName = 'smtp-nodemailer';

  async send(payload: NotificationPayload): Promise<NotificationSendResult> {
    const host = process.env.SMTP_HOST;
    const port = Number(process.env.SMTP_PORT || 587);
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    const from = process.env.EMAIL_FROM || 'MediRefill Nepal <no-reply@medirefill.com.np>';

    // Graceful dry-run mode when SMTP credentials are not configured in local dev
    if (!host || !user || !pass) {
      logger.info('notification.email.dry_run', {
        category: payload.category,
        idempotencyKey: payload.idempotencyKey,
        locale: payload.locale,
      });
      return {
        status: 'stubbed',
        providerName: 'smtp-dry-run',
        providerMessageId: `dryrun-${Date.now()}`,
      };
    }

    try {
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure: process.env.SMTP_SECURE === 'true' || port === 465,
        auth: { user, pass },
      });

      const info = await transporter.sendMail({
        from,
        to: payload.to,
        subject: payload.subject,
        text: payload.textBody,
        html: payload.htmlBody,
      });

      return {
        status: 'sent',
        providerName: this.providerName,
        providerMessageId: info.messageId,
      };
    } catch (err) {
      const code = err instanceof Error ? err.name : 'SMTP_ERROR';
      logger.error('notification.email.failed', {
        category: payload.category,
        idempotencyKey: payload.idempotencyKey,
        errorCode: code,
      });
      return {
        status: 'failed',
        providerName: this.providerName,
        errorSummary: code,
      };
    }
  }
}
