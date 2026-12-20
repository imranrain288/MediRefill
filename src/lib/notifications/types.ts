import type { NotificationChannelType } from '@/models/User';
import type { NotificationCategory } from '@/models/NotificationLog';

export interface NotificationPayload {
  to: string; // email address or phone number depending on channel
  subject: string;
  textBody: string;
  htmlBody?: string;
  locale: 'en' | 'ne';
  category: NotificationCategory;
  idempotencyKey: string;
  recipientUserId?: string;
  pharmacyId?: string;
}

export interface NotificationSendResult {
  status: 'sent' | 'failed' | 'stubbed';
  providerName: string;
  providerMessageId?: string;
  errorSummary?: string;
}

/**
 * Provider-agnostic notification channel interface.
 * Implement this interface to plug in Sparrow SMS, Viber Business, WhatsApp Cloud API,
 * AWS SES, Resend, or FCM without touching the reminder engine.
 */
export interface INotificationProvider {
  readonly channel: NotificationChannelType;
  readonly providerName: string;
  send(payload: NotificationPayload): Promise<NotificationSendResult>;
}
