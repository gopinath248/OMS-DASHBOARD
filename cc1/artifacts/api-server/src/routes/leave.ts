import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import { requireAuth } from "../middlewares/auth";
import { emitToUser, emitToUsers } from "../lib/realtime";
import {
  calculateLeaveDuration,
  checkOverlappingLeave,
  getEmployeeLeaveBalance,
} from "../lib/leaveCalculator";
import { logAuditAction } from "../lib/auditLog";
import { resourceCodeFromId } from "../lib/resource-id";

const router: IRouter = Router();

type DbRow = Record<string, unknown>;
type Queryable = {
  query: typeof pool.query;
};

const REVIEWER_ROLES = ["SUPER_ADMIN", "ADMIN"];
const FINAL_STATUSES = new Set(["Approved", "Rejected"]);

function asString(value: unknown, fallback = "") {
  if (value === null || value === undefined) return fallback;
  return String(value);
}

function asDateString(value: unknown) {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

function normalizeLeaveType(value: unknown) {
  const raw = asString(value).trim();
  if (!raw) return "";
  return raw.endsWith("Leave") ? raw : `${raw} Leave`;
}

function normalizeStatus(value: unknown) {
  const status = asString(value).trim().toLowerCase();
  if (status === "approved") return "Approved";
  if (status === "rejected") return "Rejected";
  return "";
}

function parseTimeMinutes(value: unknown) {
  const raw = asString(value, "09:00").trim();
  if (!raw) return 9 * 60;
  const match = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?$/i);
  if (!match) return 9 * 60;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = (match[3] ?? "").toLowerCase();
  if (meridiem === "pm" && hours !== 12) hours += 12;
  if (meridiem === "am" && hours === 12) hours = 0;
  return Math.min(23 * 60 + 59, Math.max(0, hours * 60 + minutes));
}

function parseBoolean(value: unknown) {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value === 1;
  const normalized = asString(value).trim().toLowerCase();
  if (["true", "1", "yes", "y"].includes(normalized)) return true;
  if (["false", "0", "no", "n"].includes(normalized)) return false;
  return false;
}

