import mongoose, { Schema, type Document, type Model } from 'mongoose';

export interface IAuditLog extends Document {
  actorUserId?: mongoose.Types.ObjectId;
  actorRole?: string;
  action: string;
  targetType: string;
  targetId?: string;
  ipHash?: string;
  /** Strictly redacted non-PHI metadata (counts, status flags, never medicine names) */
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    actorUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    actorRole: {
      type: String,
      maxlength: 40,
    },
    action: {
      type: String,
      required: true,
      maxlength: 80,
      index: true,
    },
    targetType: {
      type: String,
      required: true,
      maxlength: 60,
    },
    targetId: {
      type: String,
      maxlength: 80,
    },
    ipHash: {
      type: String,
      maxlength: 64,
    },
    metadata: {
      type: Schema.Types.Mixed,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

AuditLogSchema.index({ actorUserId: 1, createdAt: -1 });
AuditLogSchema.index({ createdAt: -1 });

export const AuditLog: Model<IAuditLog> =
  mongoose.models.AuditLog || mongoose.model<IAuditLog>('AuditLog', AuditLogSchema);
