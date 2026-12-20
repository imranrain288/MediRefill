import mongoose, { Schema, type Document, type Model } from 'mongoose';
import type { MedicineForm } from './MedicineCatalog';

export interface IInventoryItem extends Document {
  pharmacyId: mongoose.Types.ObjectId;
  catalogId?: mongoose.Types.ObjectId;
  medicineName: string; // Brand or display name
  genericName: string;
  strength: string;
  form: MedicineForm;
  batchNumber: string;
  quantity: number;
  lowStockThreshold: number;
  purchasePrice: number; // NPR
  sellingPrice: number; // NPR
  mrp: number; // NPR (Maximum Retail Price)
  manufactureDate: Date;
  expiryDate: Date;
  supplier: string;
  createdAt: Date;
  updatedAt: Date;
}

const InventoryItemSchema = new Schema<IInventoryItem>(
  {
    pharmacyId: {
      type: Schema.Types.ObjectId,
      ref: 'Pharmacy',
      required: true,
      index: true,
    },
    catalogId: {
      type: Schema.Types.ObjectId,
      ref: 'MedicineCatalog',
      index: true,
    },
    medicineName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    genericName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    strength: {
      type: String,
      default: '',
      trim: true,
      maxlength: 60,
    },
    form: {
      type: String,
      enum: ['tablet', 'capsule', 'syrup', 'inhaler', 'injection', 'drops', 'ointment', 'powder', 'other'],
      default: 'tablet',
    },
    batchNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 60,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
    },
    lowStockThreshold: {
      type: Number,
      required: true,
      default: 20,
      min: 0,
    },
    purchasePrice: {
      type: Number,
      required: true,
      min: 0,
    },
    sellingPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    mrp: {
      type: Number,
      required: true,
      min: 0,
    },
    manufactureDate: {
      type: Date,
      required: true,
    },
    expiryDate: {
      type: Date,
      required: true,
    },
    supplier: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
  },
  { timestamps: true }
);

// Required indexes: expiry date, pharmacy + expiry (FEFO), pharmacy + medicine, unique batch
InventoryItemSchema.index({ expiryDate: 1 });
InventoryItemSchema.index({ pharmacyId: 1, expiryDate: 1 });
InventoryItemSchema.index({ pharmacyId: 1, genericName: 1, medicineName: 1 });
InventoryItemSchema.index(
  { pharmacyId: 1, medicineName: 1, batchNumber: 1 },
  { unique: true, name: 'unique_pharmacy_medicine_batch' }
);

export const InventoryItem: Model<IInventoryItem> =
  mongoose.models.InventoryItem ||
  mongoose.model<IInventoryItem>('InventoryItem', InventoryItemSchema);
