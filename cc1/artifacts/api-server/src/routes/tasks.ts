import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";
import { emitToAll, emitToUser } from "../lib/realtime";
import {
  canTransitionWorkItem,
  formatWorkItemId,
  isValidWorkItemStatus,
  nextAvailableTaskSequence,
  nextAvailableWorkItemSequence,
  normalizeWorkItemType,
  taskIdForSequence,
  type WorkItemType,
  workItemIdForSequence,
  workItemYearMonth,
  WORK_ITEM_STATUSES,
} from "../lib/work-items";

const router: IRouter = Router();
const TASK_ID_LOCK_NAMESPACE = 0x434347;

type DbRow = Record<string, unknown>;
type Queryable = {
  query: typeof pool.query;
};

const VALID_PRIORITIES = new Set(["Low", "Medium", "High", "Critical"]);

function asString(value: unknown, fallback = "") {
  if (value === null || value === undefined) return fallback;
  return String(value);
}

function normalizePriority(value: unknown) {
  const priority = asString(value, "Medium").trim();
  return VALID_PRIORITIES.has(priority) ? priority : "Medium";
}

function normalizeOptionalNumber(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function normalizeDueAt(value: unknown) {
  const raw = asString(value).trim();
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : raw;
}

function asDateString(value: unknown) {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

function mapTask(row: DbRow) {
  const workItemType = normalizeWorkItemType(row.work_item_type) ?? "TASK";
  return {
    id: String(row.id),
    itemId: formatWorkItemId(row.id, workItemType, row.created_at, row.work_item_id),
    workItemType,
    title: asString(row.title),
    description: asString(row.description),
    assignedTo: asString(row.assigned_name),
    assignedToUserId: asString(row.assigned_to),
    createdByUserId: asString(row.created_by),
    createdBy: asString(row.created_by_name),
    projectId: asString(row.project_id),
    projectName: asString(row.project_name),
    sprintId: row.sprint_id === null || row.sprint_id === undefined ? null : String(row.sprint_id),
    priority: asString(row.priority, "Medium"),
    severity: asString(row.severity),
    stepsToReproduce: asString(row.steps_to_reproduce),
    expectedResult: asString(row.expected_result),
    actualResult: asString(row.actual_result),
    startDate: asDateString(row.start_date),
    dueDate: asDateString(row.due_at),
    status: asString(row.status, "To Do"),
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : asString(row.created_at),
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : asString(row.updated_at),
    version: asString(row.row_version),
    attachments: 0,
  };
}

async function canAccessProject(db: Queryable, projectId: number, userId: string, role: string) {
  if (isAdminLikeRole(role)) return true;
  const result = await db.query<{ count: number }>(
    "SELECT count(*)::int AS count FROM project_members WHERE project_id = $1 AND user_id = $2",
    [projectId, userId],
  );
  return Boolean(result.rows[0]?.count);
}

function isAdminLikeRole(role: string) {
  return ["SUPER_ADMIN", "ADMIN", "HR", "MANAGER"].includes(role.toUpperCase());
}

function hasAdminOnlyPatchFields(body: Record<string, unknown>) {
  return ["title", "description", "assignedTo", "assignedToUserId", "priority", "dueDate", "dueAt", "projectId", "sprintId", "workItemType", "severity", "stepsToReproduce", "expectedResult", "actualResult", "startDate"].some((key) =>
    body[key] !== undefined
  );
}

async function findAdminEmployeeAssignee(db: Queryable, value: unknown) {
  const assignee = asString(value).trim();
  if (!assignee) return null;

  const result = await db.query<DbRow>(`
    SELECT u.user_id, u.full_name
    FROM employees e
    JOIN users u ON u.user_id = e.user_id
    WHERE e.status = 'Active'
      AND u.status = 'Active'
      AND u.role = 'EMPLOYEE'::user_role
      AND (
        lower(u.full_name) = lower($1)
        OR lower(e.employee_code) = lower($1)
        OR lower(u.user_id) = lower($1)
      )
    LIMIT 1
  `, [assignee]);

  return result.rows[0] ?? null;
}

async function findEmployeeInternAssignee(db: Queryable, value: unknown, employeeUserId: string) {
  const assignee = asString(value).trim();
  if (!assignee) return null;

  const result = await db.query<DbRow>(`
    WITH current_employee AS (
      SELECT e.employee_code, e.user_id, u.full_name
      FROM employees e
      JOIN users u ON u.user_id = e.user_id
      WHERE e.user_id = $2
      LIMIT 1
    )
    SELECT u.user_id, u.full_name
    FROM trainees t
    JOIN users u ON u.user_id = t.user_id
    CROSS JOIN current_employee ce
    WHERE t.status = 'Active'
      AND u.status = 'Active'
      AND (
        lower(u.full_name) = lower($1)
        OR lower(t.trainee_code) = lower($1)
        OR lower(u.user_id) = lower($1)
      )
      AND (
        lower(COALESCE(t.manager, '')) IN (
          lower(ce.full_name),
          lower(ce.employee_code),
          lower(ce.user_id)
        )
        OR EXISTS (
          SELECT 1
          FROM project_members intern_member
          JOIN project_members employee_member
            ON employee_member.project_id = intern_member.project_id
           AND employee_member.user_id = ce.user_id
          WHERE intern_member.user_id = t.user_id
        )
      )
    LIMIT 1
  `, [assignee, employeeUserId]);

  return result.rows[0] ?? null;
}

async function findAssignableUser(db: Queryable, value: unknown, actorRole: string, actorUserId: string) {
  if (actorRole === "EMPLOYEE") return findEmployeeInternAssignee(db, value, actorUserId);
  if (isAdminLikeRole(actorRole)) return findAdminEmployeeAssignee(db, value);
  return null;
}

async function loadTask(db: Queryable, taskId: number) {
  const result = await db.query<DbRow>(`
    SELECT t.id, t.work_item_id, t.xmin::text AS row_version, t.project_id, t.sprint_id, t.title, t.description, t.status, t.priority,
           t.work_item_type, t.severity, t.steps_to_reproduce, t.expected_result, t.actual_result,
           t.start_date, t.due_at, t.assigned_to, t.created_by, t.created_at, t.updated_at,
           u.full_name AS assigned_name, p.name AS project_name, creator.full_name AS created_by_name
    FROM tasks t
    LEFT JOIN users u ON u.user_id = t.assigned_to
    LEFT JOIN projects p ON p.id = t.project_id
    LEFT JOIN users creator ON creator.user_id = t.created_by
    WHERE t.id = $1
  `, [taskId]);
  return result.rows[0] ?? null;
}

router.get("/tasks", requireAuth, async (req, res): Promise<void> => {
  const projectId = normalizeOptionalNumber(req.query.projectId);
  if (projectId === null) {
    res.status(400).json({ error: "A valid projectId is required." });
    return;
  }
  const workItemType = req.query.type === undefined ? null : normalizeWorkItemType(req.query.type);
  if (req.query.type !== undefined && !workItemType) {
    res.status(400).json({ error: "A valid work-item type is required." });
    return;
  }
  try {
    if (!(await canAccessProject(pool, projectId, req.authUser!.userId, req.authUser!.role))) {
      res.status(403).json({ error: "You do not have access to this project." });
      return;
    }

    const values: unknown[] = [projectId];
    let where = "t.project_id = $1";
    if (workItemType) {
      values.push(workItemType);
      where += ` AND t.work_item_type = $${values.length}`;
    }
    const search = asString(req.query.search).trim();
    if (search) {
      values.push(`%${search}%`);
      where += ` AND (t.title ILIKE $${values.length} OR t.description ILIKE $${values.length})`;
    }

    const result = await pool.query<DbRow>(`
      SELECT t.id, t.work_item_id, t.xmin::text AS row_version, t.project_id, t.sprint_id, t.title, t.description, t.status, t.priority,
             t.work_item_type, t.severity, t.steps_to_reproduce, t.expected_result, t.actual_result,
             t.start_date, t.due_at, t.assigned_to, t.created_by, t.created_at, t.updated_at,
             u.full_name AS assigned_name, p.name AS project_name, creator.full_name AS created_by_name
      FROM tasks t
      LEFT JOIN users u ON u.user_id = t.assigned_to
      LEFT JOIN projects p ON p.id = t.project_id
      LEFT JOIN users creator ON creator.user_id = t.created_by
      WHERE ${where}
      ORDER BY t.created_at DESC, t.id DESC
    `, values);
    res.json({ tasks: result.rows.map(mapTask) });
  } catch (error) {
    req.log?.error({ err: error }, "Project task lookup failed");
    res.status(503).json({ error: "Unable to load project work items." });
  }
});

router.get("/tasks/:id", requireAuth, async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id === 0) {
    res.status(400).json({ error: "A valid task id is required." });
    return;
  }
  try {
    const row = await loadTask(pool, id);
    if (!row) {
      res.status(404).json({ error: "Task not found." });
      return;
    }
    const projectId = normalizeOptionalNumber(row.project_id);
    if (projectId === null || !(await canAccessProject(pool, projectId, req.authUser!.userId, req.authUser!.role))) {
      res.status(403).json({ error: "You do not have access to this project." });
      return;
    }
    res.json({ task: mapTask(row) });
  } catch (error) {
    req.log?.error({ err: error }, "Task lookup failed");
    res.status(503).json({ error: "Unable to load task." });
  }
});

