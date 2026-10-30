import { pool } from "@workspace/db";

export async function logAuditAction(
  actorUserId: string | null,
  action: string,
  entityType: string,
  entityId: string | null,
  metadata: Record<string, unknown> = {}
): Promise<void> {
  try {
    await pool.query(`
      INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
      VALUES ($1, $2, $3, $4, $5::jsonb)
    `, [actorUserId, action, entityType, entityId, JSON.stringify(metadata)]);
  } catch (err) {
    console.error("Failed to write audit log:", err);
  }
}

