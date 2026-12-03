import { Router, type IRouter } from "express";
import bcrypt from "bcryptjs";
import { pool, type UserRole } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";

const router: IRouter = Router();
const SUPER_ADMIN_ONLY: UserRole[] = ["SUPER_ADMIN"];
type DatabaseClient = Pick<typeof pool, "query">;

async function writeAuditAction(
  client: DatabaseClient,
  actorUserId: string,
  action: string,
  entityId: string,
  metadata: Record<string, unknown>,
) {
  await client.query(
    `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
     VALUES ($1, $2, 'user', $3, $4::jsonb)`,
    [actorUserId, action, entityId, JSON.stringify(metadata)],
  );
}

function redactAuditMetadata(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactAuditMetadata);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([key]) => !/(password|hash|token|secret|credential)/i.test(key))
      .map(([key, item]) => [key, redactAuditMetadata(item)]),
  );
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function isStrongPassword(password: string) {
  return (
    password.length >= 8 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// GET /api/superadmin/dashboard-stats
// ──────────────────────────────────────────────────────────────────────────────
router.get(
  "/superadmin/dashboard-stats",
  requireAuth,
  requireRole(SUPER_ADMIN_ONLY),
  async (req, res): Promise<void> => {
    try {
      const result = await pool.query<{
        total: string;
        active: string;
        inactive: string;
        recent: string;
      }>(`
        SELECT
          COUNT(*) FILTER (WHERE role::text = 'ADMIN') AS total,
          COUNT(*) FILTER (WHERE role::text = 'ADMIN' AND status::text = 'Active') AS active,
          COUNT(*) FILTER (WHERE role::text = 'ADMIN' AND status::text = 'Inactive') AS inactive,
          COUNT(*) FILTER (WHERE role::text = 'ADMIN' AND created_at >= NOW() - INTERVAL '30 days') AS recent
        FROM users
      `);

      const row = result.rows[0];
      res.json({
        totalAdmins: Number(row?.total ?? 0),
        activeAdmins: Number(row?.active ?? 0),
        inactiveAdmins: Number(row?.inactive ?? 0),
        recentlyCreated: Number(row?.recent ?? 0),
      });
    } catch (error) {
      req.log?.error({ err: error }, "Super Admin dashboard stats failed");
      res.status(500).json({ error: "Unable to load dashboard statistics." });
    }
  }
);

// ──────────────────────────────────────────────────────────────────────────────
// GET /api/superadmin/admins
// ──────────────────────────────────────────────────────────────────────────────
router.get(
  "/superadmin/admins",
  requireAuth,
  requireRole(SUPER_ADMIN_ONLY),
  async (req, res): Promise<void> => {
    const search = text(req.query.search);
    const statusFilter = text(req.query.status);

    try {
      let query = `
        SELECT u.user_id, u.full_name, u.email, u.role::text AS role,
               u.status::text AS status, u.avatar_url,
               u.created_at, u.last_login, u.updated_at,
               u.must_change_password,
               e.designation, e.phone, e.employee_code
        FROM users u
        LEFT JOIN employees e ON e.user_id = u.user_id
        WHERE u.role::text = 'ADMIN'
      `;
      const params: string[] = [];

      if (search) {
        params.push(`%${search}%`);
        query += ` AND (u.full_name ILIKE $${params.length} OR u.user_id ILIKE $${params.length} OR u.email ILIKE $${params.length})`;
      }

      if (statusFilter === "Active" || statusFilter === "Inactive") {
        params.push(statusFilter);
        query += ` AND u.status::text = $${params.length}`;
      }

      query += ` ORDER BY u.created_at DESC`;

      const result = await pool.query(query, params);

      const admins = result.rows.map((row: Record<string, unknown>) => ({
        userId: row.user_id,
        fullName: row.full_name,
        email: row.email,
        role: row.role,
        status: row.status,
        avatarUrl: row.avatar_url ?? null,
        mustChangePassword: Boolean(row.must_change_password),
        designation: row.designation ?? "Admin",
        phone: row.phone ?? "",
        employeeCode: row.employee_code ?? null,
        createdAt: row.created_at ? new Date(row.created_at as string).toISOString() : null,
        lastLogin: row.last_login ? new Date(row.last_login as string).toISOString() : null,
        updatedAt: row.updated_at ? new Date(row.updated_at as string).toISOString() : null,
      }));

      res.json({ admins });
    } catch (error) {
      req.log?.error({ err: error }, "Admin list query failed");
      res.status(500).json({ error: "Unable to load admin accounts." });
    }
  }
);

// ──────────────────────────────────────────────────────────────────────────────
// GET /api/superadmin/admins/:id
// ──────────────────────────────────────────────────────────────────────────────
router.get(
  "/superadmin/admins/:id",
  requireAuth,
  requireRole(SUPER_ADMIN_ONLY),
  async (req, res): Promise<void> => {
    const userId = text(req.params.id).toUpperCase();
    if (!userId) {
      res.status(400).json({ error: "Admin User ID is required." });
      return;
    }

    try {
      const result = await pool.query(
        `SELECT u.user_id, u.full_name, u.email, u.role::text AS role,
                u.status::text AS status, u.avatar_url,
                u.created_at, u.last_login, u.updated_at,
                u.must_change_password,
                e.designation, e.phone, e.employee_code
         FROM users u
         LEFT JOIN employees e ON e.user_id = u.user_id
         WHERE u.user_id = $1 AND u.role::text = 'ADMIN'`,
        [userId]
      );

      const row = result.rows[0] as Record<string, unknown> | undefined;
      if (!row) {
        res.status(404).json({ error: "Admin account not found." });
        return;
      }

      res.json({
        admin: {
          userId: row.user_id,
          fullName: row.full_name,
          email: row.email,
          role: row.role,
          status: row.status,
          avatarUrl: row.avatar_url ?? null,
          mustChangePassword: Boolean(row.must_change_password),
          designation: row.designation ?? "Admin",
          phone: row.phone ?? "",
          employeeCode: row.employee_code ?? null,
          createdAt: row.created_at ? new Date(row.created_at as string).toISOString() : null,
          lastLogin: row.last_login ? new Date(row.last_login as string).toISOString() : null,
          updatedAt: row.updated_at ? new Date(row.updated_at as string).toISOString() : null,
        },
      });
    } catch (error) {
      req.log?.error({ err: error }, "Admin detail query failed");
      res.status(500).json({ error: "Unable to load admin details." });
    }
  }
);

// ──────────────────────────────────────────────────────────────────────────────
// POST /api/superadmin/admins  — Create a new Admin account
// ──────────────────────────────────────────────────────────────────────────────
router.post(
  "/superadmin/admins",
  requireAuth,
  requireRole(SUPER_ADMIN_ONLY),
  async (req, res): Promise<void> => {
    const fullName = text(req.body?.fullName);
    const userId = text(req.body?.userId).toUpperCase();
    const email = text(req.body?.email).toLowerCase();
    const phone = text(req.body?.phone);
    const designation = text(req.body?.designation) || "Admin";
    const temporaryPassword = text(req.body?.temporaryPassword);

    const errors: string[] = [];
    if (!fullName) errors.push("Full name is required.");
    if (!userId) errors.push("User ID is required.");
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push("A valid email is required.");
    if (phone && !/^\d{10}$/.test(phone)) errors.push("Phone must be a 10-digit number.");
    if (!temporaryPassword) errors.push("Temporary password is required.");
    if (temporaryPassword && !isStrongPassword(temporaryPassword)) {
      errors.push(
        "Password must be at least 8 characters with uppercase, lowercase, number, and special character."
      );
    }

    if (errors.length > 0) {
      res.status(400).json({ error: errors.join(" ") });
      return;
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const existingUser = await client.query(
        "SELECT 1 FROM users WHERE upper(user_id) = upper($1) OR lower(email) = lower($2) LIMIT 1",
        [userId, email]
      );
      if (existingUser.rowCount && existingUser.rowCount > 0) {
        await client.query("ROLLBACK");
        res.status(409).json({ error: "A user with this User ID or email already exists." });
        return;
      }

      const passwordHash = await bcrypt.hash(temporaryPassword, 12);

      await client.query(
        `INSERT INTO users (user_id, password_hash, full_name, email, role, status, must_change_password)
         VALUES ($1, $2, $3, $4, 'ADMIN'::user_role, 'Active'::user_status, true)`,
        [userId, passwordHash, fullName, email]
      );

      // Also create an employees record for the admin so profile data is consistent
      const empCodeResult = await client.query<{ next_code: string }>(
        `SELECT 'EMP' || LPAD((COALESCE(MAX(CAST(SUBSTRING(employee_code FROM 4) AS INTEGER)), 0) + 1)::text, 3, '0') AS next_code
         FROM employees WHERE employee_code LIKE 'EMP%'`
      );
      const employeeCode = empCodeResult.rows[0]?.next_code ?? "EMP001";

      await client.query(
        `INSERT INTO employees (user_id, employee_code, designation, phone, status, created_by, updated_by)
         VALUES ($1, $2, $3, $4, 'Active', $5, $5)`,
        [userId, employeeCode, designation, phone || null, req.authUser!.userId]
      );

      await writeAuditAction(client, req.authUser!.userId, "CREATE_ADMIN", userId, {
        fullName,
        email,
        designation,
        employeeCode,
      });
      await client.query("COMMIT");

      res.status(201).json({
        admin: {
          userId,
          fullName,
          email,
          role: "ADMIN",
          status: "Active",
          designation,
          phone: phone || "",
          employeeCode,
          mustChangePassword: true,
          createdAt: new Date().toISOString(),
          lastLogin: null,
        },
        message: "Admin account created successfully.",
      });
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      req.log?.error({ err: error }, "Admin creation failed");
      res.status(500).json({ error: "Unable to create admin account." });
    } finally {
      client.release();
    }
  }
);

// ──────────────────────────────────────────────────────────────────────────────
// PATCH /api/superadmin/admins/:id  — Edit Admin details
// ──────────────────────────────────────────────────────────────────────────────
router.patch(
  "/superadmin/admins/:id",
  requireAuth,
  requireRole(SUPER_ADMIN_ONLY),
  async (req, res): Promise<void> => {
    const targetUserId = text(req.params.id).toUpperCase();
    if (!targetUserId) {
      res.status(400).json({ error: "Admin User ID is required." });
      return;
    }

    const fullName = text(req.body?.fullName);
    const email = text(req.body?.email).toLowerCase();
    const phone = text(req.body?.phone);
    const designation = text(req.body?.designation);

    if (!fullName && !email && phone === "" && !designation) {
      res.status(400).json({ error: "At least one field must be provided for update." });
      return;
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: "A valid email is required." });
      return;
    }
    if (phone && !/^\d{10}$/.test(phone)) {
      res.status(400).json({ error: "Phone must be a 10-digit number." });
      return;
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const existing = await client.query<{ role: string }>(
        "SELECT role::text AS role FROM users WHERE user_id = $1 FOR UPDATE",
        [targetUserId]
      );
      if (!existing.rows[0]) {
        await client.query("ROLLBACK");
        res.status(404).json({ error: "Admin account not found." });
        return;
      }
      if (existing.rows[0].role !== "ADMIN") {
        await client.query("ROLLBACK");
        res.status(403).json({ error: "This endpoint can only modify Admin accounts." });
        return;
      }

      const changes: Record<string, unknown> = {};

      if (fullName) {
        await client.query(
          "UPDATE users SET full_name = $1, updated_at = NOW() WHERE user_id = $2",
          [fullName, targetUserId]
        );
        changes.fullName = fullName;
      }
      if (email) {
        const emailDup = await client.query(
          "SELECT 1 FROM users WHERE lower(email) = lower($1) AND user_id != $2 LIMIT 1",
          [email, targetUserId]
        );
        if (emailDup.rowCount && emailDup.rowCount > 0) {
          await client.query("ROLLBACK");
          res.status(409).json({ error: "That email address is already in use." });
          return;
        }
        await client.query(
          "UPDATE users SET email = $1, updated_at = NOW() WHERE user_id = $2",
          [email, targetUserId]
        );
        changes.email = email;
      }

      const empExists = await client.query(
        "SELECT 1 FROM employees WHERE user_id = $1",
        [targetUserId]
      );
      if (empExists.rowCount && empExists.rowCount > 0) {
        if (designation) {
          await client.query(
            "UPDATE employees SET designation = $1, updated_by = $2, updated_at = NOW() WHERE user_id = $3",
            [designation, req.authUser!.userId, targetUserId]
          );
          changes.designation = designation;
        }
        if (phone !== undefined) {
          await client.query(
            "UPDATE employees SET phone = $1, updated_by = $2, updated_at = NOW() WHERE user_id = $3",
            [phone || null, req.authUser!.userId, targetUserId]
          );
          changes.phone = phone;
        }
      }

      await writeAuditAction(client, req.authUser!.userId, "UPDATE_ADMIN", targetUserId, { changes });
      await client.query("COMMIT");

      res.json({ ok: true, message: "Admin account updated successfully." });
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      req.log?.error({ err: error }, "Admin update failed");
      res.status(500).json({ error: "Unable to update admin account." });
    } finally {
      client.release();
    }
  }
);