async function resolveTaskProjectSprint(db: Queryable, projectId: number | null, sprintId: number | null) {
  if (projectId !== null) {
    const project = await db.query<{ id: number }>("SELECT id FROM projects WHERE id = $1", [projectId]);
    if (!project.rows[0]) return { projectId, error: "The selected project does not exist." };
  }

  if (sprintId !== null) {
    const sprint = await db.query<DbRow>(
      "SELECT project_id FROM sprints WHERE id = $1 FOR KEY SHARE",
      [sprintId],
    );
    if (!sprint.rows[0]) return { projectId, error: "The selected sprint does not exist." };

    const sprintProjectId = normalizeOptionalNumber(sprint.rows[0].project_id);
    if (sprintProjectId === null || (projectId !== null && projectId !== sprintProjectId)) {
      return { projectId, error: "The selected sprint must belong to the selected project." };
    }
    return { projectId: sprintProjectId, error: null };
  }

  return { projectId, error: null };
}

async function insertNotification(db: Queryable, userId: string, task: DbRow, assignedBy: string) {
  const projectName = asString(task.project_name);
  const result = await db.query<DbRow>(`
    INSERT INTO notifications (user_id, title, message, category)
    VALUES ($1, $2, $3, 'Task')
    RETURNING id, user_id, title, message, category, read_at, created_at
  `, [
    userId,
    "New Task Assigned",
    `Task ID ${mapTask(task).itemId}. ${assignedBy} assigned: ${asString(task.title)}. Assigned by: ${assignedBy}.${projectName ? ` Project: ${projectName}.` : ""}`,
  ]);

  return result.rows[0] ?? null;
}

