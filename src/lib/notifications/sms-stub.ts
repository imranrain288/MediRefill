import type { INotificationProvider, NotificationPayload, NotificationSendResult } from './types';
import { logger } from '@/lib/logger';

/**
 * Phase 2 Stub: Nepal SMS provider (e.g. Sparrow SMS / Aakash SMS).
 * Swap implementation with HTTP POST to https://api.sparrowsms.com/v2/sms/ once
 * SPARROW_SMS_TOKEN is provisioned.
 */
export class SmsStubProvider implements INotificationProvider {
  readonly channel = 'sms' as const;
  readonly providerName = 'nepal-sms-stub';

  async send(payload: NotificationPayload): Promise<NotificationSendResult> {
    logger.info('notification.sms.stubbed', {
      category: payload.category,
      idempotencyKey: payload.idempotencyKey,
    });
    return {
      status: 'stubbed',
      providerName: this.providerName,
      providerMessageId: `sms-stub-${Date.now()}`,
    };
  }
}
