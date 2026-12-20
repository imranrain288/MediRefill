import mongoose, { Schema, type Document, type Model } from 'mongoose';
import { decryptField, encryptField } from '@/lib/crypto';

export interface IRefillEvent extends Document {
  userId: mongoose.Types.ObjectId;
  patientMedicineId: mongoose.Types.ObjectId;
  familyMemberId?: mongoose.Types.ObjectId;
  refilledAt: Date;
  quantityAdded: number;
  previousQuantityOnHand: number;
  newQuantityOnHand: number;
  notesEncrypted?: string;
  createdAt: Date;
  toSafeDTO(): {
    id: string;
    patientMedicineId: string;
    familyMemberId: string | null;
    refilledAt: string;
    quantityAdded: number;
    previousQuantityOnHand: number;
    newQuantityOnHand: number;
    notes: string;
  };
}

const RefillEventSchema = new Schema<IRefillEvent>(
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
    familyMemberId: {
      type: Schema.Types.ObjectId,
      ref: 'FamilyMember',
    },
    refilledAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    quantityAdded: {
      type: Number,
      required: true,
      min: 0.5,
    },
    previousQuantityOnHand: {
      type: Number,
      required: true,
      min: 0,
    },
    newQuantityOnHand: {
      type: Number,
      required: true,
      min: 0,
    },
    notesEncrypted: {
      type: String,
      set: (v: string) => (v ? encryptField(v) : ''),
    },
  },
  { timestamps: true }
);

RefillEventSchema.index({ userId: 1, refilledAt: -1 });

RefillEventSchema.methods.toSafeDTO = function toSafeDTO() {
  return {
    id: this._id.toString(),
    patientMedicineId: this.patientMedicineId.toString(),
    familyMemberId: this.familyMemberId ? this.familyMemberId.toString() : null,
    refilledAt: this.refilledAt.toISOString(),
    quantityAdded: this.quantityAdded,
    previousQuantityOnHand: this.previousQuantityOnHand,
    newQuantityOnHand: this.newQuantityOnHand,
    notes: decryptField(this.notesEncrypted),
  };
};

export const RefillEvent: Model<IRefillEvent> =
  mongoose.models.RefillEvent || mongoose.model<IRefillEvent>('RefillEvent', RefillEventSchema);