function numericLeaveDuration(value: unknown, fallback = 0) {
  if (value === null || value === undefined || value === "") return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function singleDateDurationSelection(halfDayValue: unknown, halfDayPeriodValue: unknown): "full" | "half" | "" {
  const period = asString(halfDayPeriodValue).trim().toLowerCase();
  if (["full", "full day", "1", "1 day"].includes(period)) return "full";
  if (parseBoolean(halfDayValue) || ["half", "half day", "0.5", "0.5 day", "morning", "afternoon"].includes(period)) {
    return "half";
  }
  return "";
}

function deriveLeaveDuration(startDate: string, endDate: string, startTime: unknown, endTime: unknown, halfDay: boolean, explicitDuration?: unknown, explicitLeaveDays?: unknown) {
  const explicit = numericLeaveDuration(explicitLeaveDays, numericLeaveDuration(explicitDuration, NaN));
  if (Number.isFinite(explicit) && explicit > 0) return Number(explicit);

  if (halfDay) return 0.5;

  const normalizedStartTime = asString(startTime, "09:00");
  const normalizedEndTime = asString(endTime, "18:00");
  const start = new Date(`${startDate}T${normalizedStartTime}:00`);
  const end = new Date(`${endDate}T${normalizedEndTime}:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  if (end < start) return 0;

  const diffMs = end.getTime() - start.getTime();
  if (diffMs <= 0) return 0;

  const dayCount = diffMs / 86_400_000;
  const hours = Math.max(dayCount, 0.5);
  return Number(Math.max(hours, 0.5).toFixed(2));
}

function durationDays(startDate: string, endDate: string, halfDay: boolean, startTime?: unknown, endTime?: unknown, explicitDuration?: unknown, explicitLeaveDays?: unknown) {
  if (halfDay) return 0.5;
  if (!startDate || !endDate) return 0;
  if (startDate === endDate) {
    const explicit = numericLeaveDuration(explicitLeaveDays, numericLeaveDuration(explicitDuration, NaN));
    return Number.isFinite(explicit) && explicit > 0 ? Number(explicit) : 1;
  }
  const computed = deriveLeaveDuration(startDate, endDate, startTime ?? "09:00", endTime ?? "18:00", false, explicitDuration, explicitLeaveDays);
  return computed > 0 ? computed : 0;
}

function isReviewer(role: string) {
  return REVIEWER_ROLES.includes(role.toUpperCase());
}

function isAdmin(role: string) {
  return role.toUpperCase() === "ADMIN";
}

async function reviewerUserIds(excludeUserId?: string) {
  const result = await pool.query<{ user_id: string }>(
    "SELECT user_id FROM users WHERE role = ANY($1::user_role[]) AND status = 'Active' AND ($2::text IS NULL OR user_id <> $2)",
    [REVIEWER_ROLES, excludeUserId ?? null],
  );
  return result.rows.map((row) => row.user_id);
}

async function insertNotifications(db: Queryable, userIds: string[], title: string, message: string, category = "Leave") {
  const uniqueUserIds = [...new Set(userIds)].filter(Boolean);
  if (!uniqueUserIds.length) return [];

  const result = await db.query<DbRow>(`
    INSERT INTO notifications (user_id, title, message, category)
    SELECT user_id, $2, $3, $4
    FROM unnest($1::text[]) AS user_id
    RETURNING id, user_id, title, message, category, read_at, created_at
  `, [uniqueUserIds, title, message, category]);

  return result.rows;
}

async function insertLeaveChannelActivity(db: Queryable, message: string, actorUserId: string | null) {
  const result = await db.query<{ id: number }>(`
    INSERT INTO chat_messages (conversation_id, sender_id, body, message_type)
    VALUES ('channel:leave-requests', $1, $2, 'system')
    RETURNING id
  `, [actorUserId, message]);
  return result.rows[0]?.id ?? null;
}

function mapLeave(row: DbRow) {
  const startDate = asDateString(row.start_date);
  const endDate = asDateString(row.end_date);
  const halfDayPeriod = asString(row.half_day_period);
  const selectedFullDay = halfDayPeriod.trim().toLowerCase() === "full day";
  const halfDay = Boolean(row.half_day) && !selectedFullDay;
  const role = asString(row.role, "EMPLOYEE").toUpperCase();
  const applicantId = asString(row.employee_code) || asString(row.trainee_code) || asString(row.user_id);
  const duration = selectedFullDay && startDate === endDate
    ? 1
    : durationDays(startDate, endDate, halfDay, row.start_time, row.end_time, row.duration ?? row.leave_days ?? undefined, row.leave_days ?? undefined);

  return {
    id: String(row.id),
    userId: asString(row.user_id),
    applicantId,
    applicantRole: role,
    internName: asString(row.full_name),
    employeeName: asString(row.full_name),
    employeeId: applicantId,
    resourceId: asString(row.resource_id),
    resourceCode: row.resource_id ? resourceCodeFromId(asString(row.resource_id)) : "",
    email: asString(row.email),
    type: asString(row.leave_type),
    startDate,
    endDate,
    reason: asString(row.reason),
    status: asString(row.status, "Pending"),
    duration,
    halfDay,
    halfDayPeriod,
    submittedAt: row.created_at instanceof Date ? row.created_at.toISOString() : asString(row.created_at),
    decidedBy: asString(row.decided_by),
    decidedAt: row.decided_at instanceof Date ? row.decided_at.toISOString() : asString(row.decided_at),
    rejectionReason: asString(row.decision_reason),
  };
}

async function findLeaveRows(viewerUserId: string, viewerRole: string, scope: "all" | "mine" = "all") {
  const params: unknown[] = [];
  let where = "";

  if (scope === "mine" || !isReviewer(viewerRole)) {
    params.push(viewerUserId);
    where = "WHERE lr.user_id = $1";
  }

  const result = await pool.query<DbRow>(`
    SELECT lr.id, lr.user_id, lr.leave_type, lr.start_date, lr.end_date, lr.start_time, lr.end_time,
           lr.reason, lr.status, lr.duration, lr.leave_days, lr.decided_by, lr.decision_reason,
           lr.decided_at, lr.created_at, lr.updated_at, lr.half_day, lr.half_day_period,
           u.full_name, u.email, u.role::text AS role,
           e.employee_code, e.resource_id, t.trainee_code
    FROM leave_requests lr
    JOIN users u ON u.user_id = lr.user_id
    LEFT JOIN employees e ON e.user_id = lr.user_id
    LEFT JOIN trainees t ON t.user_id = lr.user_id
    ${where}
    ORDER BY lr.created_at DESC, lr.id DESC
  `, params);

  return result.rows.map(mapLeave);
}

async function findLeaveById(id: number) {
  const result = await pool.query<DbRow>(`
    SELECT lr.id, lr.user_id, lr.leave_type, lr.start_date, lr.end_date, lr.start_time, lr.end_time,
           lr.reason, lr.status, lr.duration, lr.leave_days, lr.decided_by, lr.decision_reason,
           lr.decided_at, lr.created_at, lr.updated_at, lr.half_day, lr.half_day_period,
           u.full_name, u.email, u.role::text AS role,
           e.employee_code, e.resource_id, t.trainee_code
    FROM leave_requests lr
    JOIN users u ON u.user_id = lr.user_id
    LEFT JOIN employees e ON e.user_id = lr.user_id
    LEFT JOIN trainees t ON t.user_id = lr.user_id
    WHERE lr.id = $1
  `, [id]);

  return result.rows[0] ? mapLeave(result.rows[0]) : null;
}

router.get("/leave-requests", requireAuth, async (req, res): Promise<void> => {
  try {
    const scope = req.query.scope === "mine" ? "mine" : "all";
    const leaves = await findLeaveRows(req.authUser!.userId, req.authUser!.role, scope);
    res.json({ leaveRequests: leaves });
  } catch (error) {
    req.log?.error({ err: error }, "Leave request lookup failed");
    res.status(503).json({ error: "Unable to load leave requests from the database." });
  }
});

// GET /leave-requests/balance - View balance for authenticated user or specified user
router.get("/leave-requests/balance", requireAuth, async (req, res): Promise<void> => {
  const viewerUserId = req.authUser!.userId;
  const viewerRole = req.authUser!.role;
  const targetUserId = (viewerRole === "ADMIN" || viewerRole === "HR" || viewerRole === "MANAGER") && req.query.userId
    ? asString(req.query.userId)
    : viewerUserId;

  try {
    const balance = await getEmployeeLeaveBalance(targetUserId);
    res.json({ balance });
  } catch (error) {
    req.log?.error({ err: error }, "Failed to fetch leave balance");
    res.status(500).json({ error: "Unable to calculate leave balance." });
  }
});

// POST /leave-requests/calculate - Calculate working days, duration, and holidays
router.post("/leave-requests/calculate", requireAuth, async (req, res): Promise<void> => {
  const startDate = asString(req.body?.startDate).trim();
  const endDate = asString(req.body?.endDate).trim();
  const halfDay = Boolean(req.body?.halfDay);

  if (!startDate || !endDate) {
    res.status(400).json({ error: "Start date and end date are required." });
    return;
  }

  try {
    const calculation = await calculateLeaveDuration(startDate, endDate, halfDay, true);
    res.json({ calculation });
  } catch (error) {
    req.log?.error({ err: error }, "Failed to calculate leave");
    res.status(500).json({ error: "Unable to calculate leave duration." });
  }
});

router.post("/leave-requests", requireAuth, async (req, res): Promise<void> => {
  const leaveType = normalizeLeaveType(req.body?.type ?? req.body?.leaveType);
  const startDate = asString(req.body?.startDate).trim();
  const endDate = asString(req.body?.endDate).trim();
  const startTime = asString(req.body?.startTime ?? req.body?.start_time, "09:00").trim() || "09:00";
  const endTime = asString(req.body?.endTime ?? req.body?.end_time, "18:00").trim() || "18:00";
  const reason = asString(req.body?.reason).trim();
  const requestedHalfDay = req.body?.halfDay ?? req.body?.half_day;
  const requestedHalfDayPeriod = req.body?.halfDayPeriod ?? req.body?.half_day_period;

  // Support Admin / HR applying on behalf of an employee
  const isPrivileged = req.authUser!.role === "SUPER_ADMIN" || req.authUser!.role === "ADMIN" || req.authUser!.role === "HR" || req.authUser!.role === "MANAGER";
  const requestedTargetUserId = asString(req.body?.userId ?? req.body?.employeeUserId ?? req.body?.employeeId).trim();
  let targetUserId = req.authUser!.userId;

  if (isPrivileged && requestedTargetUserId) {
    // verify user exists
    const userLookup = await pool.query<{ user_id: string }>(`
      SELECT u.user_id FROM users u
      LEFT JOIN employees e ON e.user_id = u.user_id
      WHERE u.user_id = $1 OR e.employee_code = $1
      LIMIT 1
    `, [requestedTargetUserId]);
    if (userLookup.rows[0]) {
      targetUserId = userLookup.rows[0].user_id;
    }
  }

  if (!leaveType || !startDate || !endDate || !reason) {
    res.status(400).json({ error: "Leave type, start date, end date, and reason are required." });
    return;
  }
  if (endDate < startDate) {
    res.status(400).json({ error: "End date must be after start date." });
    return;
  }
  if (startDate === endDate && endTime && startTime && parseTimeMinutes(endTime) < parseTimeMinutes(startTime)) {
    res.status(400).json({ error: "End time must be after start time on the same day." });
    return;
  }
  if (reason.length < 15) {
    res.status(400).json({ error: "Reason must be at least 15 characters." });
    return;
  }

  // Check overlapping leave
  const overlapCheck = await checkOverlappingLeave(targetUserId, startDate, endDate);
  if (overlapCheck.hasOverlap) {
    res.status(400).json({ error: "You already have an active leave request covering this period." });
    return;
  }

  const isSingleDate = startDate === endDate;
  const durationSelection = isSingleDate ? singleDateDurationSelection(requestedHalfDay, requestedHalfDayPeriod) : "";
  if (isSingleDate && !durationSelection) {
    res.status(400).json({ error: "Leave duration is required for a single-date request." });
    return;
  }

  const halfDay = isSingleDate && durationSelection === "half";
  const halfDayPeriod = isSingleDate
    ? (halfDay ? "Half Day" : "Full Day")
    : null;

  // Use calculation service
  const calc = await calculateLeaveDuration(startDate, endDate, halfDay, true);
  const finalDuration = calc.duration;

  if (!Number.isFinite(finalDuration) || finalDuration <= 0) {
    res.status(400).json({ error: "Leave duration must be greater than zero." });
    return;
  }

  // Check leave balance
  const currentBalance = await getEmployeeLeaveBalance(targetUserId);
  if (finalDuration > currentBalance.available) {
    res.status(400).json({
      error: `Insufficient leave balance. You have ${currentBalance.available} days available, but requested ${finalDuration} days.`
    });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const inserted = await client.query<{ id: number }>(`
      INSERT INTO leave_requests (user_id, leave_type, start_date, end_date, start_time, end_time, reason, half_day, half_day_period, duration, leave_days)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING id
    `, [targetUserId, leaveType, startDate, endDate, startTime, endTime, reason, halfDay, halfDayPeriod, finalDuration, finalDuration]);

    const reviewers = await reviewerUserIds(req.authUser!.userId);
    const applicantName = req.authUser!.fullName;
    const title = "Leave request submitted";
    const notificationMessage = `${applicantName} submitted a ${leaveType} request for ${finalDuration} day(s).`;
    const notifications = await insertNotifications(client, reviewers, title, notificationMessage);
    await insertLeaveChannelActivity(client, `A leave request was submitted by ${applicantName} (${finalDuration} days) and is awaiting review.`, req.authUser!.userId);

    await client.query("COMMIT");

    const leave = await findLeaveById(inserted.rows[0].id);
    const payload = { leave, notifications };
    emitToUsers(reviewers, "leave_request_created", payload);
    notifications.forEach((notification) => {
      emitToUser(asString(notification.user_id), "notification_created", notification);
    });

    await logAuditAction(req.authUser!.userId, "SUBMIT_LEAVE", "leave_requests", String(inserted.rows[0].id), {
      targetUserId,
      leaveType,
      startDate,
      endDate,
      duration: finalDuration,
    });

    res.status(201).json({ leaveRequest: leave });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    req.log?.error({ err: error }, "Leave request creation failed");
    res.status(503).json({ error: "Unable to submit leave request." });
  } finally {
    client.release();
  }
});

// PATCH /leave-requests/:id - Edit pending request
router.patch("/leave-requests/:id", requireAuth, async (req, res): Promise<void> => {
  const leaveId = Number(req.params.id);
  if (!leaveId) {
    res.status(400).json({ error: "Invalid leave ID." });
    return;
  }

  const current = await findLeaveById(leaveId);
  if (!current) {
    res.status(404).json({ error: "Leave request not found." });
    return;
  }

  const viewerUserId = req.authUser!.userId;
  const viewerRole = req.authUser!.role;
  const isOwner = current.userId === viewerUserId;
  const isAdminUser = viewerRole === "SUPER_ADMIN" || viewerRole === "ADMIN" || viewerRole === "HR";

  if (!isOwner && !isAdminUser) {
    res.status(403).json({ error: "You are not authorized to edit this leave request." });
    return;
  }

  if (current.status !== "Pending") {
    res.status(400).json({ error: `Cannot edit a leave request with status "${current.status}". Only pending requests can be modified.` });
    return;
  }

  const leaveType = req.body?.type || req.body?.leaveType ? normalizeLeaveType(req.body.type || req.body.leaveType) : current.type;
  const startDate = asString(req.body?.startDate).trim() || current.startDate;
  const endDate = asString(req.body?.endDate).trim() || current.endDate;
  const reason = asString(req.body?.reason).trim() || current.reason;
  const halfDay = req.body?.halfDay !== undefined ? Boolean(req.body.halfDay) : current.halfDay;

  if (endDate < startDate) {
    res.status(400).json({ error: "End date must be after start date." });
    return;
  }

  const overlap = await checkOverlappingLeave(current.userId, startDate, endDate, leaveId);
  if (overlap.hasOverlap) {
    res.status(400).json({ error: "This revised period overlaps with another active leave request." });
    return;
  }

  const calc = await calculateLeaveDuration(startDate, endDate, halfDay, true);
  const finalDuration = calc.duration;

  const balance = await getEmployeeLeaveBalance(current.userId);
  if (finalDuration > balance.available + current.duration) {
    res.status(400).json({ error: `Insufficient leave balance. You have ${balance.available} days available.` });
    return;
  }

  try {
    await pool.query(`
      UPDATE leave_requests
      SET leave_type = $1, start_date = $2, end_date = $3, reason = $4,
          half_day = $5, duration = $6, leave_days = $6, updated_at = NOW()
      WHERE id = $7
    `, [leaveType, startDate, endDate, reason, halfDay, finalDuration, leaveId]);

    const updated = await findLeaveById(leaveId);
    await logAuditAction(viewerUserId, "EDIT_LEAVE", "leave_requests", String(leaveId), {
      oldDuration: current.duration,
      newDuration: finalDuration,
    });

    res.json({ leaveRequest: updated });
  } catch (error) {
    req.log?.error({ err: error }, "Failed to update leave request");
    res.status(500).json({ error: "Unable to update leave request." });
  }
});

// POST /leave-requests/:id/cancel - Cancel pending or approved request
router.post("/leave-requests/:id/cancel", requireAuth, async (req, res): Promise<void> => {
  const leaveId = Number(req.params.id);
  if (!leaveId) {
    res.status(400).json({ error: "Invalid leave ID." });
    return;
  }

  const current = await findLeaveById(leaveId);
  if (!current) {
    res.status(404).json({ error: "Leave request not found." });
    return;
  }

  const viewerUserId = req.authUser!.userId;
  const isOwner = current.userId === viewerUserId;
  const isAdminUser = req.authUser!.role === "SUPER_ADMIN" || req.authUser!.role === "ADMIN" || req.authUser!.role === "HR";

  if (!isOwner && !isAdminUser) {
    res.status(403).json({ error: "You are not authorized to cancel this leave request." });
    return;
  }

  if (current.status === "Cancelled") {
    res.status(400).json({ error: "Leave request is already cancelled." });
    return;
  }

  try {
    await pool.query(`
      UPDATE leave_requests
      SET status = 'Cancelled', updated_at = NOW()
      WHERE id = $1
    `, [leaveId]);

    const updated = await findLeaveById(leaveId);
    await logAuditAction(viewerUserId, "CANCEL_LEAVE", "leave_requests", String(leaveId), { previousStatus: current.status });

    const reviewers = await reviewerUserIds();
    emitToUsers(reviewers, "leave_request_rejected", { leave: updated });
    emitToUser(current.userId, "leave_request_rejected", { leave: updated });

    res.json({ leaveRequest: updated, message: "Leave request cancelled." });
  } catch (error) {
    req.log?.error({ err: error }, "Failed to cancel leave request");
    res.status(500).json({ error: "Unable to cancel leave request." });
  }
});

router.patch("/leave-requests/:id/status", requireAuth, async (req, res): Promise<void> => {
  const leaveId = Number(req.params.id);
  const status = normalizeStatus(req.body?.status);
  const decisionReason = asString(req.body?.reason ?? req.body?.decisionReason).trim() || null;

  if (!Number.isInteger(leaveId) || leaveId <= 0 || !FINAL_STATUSES.has(status)) {
    res.status(400).json({ error: "A valid leave ID and final status are required." });
    return;
  }
  if (status === "Rejected" && !decisionReason) {
    res.status(400).json({ error: "A rejection reason is required." });
    return;
  }
  if (!isAdmin(req.authUser!.role)) {
    res.status(403).json({ error: "You are not allowed to process leave requests." });
    return;
  }

  const current = await findLeaveById(leaveId);
  if (!current) {
    res.status(404).json({ error: "Leave request not found." });
    return;
  }
  if (current.userId === req.authUser!.userId) {
    res.status(403).json({ error: "You cannot approve or reject your own leave request." });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`
      UPDATE leave_requests
      SET status = $1,
          decided_by = $2,
          decision_reason = $3,
          decided_at = NOW(),
          updated_at = NOW()
      WHERE id = $4
    `, [status, req.authUser!.userId, decisionReason, leaveId]);

    const title = status === "Approved" ? "Leave request approved" : "Leave request rejected";
    const applicantMessage = status === "Approved"
      ? `Your ${current.type} request has been approved.`
      : `Your ${current.type} request has been rejected.`;
    const notifications = await insertNotifications(client, [current.userId], title, applicantMessage);
    await insertLeaveChannelActivity(client, `A leave request was ${status.toLowerCase()}.`, req.authUser!.userId);
    await client.query("COMMIT");

    const leave = await findLeaveById(leaveId);
    const eventName = status === "Approved" ? "leave_request_approved" : "leave_request_rejected";
    const reviewers = await reviewerUserIds();
    emitToUser(current.userId, eventName, { leave, notifications });
    emitToUsers(reviewers, eventName, { leave });
    notifications.forEach((notification) => {
      emitToUser(asString(notification.user_id), "notification_created", notification);
    });

    await logAuditAction(req.authUser!.userId, status === "Approved" ? "APPROVE_LEAVE" : "REJECT_LEAVE", "leave_requests", String(leaveId), {
      decisionReason,
      applicantUserId: current.userId,
    });

    res.json({ leaveRequest: leave });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    req.log?.error({ err: error }, "Leave request status update failed");
    res.status(503).json({ error: "Unable to update leave request status." });
  } finally {
    client.release();
  }
});

export default router;
