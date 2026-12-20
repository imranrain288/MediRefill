import mongoose, { Schema, type Document, type Model } from 'mongoose';

export type MedicineForm =
  | 'tablet'
  | 'capsule'
  | 'syrup'
  | 'inhaler'
  | 'injection'
  | 'drops'
  | 'ointment'
  | 'powder'
  | 'other';

export interface IMedicineCatalog extends Document {
  genericName: string;
  brandNames: string[];
  strength: string;
  form: MedicineForm;
  unit: string;
  isPrescriptionOnly: boolean;
  therapeuticCategory?: string;
  createdAt: Date;
  updatedAt: Date;
}

const MedicineCatalogSchema = new Schema<IMedicineCatalog>(
  {
    genericName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    brandNames: {
      type: [String],
      default: [],
    },
    strength: {
      type: String,
      required: true,
      trim: true,
    },
    form: {
      type: String,
      enum: ['tablet', 'capsule', 'syrup', 'inhaler', 'injection', 'drops', 'ointment', 'powder', 'other'],
      default: 'tablet',
      required: true,
    },
    unit: {
      type: String,
      default: 'tablets',
      trim: true,
    },
    isPrescriptionOnly: {
      type: Boolean,
      default: true,
    },
    therapeuticCategory: {
      type: String,
      trim: true,
    },
  },
  { timestamps: true }
);

MedicineCatalogSchema.index(
  { genericName: 'text', brandNames: 'text', strength: 'text' },
  { name: 'medicine_catalog_text_search' }
);
MedicineCatalogSchema.index({ genericName: 1, strength: 1, form: 1 }, { unique: true });

export const MedicineCatalog: Model<IMedicineCatalog> =
  mongoose.models.MedicineCatalog ||
  mongoose.model<IMedicineCatalog>('MedicineCatalog', MedicineCatalogSchema);
