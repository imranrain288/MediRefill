import mongoose, { Schema, type Document, type Model } from 'mongoose';
import { decryptField, encryptField } from '@/lib/crypto';
import type { NotificationChannelType } from './User';

export interface IPatientMedicine extends Document {
  userId: mongoose.Types.ObjectId;
  familyMemberId?: mongoose.Types.ObjectId;
  catalogId?: mongoose.Types.ObjectId;
  /** Sensitive medicine fields encrypted at rest (AES-256-GCM) */
  brandNameEncrypted: string;
  genericNameEncrypted: string;
  strength: string;
  unit: string;
  dosageScheduleEncrypted: string;
  dailyDose: number;
  quantityPerPack: number;
  dateStarted: Date;
  quantityOnHand: number;
  lastStockUpdateAt: Date;
  nextRefillDate: Date;
  reminderLeadDays: number[];
  reminderChannels: NotificationChannelType[];
  dailyDoseReminderEnabled: boolean;
  dailyDoseReminderTimes: string[]; // HH:mm in Asia/Kathmandu
  notesEncrypted?: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
  toDecryptedDTO(): {
    id: string;
    familyMemberId: string | null;
    catalogId: string | null;
    brandName: string;
    genericName: string;
    strength: string;
    unit: string;
    dosageSchedule: string;
    dailyDose: number;
    quantityPerPack: number;
    dateStarted: string;
    quantityOnHand: number;
    lastStockUpdateAt: string;
    nextRefillDate: string;
    reminderLeadDays: number[];
    reminderChannels: NotificationChannelType[];
    dailyDoseReminderEnabled: boolean;
    dailyDoseReminderTimes: string[];
    notes: string;
    active: boolean;
  };
}

const PatientMedicineSchema = new Schema<IPatientMedicine>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    familyMemberId: {
      type: Schema.Types.ObjectId,
      ref: 'FamilyMember',
      index: true,
    },
    catalogId: {
      type: Schema.Types.ObjectId,
      ref: 'MedicineCatalog',
    },
    brandNameEncrypted: {
      type: String,
      required: true,
      set: (v: string) => encryptField(v),
    },
    genericNameEncrypted: {
      type: String,
      required: true,
      set: (v: string) => encryptField(v),
    },
    strength: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    unit: {
      type: String,
      default: 'tablets',
      trim: true,
      maxlength: 30,
    },
    dosageScheduleEncrypted: {
      type: String,
      required: true,
      set: (v: string) => encryptField(v),
    },
    dailyDose: {
      type: Number,
      required: true,
      min: 0.05,
      max: 100,
    },
    quantityPerPack: {
      type: Number,
      required: true,
      min: 1,
      max: 2000,
    },
    dateStarted: {
      type: Date,
      required: true,
    },
    quantityOnHand: {
      type: Number,
      required: true,
      min: 0,
      max: 10000,
    },
    lastStockUpdateAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    nextRefillDate: {
      type: Date,
      required: true,
      index: true,
    },
    reminderLeadDays: {
      type: [Number],
      default: [7, 2],
    },
    reminderChannels: {
      type: [String],
      enum: ['email', 'sms', 'viber', 'whatsapp'],
      default: ['email'],
    },
    dailyDoseReminderEnabled: {
      type: Boolean,
      default: false,
    },
    dailyDoseReminderTimes: {
      type: [String],
      default: ['08:00'],
    },
    notesEncrypted: {
      type: String,
      set: (v: string) => (v ? encryptField(v) : ''),
    },
    active: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

// Fast patient dashboard and cron reminder lookups
PatientMedicineSchema.index({ userId: 1, active: 1, nextRefillDate: 1 });
PatientMedicineSchema.index({ active: 1, nextRefillDate: 1 });
PatientMedicineSchema.index({ active: 1, dailyDoseReminderEnabled: 1 });

PatientMedicineSchema.methods.toDecryptedDTO = function toDecryptedDTO() {
  return {
    id: this._id.toString(),
    familyMemberId: this.familyMemberId ? this.familyMemberId.toString() : null,
    catalogId: this.catalogId ? this.catalogId.toString() : null,
    brandName: decryptField(this.brandNameEncrypted),
    genericName: decryptField(this.genericNameEncrypted),
    strength: this.strength,
    unit: this.unit,
    dosageSchedule: decryptField(this.dosageScheduleEncrypted),
    dailyDose: this.dailyDose,
    quantityPerPack: this.quantityPerPack,
    dateStarted: this.dateStarted.toISOString(),
    quantityOnHand: this.quantityOnHand,
    lastStockUpdateAt: this.lastStockUpdateAt.toISOString(),
    nextRefillDate: this.nextRefillDate.toISOString(),
    reminderLeadDays: this.reminderLeadDays,
    reminderChannels: this.reminderChannels,
    dailyDoseReminderEnabled: this.dailyDoseReminderEnabled,
    dailyDoseReminderTimes: this.dailyDoseReminderTimes,
    notes: decryptField(this.notesEncrypted),
    active: this.active,
  };
};

export const PatientMedicine: Model<IPatientMedicine> =
  mongoose.models.PatientMedicine ||
  mongoose.model<IPatientMedicine>('PatientMedicine', PatientMedicineSchema);