// ──────────────────────────────────────────────────────────────────────────────
// PATCH /api/superadmin/admins/:id/status  — Toggle Active/Inactive
// ──────────────────────────────────────────────────────────────────────────────
router.patch(
  "/superadmin/admins/:id/status",
  requireAuth,
  requireRole(SUPER_ADMIN_ONLY),
  async (req, res): Promise<void> => {
    const targetUserId = text(req.params.id).toUpperCase();
    const newStatus = text(req.body?.status);

    if (!targetUserId) {
      res.status(400).json({ error: "Admin User ID is required." });
      return;
    }
    if (newStatus !== "Active" && newStatus !== "Inactive") {
      res.status(400).json({ error: "Status must be 'Active' or 'Inactive'." });
      return;
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const existing = await client.query<{ role: string; status: string }>(
        "SELECT role::text AS role, status::text AS status FROM users WHERE user_id = $1 FOR UPDATE",
        [targetUserId]
      );
      if (!existing.rows[0]) {
        await client.query("ROLLBACK");
        res.status(404).json({ error: "Admin account not found." });
        return;
      }
      if (existing.rows[0].role === "SUPER_ADMIN") {
        await client.query("ROLLBACK");
        res.status(403).json({ error: "Cannot change the status of a Super Admin account." });
        return;
      }
      if (existing.rows[0].role !== "ADMIN") {
        await client.query("ROLLBACK");
        res.status(403).json({ error: "This endpoint can only modify Admin accounts." });
        return;
      }

      await client.query(
        "UPDATE users SET status = $1::user_status, updated_at = NOW() WHERE user_id = $2",
        [newStatus, targetUserId]
      );

      // Also update the employee status
      await client.query(
        "UPDATE employees SET status = $1, updated_by = $2, updated_at = NOW() WHERE user_id = $3",
        [newStatus, req.authUser!.userId, targetUserId]
      );

      await writeAuditAction(
        client,
        req.authUser!.userId,
        newStatus === "Active" ? "ACTIVATE_ADMIN" : "DEACTIVATE_ADMIN",
        targetUserId,
        { previousStatus: existing.rows[0].status, newStatus },
      );
      await client.query("COMMIT");

      res.json({
        ok: true,
        message: `Admin account ${newStatus === "Active" ? "activated" : "deactivated"} successfully.`,
      });
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      req.log?.error({ err: error }, "Admin status toggle failed");
      res.status(500).json({ error: "Unable to update admin status." });
    } finally {
      client.release();
    }
  }
);

