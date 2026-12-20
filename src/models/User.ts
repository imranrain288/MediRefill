import mongoose, { Schema, type Document, type Model } from 'mongoose';

export type UserRole = 'patient' | 'pharmacy_owner' | 'pharmacy_staff' | 'admin';
export type NotificationChannelType = 'email' | 'sms' | 'viber' | 'whatsapp';

export interface IUser extends Document {
  email: string;
  passwordHash: string;
  fullName: string;
  phone?: string;
  role: UserRole;
  pharmacyId?: mongoose.Types.ObjectId;
  preferredLocale: 'en' | 'ne';
  preferredCalendar: 'AD' | 'BS';
  notificationChannels: NotificationChannelType[];
  consent: {
    accepted: boolean;
    acceptedAt?: Date;
    version: string;
  };
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 25,
    },
    role: {
      type: String,
      enum: ['patient', 'pharmacy_owner', 'pharmacy_staff', 'admin'],
      default: 'patient',
      required: true,
      index: true,
    },
    pharmacyId: {
      type: Schema.Types.ObjectId,
      ref: 'Pharmacy',
      index: true,
    },
    preferredLocale: {
      type: String,
      enum: ['en', 'ne'],
      default: 'en',
    },
    preferredCalendar: {
      type: String,
      enum: ['AD', 'BS'],
      default: 'AD',
    },
    notificationChannels: {
      type: [String],
      enum: ['email', 'sms', 'viber', 'whatsapp'],
      default: ['email'],
    },
    consent: {
      accepted: { type: Boolean, required: true, default: false },
      acceptedAt: { type: Date },
      version: { type: String, default: '2026-01' },
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

export const User: Model<IUser> = mongoose.models.User || mongoose.model<IUser>('User', UserSchema);
