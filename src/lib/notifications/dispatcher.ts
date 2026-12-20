import type { NotificationChannelType } from '@/models/User';
import { NotificationLog } from '@/models/NotificationLog';
import type { INotificationProvider, NotificationPayload, NotificationSendResult } from './types';
import { EmailNotificationProvider } from './email-provider';
import { SmsStubProvider } from './sms-stub';
import { ViberStubProvider } from './viber-stub';
import { WhatsAppStubProvider } from './whatsapp-stub';

const registry: Record<NotificationChannelType, INotificationProvider> = {
  email: new EmailNotificationProvider(),
  sms: new SmsStubProvider(),
  viber: new ViberStubProvider(),
  whatsapp: new WhatsAppStubProvider(),
};

/**
 * Dispatches a notification through the requested provider and records a PHI-free
 * NotificationLog entry for auditability and retry observability.
 */
export async function dispatchNotification(
  channel: NotificationChannelType,
  payload: NotificationPayload,
  attemptNumber = 1
): Promise<NotificationSendResult> {
  const provider = registry[channel];
  const result = await provider.send(payload);

  await NotificationLog.create({
    recipientUserId: payload.recipientUserId,
    pharmacyId: payload.pharmacyId,
    category: payload.category,
    channel,
    status: result.status,
    idempotencyKey: payload.idempotencyKey,
    providerName: result.providerName,
    providerMessageId: result.providerMessageId,
    attempts: attemptNumber,
    errorSummary: result.errorSummary,
    sentAt: result.status === 'sent' || result.status === 'stubbed' ? new Date() : undefined,
  });

  return result;
}