// ──────────────────────────────────────────────────────────────────────────────
// POST /api/superadmin/admins/:id/reset-password  — Reset Admin password
// ──────────────────────────────────────────────────────────────────────────────
router.post(
  "/superadmin/admins/:id/reset-password",
  requireAuth,
  requireRole(SUPER_ADMIN_ONLY),
  async (req, res): Promise<void> => {
    const targetUserId = text(req.params.id).toUpperCase();
    const newPassword = text(req.body?.newPassword);

    if (!targetUserId) {
      res.status(400).json({ error: "Admin User ID is required." });
      return;
    }
    if (!newPassword || !isStrongPassword(newPassword)) {
      res.status(400).json({
        error:
          "Password must be at least 8 characters with uppercase, lowercase, number, and special character.",
      });
      return;
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const existing = await client.query<{ role: string }>(
        "SELECT role::text AS role FROM users WHERE user_id = $1 FOR UPDATE",
        [targetUserId]
      );
      if (!existing.rows[0]) {
        await client.query("ROLLBACK");
        res.status(404).json({ error: "Admin account not found." });
        return;
      }
      if (existing.rows[0].role === "SUPER_ADMIN") {
        await client.query("ROLLBACK");
        res.status(403).json({ error: "Cannot reset a Super Admin password from this endpoint." });
        return;
      }
      if (existing.rows[0].role !== "ADMIN") {
        await client.query("ROLLBACK");
        res.status(403).json({ error: "This endpoint can only reset Admin passwords." });
        return;
      }

      const passwordHash = await bcrypt.hash(newPassword, 12);
      await client.query(
        "UPDATE users SET password_hash = $1, must_change_password = true, updated_at = NOW() WHERE user_id = $2",
        [passwordHash, targetUserId]
      );

      await writeAuditAction(client, req.authUser!.userId, "RESET_ADMIN_PASSWORD", targetUserId, {
        mustChangePassword: true,
      });
      await client.query("COMMIT");

      res.json({
        ok: true,
        message: "Admin password reset successfully. They will be prompted to change it on next login.",
      });
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      req.log?.error({ err: error }, "Admin password reset failed");
      res.status(500).json({ error: "Unable to reset admin password." });
    } finally {
      client.release();
    }
  }
);

