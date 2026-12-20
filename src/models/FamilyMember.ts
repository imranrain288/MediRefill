import mongoose, { Schema, type Document, type Model } from 'mongoose';
import { decryptField, encryptField } from '@/lib/crypto';

export type FamilyRelation = 'self' | 'parent' | 'child' | 'spouse' | 'grandparent' | 'other';

export interface IFamilyMember extends Document {
  userId: mongoose.Types.ObjectId;
  name: string;
  relation: FamilyRelation;
  /** Encrypted YYYY-MM-DD date of birth (optional) */
  dateOfBirthEncrypted?: string;
  /** Encrypted personal care notes (allergies/reminders for self — never medical advice) */
  notesEncrypted?: string;
  createdAt: Date;
  updatedAt: Date;
  toSafeDTO(): {
    id: string;
    name: string;
    relation: FamilyRelation;
    dateOfBirth: string;
    notes: string;
    createdAt: string;
  };
}

const FamilyMemberSchema = new Schema<IFamilyMember>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    relation: {
      type: String,
      enum: ['self', 'parent', 'child', 'spouse', 'grandparent', 'other'],
      required: true,
    },
    dateOfBirthEncrypted: {
      type: String,
      set: (v: string) => (v ? encryptField(v) : ''),
    },
    notesEncrypted: {
      type: String,
      set: (v: string) => (v ? encryptField(v) : ''),
    },
  },
  { timestamps: true }
);

FamilyMemberSchema.index({ userId: 1, createdAt: 1 });

FamilyMemberSchema.methods.toSafeDTO = function toSafeDTO() {
  return {
    id: this._id.toString(),
    name: this.name,
    relation: this.relation,
    dateOfBirth: decryptField(this.dateOfBirthEncrypted),
    notes: decryptField(this.notesEncrypted),
    createdAt: this.createdAt.toISOString(),
  };
};

export const FamilyMember: Model<IFamilyMember> =
  mongoose.models.FamilyMember || mongoose.model<IFamilyMember>('FamilyMember', FamilyMemberSchema);
