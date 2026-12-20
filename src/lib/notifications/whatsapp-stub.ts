import type { INotificationProvider, NotificationPayload, NotificationSendResult } from './types';
import { logger } from '@/lib/logger';

/**
 * Phase 2 Stub: WhatsApp Business Cloud API template messaging.
 */
export class WhatsAppStubProvider implements INotificationProvider {
  readonly channel = 'whatsapp' as const;
  readonly providerName = 'whatsapp-cloud-stub';

  async send(payload: NotificationPayload): Promise<NotificationSendResult> {
    logger.info('notification.whatsapp.stubbed', {
      category: payload.category,
      idempotencyKey: payload.idempotencyKey,
    });
    return {
      status: 'stubbed',
      providerName: this.providerName,
      providerMessageId: `wa-stub-${Date.now()}`,
    };
  }
}
