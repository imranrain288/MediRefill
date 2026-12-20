import { AuditLog } from '@/models/AuditLog';
import { hashIdentifier } from './crypto';
import { logger } from './logger';

export async function recordAudit(params: {
  actorUserId?: string;
  actorRole?: string;
  action: string;
  targetType: string;
  targetId?: string;
  ip?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await AuditLog.create({
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId,
      ipHash: params.ip ? hashIdentifier(params.ip) : undefined,
      metadata: params.metadata ? (logger.sanitizeMeta(params.metadata) as Record<string, unknown>) : undefined,
    });
  } catch {
    // Audit write failures should not crash primary user flows, but must be logged safely
    logger.error('audit.write_failed', { action: params.action, targetType: params.targetType });
  }
}
