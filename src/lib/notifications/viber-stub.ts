import type { INotificationProvider, NotificationPayload, NotificationSendResult } from './types';
import { logger } from '@/lib/logger';

/**
 * Phase 2 Stub: Viber Business Messages (popular across Nepal for family alerts).
 */
export class ViberStubProvider implements INotificationProvider {
  readonly channel = 'viber' as const;
  readonly providerName = 'viber-business-stub';

  async send(payload: NotificationPayload): Promise<NotificationSendResult> {
    logger.info('notification.viber.stubbed', {
      category: payload.category,
      idempotencyKey: payload.idempotencyKey,
    });
    return {
      status: 'stubbed',
      providerName: this.providerName,
      providerMessageId: `viber-stub-${Date.now()}`,
    };
  }
}
