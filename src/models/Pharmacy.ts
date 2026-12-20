import mongoose, { Schema, type Document, type Model } from 'mongoose';

export interface IPharmacy extends Document {
  ownerUserId: mongoose.Types.ObjectId;
  staffUserIds: mongoose.Types.ObjectId[];
  name: string;
  ddaLicenseNumber?: string; // Department of Drug Administration (Nepal) registration
  address: string;
  district: string;
  phone: string;
  digestEmail: string;
  openingHours: string;
  location: {
    type: 'Point';
    coordinates: [number, number]; // [longitude, latitude] per GeoJSON RFC 7946
  };
  /** Phase 2 Public Stock Finder privacy opt-ins */
  stockFinderOptIn: boolean;
  showPricesInFinder: boolean;
  showExactQuantitiesInFinder: boolean;
  dailyDigestEnabled: boolean;
  lastInventoryUpdatedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const PharmacySchema = new Schema<IPharmacy>(
  {
    ownerUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    staffUserIds: {
      type: [Schema.Types.ObjectId],
      ref: 'User',
      default: [],
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    ddaLicenseNumber: {
      type: String,
      trim: true,
      maxlength: 60,
    },
    address: {
      type: String,
      required: true,
      trim: true,
      maxlength: 240,
    },
    district: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
      maxlength: 30,
    },
    digestEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    openingHours: {
      type: String,
      default: 'Sun-Fri 7:00 AM - 9:00 PM',
      trim: true,
      maxlength: 120,
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
        required: true,
      },
      coordinates: {
        type: [Number], // [lng, lat]
        required: true,
        validate: {
          validator: (coords: number[]) =>
            coords.length === 2 &&
            coords[0] >= -180 &&
            coords[0] <= 180 &&
            coords[1] >= -90 &&
            coords[1] <= 90,
          message: 'Location coordinates must be valid [longitude, latitude].',
        },
      },
    },
    stockFinderOptIn: {
      type: Boolean,
      default: false,
      index: true,
    },
    showPricesInFinder: {
      type: Boolean,
      default: false,
    },
    showExactQuantitiesInFinder: {
      type: Boolean,
      default: false,
    },
    dailyDigestEnabled: {
      type: Boolean,
      default: true,
    },
    lastInventoryUpdatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

// Geospatial index for Phase 2 "near me" Stock Finder queries
PharmacySchema.index({ location: '2dsphere' });
PharmacySchema.index({ stockFinderOptIn: 1, district: 1 });

export const Pharmacy: Model<IPharmacy> =
  mongoose.models.Pharmacy || mongoose.model<IPharmacy>('Pharmacy', PharmacySchema);
