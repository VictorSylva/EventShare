import { getDb } from '../db/database.js';
import { newId } from './security.js';

export interface AuditInput {
  actorUserId?: string | null;
  actorRole?: string | null;
  customerId?: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}

export function writeAuditLog(input: AuditInput): void {
  try {
    getDb()
      .prepare(
        `INSERT INTO audit_logs (
          id, actor_user_id, actor_role, customer_id, action,
          target_type, target_id, details_json, ip_address, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        newId(),
        input.actorUserId ?? null,
        input.actorRole ?? null,
        input.customerId ?? null,
        input.action,
        input.targetType ?? null,
        input.targetId ?? null,
        input.details ? JSON.stringify(input.details) : null,
        input.ipAddress ?? null,
        new Date().toISOString(),
      );
  } catch {
    // Audit logging should never crash request flow if disk is temporarily busy
  }
}
