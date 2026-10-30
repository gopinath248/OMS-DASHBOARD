import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";
import { logAuditAction } from "../lib/auditLog";
import { resourceCodeFromId } from "../lib/resource-id";

const router: IRouter = Router();

type DbRow = Record<string, unknown>;

function asString(value: unknown, fallback = "") {
  if (value === null || value === undefined) return fallback;
  return String(value);
}

function asDateString(value: unknown) {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

function isValidDateString(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00`).getTime());
}

function parseTimeMinutes(value: string) {
  const match = value.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function mapAttendance(row: DbRow) {
  return {
    id: String(row.id),
    userId: asString(row.user_id),
    employeeName: asString(row.full_name),
    employeeCode: asString(row.employee_code),
    resourceId: asString(row.resource_id),
    resourceCode: row.resource_id ? resourceCodeFromId(asString(row.resource_id)) : "",
    date: asDateString(row.attendance_date),
    status: asString(row.status, "Present"),
    checkIn: asString(row.check_in),
    checkOut: asString(row.check_out),
    totalHours: Number(row.total_hours ?? 8.0),
    editedBy: asString(row.edited_by),
    editedAt: row.edited_at instanceof Date ? row.edited_at.toISOString() : asString(row.edited_at),
    notes: asString(row.notes),
  };
}

// GET /attendance - View attendance records
router.get("/attendance", requireAuth, async (req, res): Promise<void> => {
  const viewerUserId = req.authUser!.userId;
  const viewerRole = req.authUser!.role;
  const targetUserId = req.query.userId ? asString(req.query.userId) : null;

  try {
    let query = `
      SELECT a.id, a.user_id, a.attendance_date, a.status, a.check_in, a.check_out,
             a.total_hours, a.edited_by, a.edited_at, a.notes,
             u.full_name, e.employee_code, e.resource_id
      FROM attendance_records a
      JOIN users u ON u.user_id = a.user_id
      LEFT JOIN employees e ON e.user_id = a.user_id
    `;
    const params: unknown[] = [];

    // Non-admins can only see their own attendance
    if (viewerRole !== "ADMIN" && viewerRole !== "HR" && viewerRole !== "MANAGER") {
      query += ` WHERE a.user_id = $1`;
      params.push(viewerUserId);
    } else if (targetUserId) {
      query += ` WHERE a.user_id = $1`;
      params.push(targetUserId);
    }

    query += ` ORDER BY a.attendance_date DESC LIMIT 100`;

    const result = await pool.query<DbRow>(query, params);
    const records = result.rows.map(mapAttendance);

    // Calculate stats
    const presentCount = records.filter(r => r.status === "Present").length;
    const lateCount = records.filter(r => r.status === "Late").length;
    const absentCount = records.filter(r => r.status === "Absent").length;
    const totalDays = records.length || 1;
    const attendancePercentage = Math.round(((presentCount + lateCount) / totalDays) * 100);

    res.json({
      records,
      summary: {
        present: presentCount,
        late: lateCount,
        absent: absentCount,
        totalDays: records.length,
        percentage: attendancePercentage,
      },
    });
  } catch (error) {
    req.log?.error({ err: error }, "Failed to fetch attendance");
    res.status(500).json({ error: "Unable to load attendance." });
  }
});

// GET /attendance/summary - Current user's attendance summary
router.get("/attendance/summary", requireAuth, async (req, res): Promise<void> => {
  const userId = req.authUser!.userId;

  try {
    const result = await pool.query<DbRow>(`
      SELECT status, COUNT(*)::int AS count
      FROM attendance_records
      WHERE user_id = $1
      GROUP BY status
    `, [userId]);

    const countFor = (...statuses: string[]) => result.rows
      .filter(row => statuses.includes(asString(row.status)))
      .reduce((sum, row) => sum + Number(row.count ?? 0), 0);

    const present = countFor("Present", "Late", "On Duty");
    const absent = countFor("Absent");
    const late = countFor("Late");
    const onTime = countFor("Present", "On Duty");
    const total = present + absent || 1;

    res.json({
      summary: {
        present,
        absent,
        rate: Math.round((present / total) * 100),
        onTime,
        late,
        halfDay: 0,
        onDuty: countFor("On Duty"),
        pendingOnDuty: countFor("On Duty Pending"),
      },
    });
  } catch (error) {
    req.log?.error({ err: error }, "Failed to fetch attendance summary");
    res.status(500).json({ error: "Unable to load attendance summary." });
  }
});

// POST /attendance/check-in - Record today's attendance
router.post("/attendance/check-in", requireAuth, async (req, res): Promise<void> => {
  const userId = req.authUser!.userId;
  const today = new Date().toISOString().slice(0, 10);
  const nowTime = new Date().toTimeString().slice(0, 5);

  try {
    const insertRes = await pool.query<DbRow>(`
      INSERT INTO attendance_records (user_id, attendance_date, status, check_in, total_hours)
      VALUES ($1, $2, 'Present', $3, 8.0)
      ON CONFLICT (user_id, attendance_date) DO UPDATE
      SET check_in = COALESCE(attendance_records.check_in, EXCLUDED.check_in),
          updated_at = NOW()
      RETURNING id, user_id, attendance_date, status, check_in, check_out, total_hours, edited_by, edited_at, notes
    `, [userId, today, nowTime]);

    res.json({ record: mapAttendance(insertRes.rows[0]) });
  } catch (error) {
    req.log?.error({ err: error }, "Check-in failed");
    res.status(500).json({ error: "Unable to record check-in." });
  }
});

// POST /attendance/on-duty - Employee/intern on-duty request
router.post("/attendance/on-duty", requireAuth, async (req, res): Promise<void> => {
  const userId = req.authUser!.userId;
  const date = asString(req.body?.date ?? req.body?.attendanceDate).trim();
  const reason = asString(req.body?.reason).trim();
  const supportingDocument = asString(req.body?.supportingDocument ?? req.body?.documentUrl).trim();

  if (!isValidDateString(date)) {
    res.status(400).json({ error: "A valid on-duty date is required." });
    return;
  }
  if (reason.length < 10) {
    res.status(400).json({ error: "Reason must be at least 10 characters." });
    return;
  }

  try {
    const existing = await pool.query<DbRow>(`
      SELECT id, status
      FROM attendance_records
      WHERE user_id = $1 AND attendance_date = $2::date
      LIMIT 1
    `, [userId, date]);

    if (existing.rows[0] && ["On Duty", "On Duty Pending", "Present", "Late"].includes(asString(existing.rows[0].status))) {
      res.status(409).json({ error: "An attendance or on-duty request already exists for this date." });
      return;
    }

    const notes = supportingDocument
      ? `On Duty Request: ${reason}\nDocument: ${supportingDocument}`
      : `On Duty Request: ${reason}`;

    const insertRes = await pool.query<DbRow>(`
      INSERT INTO attendance_records (user_id, attendance_date, status, total_hours, notes)
      VALUES ($1, $2::date, 'On Duty Pending', 0, $3)
      ON CONFLICT (user_id, attendance_date) DO UPDATE
      SET status = 'On Duty Pending',
          notes = EXCLUDED.notes,
          updated_at = NOW()
      RETURNING id, user_id, attendance_date, status, check_in, check_out, total_hours, edited_by, edited_at, notes
    `, [userId, date, notes]);

    await logAuditAction(userId, "REQUEST_ON_DUTY", "attendance_records", String(insertRes.rows[0].id), {
      date,
      reason,
      supportingDocument,
    });

    res.status(201).json({ record: mapAttendance(insertRes.rows[0]) });
  } catch (error) {
    req.log?.error({ err: error }, "On-duty request failed");
    res.status(500).json({ error: "Unable to submit on-duty request." });
  }
});

// PATCH /attendance/:id - Admin editing of attendance records
router.patch("/attendance/:id", requireAuth, requireRole(["ADMIN", "HR"]), async (req, res): Promise<void> => {
  const attendanceId = Number(req.params.id);
  if (!attendanceId) {
    res.status(400).json({ error: "Invalid attendance record ID." });
    return;
  }

  const status = req.body?.status !== undefined ? asString(req.body.status) : undefined;
  const checkIn = req.body?.checkIn !== undefined ? asString(req.body.checkIn) : undefined;
  const checkOut = req.body?.checkOut !== undefined ? asString(req.body.checkOut) : undefined;
  const totalHours = req.body?.totalHours !== undefined ? Number(req.body.totalHours) : undefined;
  const notes = req.body?.notes !== undefined ? asString(req.body.notes) : undefined;
  const correctionReason = asString(req.body?.reason ?? req.body?.correctionReason).trim();

  if (!correctionReason) {
    res.status(400).json({ error: "A correction reason is required." });
    return;
  }
  if (checkIn && checkOut) {
    const start = parseTimeMinutes(checkIn);
    const end = parseTimeMinutes(checkOut);
    if (start === null || end === null || end < start) {
      res.status(400).json({ error: "Check-out time must be after check-in time." });
      return;
    }
  }

  try {
    const updateRes = await pool.query<DbRow>(`
      UPDATE attendance_records
      SET status = COALESCE($1, status),
          check_in = COALESCE($2, check_in),
          check_out = COALESCE($3, check_out),
          total_hours = COALESCE($4, total_hours),
          notes = COALESCE($5, notes),
          edited_by = $6,
          edited_at = NOW(),
          updated_at = NOW()
      WHERE id = $7
      RETURNING id, user_id, attendance_date, status, check_in, check_out, total_hours, edited_by, edited_at, notes
    `, [status, checkIn, checkOut, totalHours, notes, req.authUser!.userId, attendanceId]);

    if (!updateRes.rows[0]) {
      res.status(404).json({ error: "Attendance record not found." });
      return;
    }

    const record = mapAttendance(updateRes.rows[0]);
    await logAuditAction(req.authUser!.userId, "EDIT_ATTENDANCE", "attendance_records", String(attendanceId), {
      status,
      checkIn,
      checkOut,
      totalHours,
      notes,
      correctionReason,
    });

    res.json({ record });
  } catch (error) {
    req.log?.error({ err: error }, "Failed to update attendance");
    res.status(500).json({ error: "Unable to update attendance record." });
  }
});

export default router;
