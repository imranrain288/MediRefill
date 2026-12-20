import mongoose, { Schema, type Document, type Model } from 'mongoose';
import type { NotificationChannelType } from './User';

export type ReminderType = 'refill_lead' | 'daily_dose';
export type ReminderStatus = 'pending' | 'sent' | 'failed' | 'skipped';

export interface IReminder extends Document {
  userId: mongoose.Types.ObjectId;
  patientMedicineId: mongoose.Types.ObjectId;
  type: ReminderType;
  leadDays?: number;
  channel: NotificationChannelType;
  scheduledFor: Date;
  /** Unique dedup key: e.g. refill:<medId>:lead7:<nextRefillDateKey>:<channel> */
  idempotencyKey: string;
  status: ReminderStatus;
  attempts: number;
  maxAttempts: number;
  nextRetryAt?: Date;
  sentAt?: Date;
  lastErrorCode?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ReminderSchema = new Schema<IReminder>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    patientMedicineId: {
      type: Schema.Types.ObjectId,
      ref: 'PatientMedicine',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ['refill_lead', 'daily_dose'],
      required: true,
    },
    leadDays: {
      type: Number,
    },
    channel: {
      type: String,
      enum: ['email', 'sms', 'viber', 'whatsapp'],
      required: true,
    },
    scheduledFor: {
      type: Date,
      required: true,
    },
    idempotencyKey: {
      type: String,
      required: true,
      unique: true,
    },
    status: {
      type: String,
      enum: ['pending', 'sent', 'failed', 'skipped'],
      default: 'pending',
      required: true,
    },
    attempts: {
      type: Number,
      default: 0,
    },
    maxAttempts: {
      type: Number,
      default: 3,
    },
    nextRetryAt: {
      type: Date,
    },
    sentAt: {
      type: Date,
    },
    lastErrorCode: {
      type: String,
      maxlength: 120,
    },
  },
  { timestamps: true }
);

ReminderSchema.index({ status: 1, nextRetryAt: 1 });
ReminderSchema.index({ userId: 1, scheduledFor: -1 });

export const Reminder: Model<IReminder> =
  mongoose.models.Reminder || mongoose.model<IReminder>('Reminder', ReminderSchema);