// ──────────────────────────────────────────────────────────────────────────────
// DELETE /api/superadmin/admins/:id  — Delete Admin account
// ──────────────────────────────────────────────────────────────────────────────
router.delete(
  "/superadmin/admins/:id",
  requireAuth,
  requireRole(SUPER_ADMIN_ONLY),
  async (req, res): Promise<void> => {
    const targetUserId = text(req.params.id).toUpperCase();

    if (!targetUserId) {
      res.status(400).json({ error: "Admin User ID is required." });
      return;
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const existing = await client.query<{ role: string; full_name: string }>(
        "SELECT role::text AS role, full_name FROM users WHERE user_id = $1 FOR UPDATE",
        [targetUserId]
      );
      if (!existing.rows[0]) {
        await client.query("ROLLBACK");
        res.status(404).json({ error: "Admin account not found." });
        return;
      }
      if (existing.rows[0].role === "SUPER_ADMIN") {
        await client.query("ROLLBACK");
        res.status(403).json({ error: "Cannot delete a Super Admin account." });
        return;
      }
      if (existing.rows[0].role !== "ADMIN") {
        await client.query("ROLLBACK");
        res.status(403).json({ error: "This endpoint can only delete Admin accounts." });
        return;
      }

      await client.query("DELETE FROM users WHERE user_id = $1", [targetUserId]);
      await writeAuditAction(client, req.authUser!.userId, "DELETE_ADMIN", targetUserId, {
        deletedName: existing.rows[0].full_name,
      });
      await client.query("COMMIT");

      res.json({
        ok: true,
        message: "Admin account deleted successfully.",
      });
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      req.log?.error({ err: error }, "Admin deletion failed");
      res.status(500).json({ error: "Unable to delete admin account." });
    } finally {
      client.release();
    }
  }
);