async function insertProjectMoveNotification(
  db: Queryable,
  userId: string,
  task: DbRow,
  fromProject: string,
  toProject: string,
  movedBy: string,
) {
  const result = await db.query<DbRow>(`
    INSERT INTO notifications (user_id, title, message, category)
    VALUES ($1, $2, $3, 'Task')
    RETURNING id, user_id, title, message, category, read_at, created_at
  `, [
    userId,
    "Task Project Moved",
    `Task ID ${mapTask(task).itemId}. ${movedBy} moved task: ${asString(task.title)}. Project moved: ${fromProject || "Unassigned"} -> ${toProject || "Unassigned"}.`,
  ]);

  return result.rows[0] ?? null;
}

async function insertTaskStatusAudit(
  db: Queryable,
  task: DbRow,
  previousStatus: string,
  nextStatus: string,
  reason: string,
  actorUserId: string,
  actorName: string,
) {
  await db.query(`
    INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata)
    VALUES ($1, 'task_status_changed', 'task', $2, $3::jsonb)
  `, [
    actorUserId,
    String(task.id),
    JSON.stringify({
      taskId: String(task.id),
      taskTitle: asString(task.title),
      previousStatus,
      newStatus: nextStatus,
      reason,
      changedBy: actorName,
    }),
  ]);
}

