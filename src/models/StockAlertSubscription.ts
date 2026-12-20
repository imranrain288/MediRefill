import mongoose, { Schema, type Document, type Model } from 'mongoose';

/**
 * Phase 2 Stock Finder "Notify me when available" subscription.
 * Pharmacies NEVER receive individual subscriber records—only aggregate demand counts
 * grouped by normalized medicine query and district.
 */
export interface IStockAlertSubscription extends Document {
  userId?: mongoose.Types.ObjectId;
  contactEmailHash: string;
  medicineQuery: string;
  medicineQueryNormalized: string;
  district: string;
  location?: {
    type: 'Point';
    coordinates: [number, number];
  };
  active: boolean;
  notifiedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const StockAlertSubscriptionSchema = new Schema<IStockAlertSubscription>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    contactEmailHash: {
      type: String,
      required: true,
      index: true,
    },
    medicineQuery: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    medicineQueryNormalized: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    district: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
      },
      coordinates: {
        type: [Number],
      },
    },
    active: {
      type: Boolean,
      default: true,
    },
    notifiedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

StockAlertSubscriptionSchema.index({ location: '2dsphere' }, { sparse: true });
StockAlertSubscriptionSchema.index({ active: 1, district: 1, medicineQueryNormalized: 1 });

export const StockAlertSubscription: Model<IStockAlertSubscription> =
  mongoose.models.StockAlertSubscription ||
  mongoose.model<IStockAlertSubscription>('StockAlertSubscription', StockAlertSubscriptionSchema);