// ──────────────────────────────────────────────────────────────────────────────
// GET /api/superadmin/audit-logs  — Admin-related audit logs
// ──────────────────────────────────────────────────────────────────────────────
router.get(
  "/superadmin/audit-logs",
  requireAuth,
  requireRole(SUPER_ADMIN_ONLY),
  async (req, res): Promise<void> => {
    const actionFilter = text(req.query.action);
    const targetFilter = text(req.query.target);
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
    const offset = Math.max(Number(req.query.offset) || 0, 0);

    try {
      const filters = [
        "al.entity_type = 'user'",
        `al.action IN (
          'CREATE_ADMIN', 'UPDATE_ADMIN', 'ACTIVATE_ADMIN', 'DEACTIVATE_ADMIN',
          'RESET_ADMIN_PASSWORD', 'DELETE_ADMIN',
          'BOOTSTRAP_SUPER_ADMIN'
        )`,
      ];
      const params: unknown[] = [];

      if (actionFilter) {
        params.push(actionFilter);
        filters.push(`al.action = $${params.length}`);
      }
      if (targetFilter) {
        params.push(targetFilter);
        filters.push(`al.entity_id = $${params.length}`);
      }
      const whereClause = filters.join(" AND ");
      const query = `
        SELECT al.id, al.actor_user_id, al.action, al.entity_type, al.entity_id,
               al.metadata, al.created_at,
               u.full_name AS actor_name
        FROM audit_logs al
        LEFT JOIN users u ON u.user_id = al.actor_user_id
        WHERE ${whereClause}
        ORDER BY al.created_at DESC
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}
      `;
      const countQuery = `
        SELECT COUNT(*) AS total FROM audit_logs al WHERE ${whereClause}
      `;
      const [result, countResult] = await Promise.all([
        pool.query(query, [...params, limit, offset]),
        pool.query<{ total: string }>(countQuery, params),
      ]);

      const logs = result.rows.map((row: Record<string, unknown>) => ({
        id: row.id,
        actorUserId: row.actor_user_id,
        actorName: row.actor_name ?? row.actor_user_id ?? "System",
        action: row.action,
        entityType: row.entity_type,
        entityId: row.entity_id,
        metadata: redactAuditMetadata(row.metadata ?? {}),
        createdAt: row.created_at ? new Date(row.created_at as string).toISOString() : null,
      }));

      res.json({
        logs,
        total: Number(countResult.rows[0]?.total ?? 0),
        limit,
        offset,
      });
    } catch (error) {
      req.log?.error({ err: error }, "Audit log query failed");
      res.status(500).json({ error: "Unable to load audit logs." });
    }
  }
);

export default router;