router.post("/tasks", requireAuth, async (req, res): Promise<void> => {
  const actorRole = req.authUser!.role;
  if (actorRole === "INTERN") {
    res.status(403).json({ error: "Interns cannot create tasks." });
    return;
  }

  const title = asString(req.body?.title).trim();
  const description = asString(req.body?.description);
  const priority = normalizePriority(req.body?.priority);
  const workItemType = normalizeWorkItemType(req.body?.workItemType);
  const status = asString(req.body?.status ?? req.body?.column, "To Do").trim();
  const dueAtValue = req.body?.dueDate ?? req.body?.dueAt;
  const dueAt = normalizeDueAt(dueAtValue);
  const startDate = normalizeDueAt(req.body?.startDate);
  let projectId = normalizeOptionalNumber(req.body?.projectId);
  const sprintId = normalizeOptionalNumber(req.body?.sprintId);
  const hasProjectId = req.body?.projectId !== undefined && req.body.projectId !== null && req.body.projectId !== "";
  const hasSprintId = req.body?.sprintId !== undefined && req.body.sprintId !== null && req.body.sprintId !== "";

  if (!title) {
    res.status(400).json({ error: "Task title is required." });
    return;
  }
  if (!workItemType) {
    res.status(400).json({ error: "Select a valid work-item type." });
    return;
  }
  if (!isValidWorkItemStatus(workItemType, status)) {
    res.status(400).json({ error: `Invalid status for ${workItemType.toLowerCase()} items.` });
    return;
  }
  if (req.body?.startDate && !startDate) {
    res.status(400).json({ error: "Start date must be a valid date." });
    return;
  }
  if (workItemType === "BUG" && !asString(req.body?.stepsToReproduce).trim()) {
    res.status(400).json({ error: "Steps to reproduce are required for bugs." });
    return;
  }
  if ((hasProjectId && projectId === null) || (hasSprintId && sprintId === null)) {
    res.status(400).json({ error: "Project and sprint IDs must be positive integers." });
    return;
  }
  if (projectId === null && sprintId === null) {
    res.status(400).json({ error: "A project is required for work items." });
    return;
  }
  if (dueAtValue && !dueAt) {
    res.status(400).json({ error: "Due date must be valid." });
    return;
  }
  if (req.body?.priority !== undefined && !VALID_PRIORITIES.has(asString(req.body.priority).trim())) {
    res.status(400).json({ error: "Select a valid priority." });
    return;
  }
  if (req.body?.severity && !VALID_PRIORITIES.has(asString(req.body.severity).trim())) {
    res.status(400).json({ error: "Select a valid severity." });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    let taskId: number | null = null;
    let workItemId: string | null = null;
    let taskCreatedAt: Date | null = null;

    if (workItemType === "TASK" || workItemType === "TICKET") {
      const timestampResult = await client.query<{ created_at: Date }>("SELECT NOW() AS created_at");
      taskCreatedAt = timestampResult.rows[0]?.created_at;
      if (!(taskCreatedAt instanceof Date) || Number.isNaN(taskCreatedAt.getTime())) {
        throw new Error("Unable to determine the task creation month.");
      }

      const yearMonth = workItemYearMonth(taskCreatedAt);
      await client.query("SELECT pg_advisory_xact_lock($1, $2)", [TASK_ID_LOCK_NAMESPACE, yearMonth]);

      const monthStart = new Date(Date.UTC(taskCreatedAt.getUTCFullYear(), taskCreatedAt.getUTCMonth(), 1));
      const nextMonthStart = new Date(Date.UTC(taskCreatedAt.getUTCFullYear(), taskCreatedAt.getUTCMonth() + 1, 1));
      const existing = await client.query<{ id: number; work_item_id: string | null }>(`
        SELECT id, work_item_id
        FROM tasks
        WHERE (work_item_type = $1 OR ($1 = 'TASK' AND id < 0))
          AND created_at >= $2
          AND created_at < $3
      `, [workItemType, monthStart, nextMonthStart]);
      const sequence = workItemType === "TASK"
        ? nextAvailableTaskSequence(existing.rows.map(row => row.id), yearMonth)
        : nextAvailableWorkItemSequence(
          existing.rows.map(row => row.work_item_id ?? row.id),
          yearMonth,
          workItemType,
        );
      if (sequence === null) {
        throw new Error("All task IDs for the current month have been allocated.");
      }
      if (workItemType === "TASK") {
        taskId = taskIdForSequence(yearMonth, sequence);
      } else {
        workItemId = workItemIdForSequence(yearMonth, sequence, workItemType);
      }
    }

    const relationship = await resolveTaskProjectSprint(client, projectId, sprintId);
    if (relationship.error) {
      await client.query("ROLLBACK");
      res.status(400).json({ error: relationship.error });
      return;
    }
    projectId = relationship.projectId;

    if (projectId !== null && !(await canAccessProject(client, projectId, req.authUser!.userId, actorRole))) {
      await client.query("ROLLBACK");
      res.status(403).json({ error: "You do not have access to this project." });
      return;
    }

    const assignee = await findAssignableUser(
      client,
      req.body?.assignedToUserId ?? req.body?.assignedTo,
      actorRole,
      req.authUser!.userId,
    );
    if (!assignee) {
      await client.query("ROLLBACK");
      res.status(400).json({
        error: actorRole === "EMPLOYEE"
          ? "Select an active intern assigned to you."
          : "Select an active employee for Assign To.",
      });
      return;
    }

    if (taskId !== null) {
      // Preserve the legacy serial sequence consumed by task inserts.
      await client.query("SELECT nextval(pg_get_serial_sequence('tasks', 'id'))");
    }

    const created = await client.query<DbRow>(`
      INSERT INTO tasks (
        id, work_item_id, project_id, sprint_id, title, description, status, priority, work_item_type,
        severity, steps_to_reproduce, expected_result, actual_result, start_date,
        assigned_to, created_by, updated_by, due_at, created_at
      )
      VALUES (
        COALESCE($1::integer, nextval(pg_get_serial_sequence('tasks', 'id'))::integer),
        $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $16, $17,
        COALESCE($18::timestamptz, NOW())
      )
      RETURNING id
    `, [
      taskId,
      workItemId,
      projectId,
      sprintId,
      title,
      description,
      status,
      priority,
      workItemType,
      asString(req.body?.severity).trim() || null,
      asString(req.body?.stepsToReproduce).trim() || null,
      asString(req.body?.expectedResult).trim() || null,
      asString(req.body?.actualResult).trim() || null,
      startDate,
      asString(assignee.user_id),
      req.authUser!.userId,
      dueAt,
      taskCreatedAt,
    ]);

    const taskRow = await loadTask(client, Number(created.rows[0]?.id));
    if (!taskRow) throw new Error("Created task could not be loaded.");

    const notification = await insertNotification(
      client,
      asString(assignee.user_id),
      taskRow,
      req.authUser!.fullName,
    );

    await client.query("COMMIT");

    const task = mapTask(taskRow);
    emitToAll("task_created", task);
    emitToAll("task_updated", task);
    if (notification) {
      emitToUser(asString(assignee.user_id), "notification_created", notification);
    }

    res.status(201).json({ task });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    req.log?.error({ err: error }, "Task creation failed");
    res.status(503).json({ error: "Unable to create task." });
  } finally {
    client.release();
  }
});

