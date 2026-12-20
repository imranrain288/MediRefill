import mongoose, { Schema, type Document, type Model } from 'mongoose';

export type StockMovementType = 'sold' | 'purchased' | 'adjusted' | 'expired_discarded';

export interface IStockMovement extends Document {
  pharmacyId: mongoose.Types.ObjectId;
  inventoryItemId: mongoose.Types.ObjectId;
  performedByUserId: mongoose.Types.ObjectId;
  medicineNameSnapshot: string;
  batchNumberSnapshot: string;
  type: StockMovementType;
  quantityDelta: number; // positive for purchased/up-adjust, negative for sold/expired_discarded
  quantityBefore: number;
  quantityAfter: number;
  unitPrice?: number;
  reason?: string;
  occurredAt: Date;
  createdAt: Date;
}

const StockMovementSchema = new Schema<IStockMovement>(
  {
    pharmacyId: {
      type: Schema.Types.ObjectId,
      ref: 'Pharmacy',
      required: true,
      index: true,
    },
    inventoryItemId: {
      type: Schema.Types.ObjectId,
      ref: 'InventoryItem',
      required: true,
      index: true,
    },
    performedByUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    medicineNameSnapshot: {
      type: String,
      required: true,
      trim: true,
    },
    batchNumberSnapshot: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ['sold', 'purchased', 'adjusted', 'expired_discarded'],
      required: true,
    },
    quantityDelta: {
      type: Number,
      required: true,
    },
    quantityBefore: {
      type: Number,
      required: true,
      min: 0,
    },
    quantityAfter: {
      type: Number,
      required: true,
      min: 0,
    },
    unitPrice: {
      type: Number,
      min: 0,
    },
    reason: {
      type: String,
      trim: true,
      maxlength: 240,
    },
    occurredAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
  },
  { timestamps: true }
);

StockMovementSchema.index({ pharmacyId: 1, occurredAt: -1 });
StockMovementSchema.index({ inventoryItemId: 1, occurredAt: -1 });

export const StockMovement: Model<IStockMovement> =
  mongoose.models.StockMovement ||
  mongoose.model<IStockMovement>('StockMovement', StockMovementSchema);
