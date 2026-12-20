import mongoose, { Schema, type Document, type Model } from 'mongoose';
import type { NotificationChannelType } from './User';

export type NotificationCategory =
  | 'refill_reminder'
  | 'daily_dose'
  | 'pharmacy_digest'
  | 'stock_available';

export type NotificationDeliveryStatus = 'queued' | 'sent' | 'failed' | 'stubbed';

export interface INotificationLog extends Document {
  recipientUserId?: mongoose.Types.ObjectId;
  pharmacyId?: mongoose.Types.ObjectId;
  category: NotificationCategory;
  channel: NotificationChannelType;
  status: NotificationDeliveryStatus;
  idempotencyKey: string;
  providerName: string;
  providerMessageId?: string;
  attempts: number;
  /** Strictly non-PHI error code/summary (never contains medicine names or message body) */
  errorSummary?: string;
  sentAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const NotificationLogSchema = new Schema<INotificationLog>(
  {
    recipientUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    pharmacyId: {
      type: Schema.Types.ObjectId,
      ref: 'Pharmacy',
      index: true,
    },
    category: {
      type: String,
      enum: ['refill_reminder', 'daily_dose', 'pharmacy_digest', 'stock_available'],
      required: true,
    },
    channel: {
      type: String,
      enum: ['email', 'sms', 'viber', 'whatsapp'],
      required: true,
    },
    status: {
      type: String,
      enum: ['queued', 'sent', 'failed', 'stubbed'],
      required: true,
    },
    idempotencyKey: {
      type: String,
      required: true,
      index: true,
    },
    providerName: {
      type: String,
      required: true,
    },
    providerMessageId: {
      type: String,
    },
    attempts: {
      type: Number,
      default: 1,
    },
    errorSummary: {
      type: String,
      maxlength: 200,
    },
    sentAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

NotificationLogSchema.index({ createdAt: -1 });
NotificationLogSchema.index({ category: 1, status: 1, createdAt: -1 });

export const NotificationLog: Model<INotificationLog> =
  mongoose.models.NotificationLog ||
  mongoose.model<INotificationLog>('NotificationLog', NotificationLogSchema);
