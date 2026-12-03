import "./load-env";

import bcrypt from "bcryptjs";
import { pool } from "@workspace/db";

export async function bootstrapSuperAdmin(): Promise<boolean> {
  const userId = process.env.SUPER_ADMIN_USERNAME?.trim().toUpperCase();
  const password = process.env.SUPER_ADMIN_PASSWORD;
  const fullName = process.env.SUPER_ADMIN_FULL_NAME?.trim() || "System Super Administrator";
  const email = process.env.SUPER_ADMIN_EMAIL?.trim() || "superadmin@smartcp.local";

  if (!userId && !password) {
    console.log("SUPER_ADMIN_USERNAME and SUPER_ADMIN_PASSWORD not set in environment; skipping Super Admin bootstrap.");
    return false;
  }
  if (!userId || !password) {
    throw new Error("SUPER_ADMIN_USERNAME and SUPER_ADMIN_PASSWORD must both be provided for initial Super Admin setup.");
  }

  const strongPassword =
    password.length >= 8 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password);

  if (!strongPassword) {
    throw new Error(
      "The Super Admin password must be at least 8 characters and include upper/lowercase letters, a number, and a special character."
    );
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended('bootstrap:super-admin', 0))");

    const existing = await client.query<{ user_id: string }>(
      "SELECT user_id FROM users WHERE role::text = 'SUPER_ADMIN' LIMIT 1",
    );
    if (existing.rows.length > 0) {
      await client.query("ROLLBACK");
      console.log("A Super Admin account already exists; no account was changed.");
      return false;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const created = await client.query<{ user_id: string }>(
      `INSERT INTO users (user_id, password_hash, full_name, email, role, status, must_change_password)
       VALUES ($1, $2, $3, $4, 'SUPER_ADMIN'::user_role, 'Active'::user_status, false)
       ON CONFLICT DO NOTHING
       RETURNING user_id`,
      [userId, passwordHash, fullName, email],
    );

    if (!created.rows[0]) {
      throw new Error(
        "The initial Super Admin could not be created because the username or email already exists on an existing account."
      );
    }

    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
       VALUES ($1, 'BOOTSTRAP_SUPER_ADMIN', 'user', $1, $2::jsonb)`,
      [userId, JSON.stringify({ email, fullName, role: "SUPER_ADMIN" })],
    );
    await client.query("COMMIT");

    console.log(`Initial Super Admin account (${userId}) created successfully.`);
    return true;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

const isDirectExecution = import.meta.url === `file://${process.argv[1].replace(/\\/g, "/")}`;
if (isDirectExecution) {
  try {
    await bootstrapSuperAdmin();
  } catch (err) {
    console.error("Super Admin bootstrap error:", err);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