router.patch("/tasks/:id", requireAuth, async (req, res): Promise<void> => {
  const actorRole = req.authUser!.role;
  const requestBody = (req.body ?? {}) as Record<string, unknown>;
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id === 0) {
    res.status(400).json({ error: "A valid task id is required." });
    return;
  }

  const current = await loadTask(pool, id);
  if (!current) {
    res.status(404).json({ error: "Task not found." });
    return;
  }
  const isAdmin = actorRole === "ADMIN";
  const isAssignedUser = asString(current.assigned_to) === req.authUser!.userId;
  const isCreator = asString(current.created_by) === req.authUser!.userId;
  if (!isAdmin && hasAdminOnlyPatchFields(requestBody)) {
    res.status(403).json({ error: "Only admins can use task management actions." });
    return;
  }
  if (!isAdmin && !isAssignedUser && !isCreator) {
    res.status(403).json({ error: "You can update only tasks assigned to you or created by you." });
    return;
  }
  const expectedVersion = req.body?.expectedVersion;
  if (expectedVersion !== undefined && asString(expectedVersion) !== asString(current.row_version)) {
    res.status(409).json({ error: "This task changed elsewhere. Reload it before saving your changes." });
    return;
  }

  const nextTitle = req.body?.title === undefined ? asString(current.title) : asString(req.body.title).trim();
  if (!nextTitle) {
    res.status(400).json({ error: "Task title is required." });
    return;
  }

  const nextDescription = req.body?.description === undefined ? asString(current.description) : asString(req.body.description);
  const nextPriority = req.body?.priority === undefined ? asString(current.priority, "Medium") : normalizePriority(req.body.priority);
  if (req.body?.priority !== undefined && !VALID_PRIORITIES.has(asString(req.body.priority).trim())) {
    res.status(400).json({ error: "Select a valid priority." });
    return;
  }
  const nextWorkItemType = req.body?.workItemType === undefined
    ? normalizeWorkItemType(current.work_item_type) ?? "TASK"
    : normalizeWorkItemType(req.body.workItemType);
  if (!nextWorkItemType) {
    res.status(400).json({ error: "Select a valid work-item type." });
    return;
  }
  const nextStatus = req.body?.status === undefined && req.body?.column === undefined
    ? asString(current.status, "To Do")
    : asString(req.body?.status ?? req.body?.column).trim();
  if (!isValidWorkItemStatus(nextWorkItemType, nextStatus)) {
    res.status(400).json({ error: `Invalid status for ${nextWorkItemType.toLowerCase()} items.` });
    return;
  }
  const nextSeverity = req.body?.severity === undefined ? asString(current.severity) : asString(req.body.severity).trim();
  if (req.body?.severity && !VALID_PRIORITIES.has(asString(req.body.severity).trim())) {
    res.status(400).json({ error: "Select a valid severity." });
    return;
  }
  const nextStepsToReproduce = req.body?.stepsToReproduce === undefined
    ? asString(current.steps_to_reproduce)
    : asString(req.body.stepsToReproduce).trim();
  const nextExpectedResult = req.body?.expectedResult === undefined
    ? asString(current.expected_result)
    : asString(req.body.expectedResult).trim();
  const nextActualResult = req.body?.actualResult === undefined
    ? asString(current.actual_result)
    : asString(req.body.actualResult).trim();
  const nextStartDate = req.body?.startDate === undefined
    ? current.start_date ?? null
    : normalizeDueAt(req.body.startDate);
  if (req.body?.startDate && !nextStartDate) {
    res.status(400).json({ error: "Start date must be a valid date." });
    return;
  }
  if (nextWorkItemType === "BUG" && !nextStepsToReproduce.trim()) {
    res.status(400).json({ error: "Steps to reproduce are required for bugs." });
    return;
  }
  const nextDueAt = req.body?.dueDate === undefined && req.body?.dueAt === undefined
    ? current.due_at ?? null
    : normalizeDueAt(req.body?.dueDate ?? req.body?.dueAt);
  if ((req.body?.dueDate ?? req.body?.dueAt) && !nextDueAt) {
    res.status(400).json({ error: "Due date must be valid." });
    return;
  }
  let nextProjectId: number | null = req.body?.projectId === undefined
    ? normalizeOptionalNumber(current.project_id)
    : normalizeOptionalNumber(req.body.projectId);
  let nextSprintId: number | null = req.body?.sprintId === undefined
    ? normalizeOptionalNumber(current.sprint_id)
    : normalizeOptionalNumber(req.body.sprintId);
  const hasProjectId = req.body?.projectId !== undefined && req.body.projectId !== null && req.body.projectId !== "";
  const hasSprintId = req.body?.sprintId !== undefined && req.body.sprintId !== null && req.body.sprintId !== "";
  if ((hasProjectId && nextProjectId === null) || (hasSprintId && nextSprintId === null)) {
    res.status(400).json({ error: "Project and sprint IDs must be positive integers." });
    return;
  }
  let nextAssignee = asString(current.assigned_to);
  const currentStatus = asString(current.status, "To Do");
  const statusChanged = currentStatus !== nextStatus;
  const changeReason = asString(req.body?.changeReason).trim();

  if (
    statusChanged &&
    !canTransitionWorkItem(nextWorkItemType, currentStatus, nextStatus)
  ) {
    res.status(400).json({ error: `Cannot move ${nextWorkItemType.toLowerCase()} from ${currentStatus} to ${nextStatus}.` });
    return;
  }
  if (statusChanged && !changeReason) {
    res.status(400).json({ error: "Reason is required." });
    return;
  }

  if (req.body?.assignedTo !== undefined || req.body?.assignedToUserId !== undefined) {
    const assignee = await findAssignableUser(
      pool,
      req.body?.assignedToUserId ?? req.body?.assignedTo,
      actorRole,
      req.authUser!.userId,
    );
    if (!assignee) {
      res.status(400).json({
        error: actorRole === "EMPLOYEE"
          ? "Select an active intern assigned to you."
          : "Select an active employee for Assign To.",
      });
      return;
    }
    nextAssignee = asString(assignee.user_id);
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    if (req.body?.projectId !== undefined || req.body?.sprintId !== undefined) {
      const relationship = await resolveTaskProjectSprint(client, nextProjectId, nextSprintId);
      if (relationship.error) {
        await client.query("ROLLBACK");
        res.status(400).json({ error: relationship.error });
        return;
      }
      nextProjectId = relationship.projectId;
    }
    if (nextProjectId !== null && !(await canAccessProject(client, nextProjectId, req.authUser!.userId, actorRole))) {
      await client.query("ROLLBACK");
      res.status(403).json({ error: "You do not have access to this project." });
      return;
    }

    const updatedResult = await client.query<{ id: number }>(`
      UPDATE tasks
      SET title = $2,
          description = $3,
          status = $4,
          priority = $5,
          assigned_to = $6,
          due_at = $7,
          updated_by = $8,
          updated_at = NOW(),
          project_id = $9,
          sprint_id = $10,
          work_item_type = $11,
          severity = $12,
          steps_to_reproduce = $13,
          expected_result = $14,
          actual_result = $15,
          start_date = $16
      WHERE id = $1 AND xmin::text = $17
      RETURNING id
    `, [
      id,
      nextTitle,
      nextDescription,
      nextStatus,
      nextPriority,
      nextAssignee || null,
      nextDueAt,
      req.authUser!.userId,
      nextProjectId,
      nextSprintId,
      nextWorkItemType,
      nextSeverity || null,
      nextStepsToReproduce || null,
      nextExpectedResult || null,
      nextActualResult || null,
      nextStartDate,
      asString(current.row_version),
    ]);
    if (!updatedResult.rows[0]) {
      await client.query("ROLLBACK");
      res.status(409).json({ error: "This task changed elsewhere. Reload it before saving your changes." });
      return;
    }

    const updated = await loadTask(client, id);
    const task = updated ? mapTask(updated) : null;
    const assignmentChanged = Boolean(nextAssignee) && nextAssignee !== asString(current.assigned_to)
      && (req.body?.assignedTo !== undefined || req.body?.assignedToUserId !== undefined);
    const projectChanged = req.body?.projectId !== undefined &&
      asString(current.project_id) !== asString(updated?.project_id);
    const assignmentNotificationRequested = isAdmin && req.body?.notifyAssignment === true;
    const notification = (assignmentChanged || assignmentNotificationRequested) && updated && nextAssignee && !projectChanged
      ? await insertNotification(client, nextAssignee, updated, req.authUser!.fullName)
      : null;
    const projectNotification = projectChanged && updated && nextAssignee
      ? await insertProjectMoveNotification(
          client,
          nextAssignee,
          updated,
          asString(current.project_name),
          asString(updated.project_name),
          req.authUser!.fullName,
        )
      : null;
    if (statusChanged && updated) {
      await insertTaskStatusAudit(
        client,
        updated,
        currentStatus,
        nextStatus,
        changeReason,
        req.authUser!.userId,
        req.authUser!.fullName,
      );
    }

    await client.query("COMMIT");

    emitToAll("task_updated", task);
    if (notification) {
      emitToUser(nextAssignee, "notification_created", notification);
    }
    if (projectNotification) {
      emitToUser(nextAssignee, "notification_created", projectNotification);
    }
    res.json({ task });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    req.log?.error({ err: error }, "Task update failed");
    res.status(503).json({ error: "Unable to update task." });
  } finally {
    client.release();
  }
});

router.delete("/tasks/:id", requireAuth, requireRole(["ADMIN"]), async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id === 0) {
    res.status(400).json({ error: "A valid task id is required." });
    return;
  }

  try {
    const result = await pool.query<DbRow>(
      "DELETE FROM tasks WHERE id = $1 RETURNING id",
      [id],
    );
    if (!result.rows[0]) {
      res.status(404).json({ error: "Task not found." });
      return;
    }

    emitToAll("task_deleted", { id: String(result.rows[0].id) });
    res.status(204).send();
  } catch (error) {
    req.log?.error({ err: error }, "Task deletion failed");
    res.status(503).json({ error: "Unable to delete task." });
  }
});

export default router;
