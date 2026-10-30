import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import { requireAuth } from "../middlewares/auth";
import { logAuditAction } from "../lib/auditLog";
import { resourceCodeFromId } from "../lib/resource-id";

const router: IRouter = Router();

type DbRow = Record<string, unknown>;

function asString(value: unknown, fallback = "") {
  if (value === null || value === undefined) return fallback;
  return String(value);
}

// GET /profile - Get current user profile
router.get("/profile", requireAuth, async (req, res): Promise<void> => {
  const userId = req.authUser!.userId;

  try {
    const result = await pool.query<DbRow>(`
      SELECT u.user_id, u.full_name, u.email, u.role::text AS role, u.status::text AS status, u.avatar_url,
             e.designation, e.phone, e.bio, e.department_name, e.employee_code, e.resource_id,
             e.is_resigned, e.resigned_date,
             t.college, t.degree, t.project_name
      FROM users u
      LEFT JOIN employees e ON e.user_id = u.user_id
      LEFT JOIN trainees t ON t.user_id = u.user_id
      WHERE u.user_id = $1
      LIMIT 1
    `, [userId]);

    const row = result.rows[0];
    if (!row) {
      res.status(404).json({ error: "Profile not found." });
      return;
    }

    res.json({
      profile: {
        userId: asString(row.user_id),
        name: asString(row.full_name),
        fullName: asString(row.full_name),
        email: asString(row.email),
        role: asString(row.role),
        status: asString(row.status),
        avatarUrl: asString(row.avatar_url) || null,
        designation: asString(row.designation, asString(row.role)),
        phone: asString(row.phone),
        bio: asString(row.bio),
        department: asString(row.department_name, "Engineering"),
        employeeCode: asString(row.employee_code, asString(row.user_id)),
        resourceId: asString(row.resource_id),
        resourceCode: row.resource_id ? resourceCodeFromId(asString(row.resource_id)) : "",
        isResigned: Boolean(row.is_resigned),
        resignedDate: asString(row.resigned_date) || null,
      },
    });
  } catch (error) {
    req.log?.error({ err: error }, "Profile fetch failed");
    res.status(500).json({ error: "Unable to load profile." });
  }
});

// PATCH /profile - Update profile details
router.patch("/profile", requireAuth, async (req, res): Promise<void> => {
  const userId = req.authUser!.userId;
  const userRole = req.authUser!.role;
  const isAdmin = userRole === "ADMIN";

  const name = asString(req.body?.name ?? req.body?.fullName).trim();
  const phone = asString(req.body?.phone).trim();
  const bio = asString(req.body?.bio).trim();

  if (req.body?.email !== undefined || req.body?.designation !== undefined || req.body?.department !== undefined || req.body?.status !== undefined || req.body?.userId !== undefined || req.body?.role !== undefined) {
    res.status(isAdmin ? 400 : 403).json({ error: "Protected profile fields must be changed through administrator employee-management workflows." });
    return;
  }

  if (phone && !/^\d{10}$/.test(phone)) {
    res.status(400).json({ error: "Please enter a valid 10-digit phone number." });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    if (name) {
      await client.query(`
        UPDATE users
        SET full_name = $1, updated_at = NOW()
        WHERE user_id = $2
      `, [name, userId]);
    }

    const empCheck = await client.query("SELECT 1 FROM employees WHERE user_id = $1", [userId]);
    if (empCheck.rows.length > 0) {
      await client.query(`
        UPDATE employees
        SET phone = COALESCE(NULLIF($1, ''), phone),
            bio = COALESCE(NULLIF($2, ''), bio),
            updated_at = NOW()
        WHERE user_id = $3
      `, [phone, bio, userId]);
    }

    await client.query("COMMIT");

    await logAuditAction(userId, "UPDATE_PROFILE", "users", userId, { name, phone, bio });

    res.json({ message: "Profile updated successfully." });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    req.log?.error({ err: error }, "Profile update failed");
    res.status(500).json({ error: "Unable to update profile." });
  } finally {
    client.release();
  }
});

export default router;
