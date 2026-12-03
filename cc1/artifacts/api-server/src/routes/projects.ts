import { Router, type IRouter } from "express";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import multer from "multer";
import { pool } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";
import { emitToUser, emitToUsers } from "../lib/realtime";
import { resourceCodeFromId } from "../lib/resource-id";

const router: IRouter = Router();
const workspaceRoot = process.cwd().endsWith(path.join("artifacts", "api-server"))
  ? path.resolve(process.cwd(), "../..")
  : process.cwd();
const attachmentUploadsDir = process.env.SMART_CP_DATA_DIR
  ? path.resolve(process.env.SMART_CP_DATA_DIR, "uploads/project-attachments")
  : path.resolve(workspaceRoot, "artifacts/api-server/uploads/project-attachments");
const attachmentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});
const allowedAttachmentTypes = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
  "application/csv",
]);

if (!fs.existsSync(attachmentUploadsDir)) {
  fs.mkdirSync(attachmentUploadsDir, { recursive: true });
}

type DbRow = Record<string, unknown>;

function asString(value: unknown, fallback = "") {
  if (value === null || value === undefined) return fallback;
  return String(value);
}

function asNumber(value: unknown, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function asDateString(value: unknown) {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

async function findEmployeeUserId(employeeIdentifier: string): Promise<{ userId: string; employeeCode: string; fullName: string } | null> {
  const trimmed = employeeIdentifier.trim();
  if (!trimmed) return null;

  const result = await pool.query<DbRow>(`
    SELECT e.employee_code, e.user_id, u.full_name
    FROM employees e
    JOIN users u ON u.user_id = e.user_id
    WHERE e.employee_code = $1 OR e.user_id = $1 OR UPPER(u.user_id) = UPPER($1)
    LIMIT 1
  `, [trimmed]);

  if (result.rows[0]) {
    return {
      userId: asString(result.rows[0].user_id),
      employeeCode: asString(result.rows[0].employee_code),
      fullName: asString(result.rows[0].full_name),
    };
  }

  // Also fallback to users table directly if user is employee role
  const userResult = await pool.query<DbRow>(`
    SELECT user_id, full_name, role
    FROM users
    WHERE (user_id = $1 OR UPPER(user_id) = UPPER($1))
      AND role IN ('EMPLOYEE', 'ADMIN', 'SUPER_ADMIN', 'HR', 'MANAGER')
    LIMIT 1
  `, [trimmed]);

  if (userResult.rows[0]) {
    return {
      userId: asString(userResult.rows[0].user_id),
      employeeCode: asString(userResult.rows[0].user_id),
      fullName: asString(userResult.rows[0].full_name),
    };
  }

  return null;
}

async function getProjectById(projectId: number) {
  const projectResult = await pool.query<DbRow>(`
    SELECT id, name, description, status, category, image_color, start_date, end_date,
           created_by, created_at, updated_at
    FROM projects
    WHERE id = $1
  `, [projectId]);

  const row = projectResult.rows[0];
  if (!row) return null;

  const membersResult = await pool.query<DbRow>(`
    SELECT pm.user_id, pm.member_role, u.full_name, u.email, u.role AS app_role,
           e.employee_code, e.resource_id, t.trainee_code
    FROM project_members pm
    JOIN users u ON u.user_id = pm.user_id
    LEFT JOIN employees e ON e.user_id = pm.user_id
    LEFT JOIN trainees t ON t.user_id = pm.user_id
    WHERE pm.project_id = $1
  `, [projectId]);

  const assignedStaff = membersResult.rows
    .map((m) => asString(m.employee_code) || asString(m.user_id))
    .filter(Boolean);

  const assignedInterns = membersResult.rows
    .map((m) => asString(m.trainee_code))
    .filter(Boolean);

  return {
    id: String(row.id),
    name: asString(row.name),
    description: asString(row.description),
    category: asString(row.category, "Web Application"),
    createdBy: asString(row.created_by),
    startDate: asDateString(row.start_date) || asDateString(row.created_at),
    endDate: asDateString(row.end_date),
    status: asString(row.status, "Planning"),
    imageColor: asString(row.image_color, "from-blue-500 to-indigo-600"),
    assignedStaff,
    assignedInterns,
    members: membersResult.rows.map((m) => ({
      userId: asString(m.user_id),
      name: asString(m.full_name),
      email: asString(m.email),
      role: asString(m.member_role, "MEMBER"),
      appRole: asString(m.app_role),
      displayId: asString(m.resource_id) || asString(m.trainee_code) || asString(m.user_id),
      resourceCode: m.resource_id ? resourceCodeFromId(asString(m.resource_id)) : "",
    })),
  };
}

async function canAccessProject(projectId: number, userId: string, role: string) {
  if (["SUPER_ADMIN", "ADMIN", "HR", "MANAGER"].includes(role)) return true;
  const result = await pool.query<{ count: number }>(
    "SELECT count(*)::int AS count FROM project_members WHERE project_id = $1 AND user_id = $2",
    [projectId, userId],
  );
  return Boolean(result.rows[0]?.count);
}

function attachmentExtension(file: Express.Multer.File) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (file.mimetype === "application/pdf" && ext === ".pdf") return ".pdf";
  if (file.mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" && ext === ".docx") return ".docx";
  if (file.mimetype === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" && ext === ".xlsx") return ".xlsx";
  if ((file.mimetype === "text/csv" || file.mimetype === "application/csv") && ext === ".csv") return ".csv";
  return null;
}

// GET /projects: Role-filtered project list
router.get("/projects", requireAuth, async (req, res): Promise<void> => {
  try {
    const userRole = req.authUser!.role;
    const currentUserId = req.authUser!.userId;

    let query = `
      SELECT p.id, p.name, p.description, p.status, p.category, p.image_color,
             p.start_date, p.end_date, p.created_by, p.created_at, p.updated_at
      FROM projects p
    `;
    const params: unknown[] = [];

    if (userRole !== "ADMIN" && userRole !== "HR" && userRole !== "MANAGER") {
      // Employees and interns only see projects they are assigned to
      query += `
        JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = $1
      `;
      params.push(currentUserId);
    }

    query += ` ORDER BY p.id DESC`;

    const result = await pool.query<DbRow>(query, params);
    const projects = await Promise.all(result.rows.map((row) => getProjectById(asNumber(row.id))));

    res.json({ projects: projects.filter(Boolean) });
  } catch (error) {
    req.log?.error({ err: error }, "Projects lookup failed");
    res.status(503).json({ error: "Unable to load projects." });
  }
});

router.get("/projects/:id/sprints", requireAuth, async (req, res): Promise<void> => {
  try {
    const projectId = asNumber(req.params.id);
    if (!projectId || !(await canAccessProject(projectId, req.authUser!.userId, req.authUser!.role))) {
      res.status(403).json({ error: "You do not have access to this project." });
      return;
    }

    const result = await pool.query<DbRow>(`
      SELECT s.id, s.name, s.status, s.start_date, s.end_date, s.sprint_slot, s.conflict_flag,
             COALESCE(
               jsonb_agg(to_jsonb(t) || jsonb_build_object('assigned_name', u.full_name, 'assigned_role', u.role))
                 FILTER (WHERE t.id IS NOT NULL),
               '[]'::jsonb
             ) AS tasks
      FROM sprints s
      LEFT JOIN tasks t ON t.sprint_id = s.id AND t.project_id = s.project_id
      LEFT JOIN users u ON u.user_id = t.assigned_to
      WHERE s.project_id = $1
      GROUP BY s.id
      ORDER BY s.start_date NULLS LAST, s.id
    `, [projectId]);

    res.json({ sprints: result.rows.map((row) => ({
      id: String(row.id),
      name: asString(row.name),
      status: asString(row.status, "Planned"),
      startDate: asDateString(row.start_date),
      endDate: asDateString(row.end_date),
      sprintSlot: row.sprint_slot === null ? null : asNumber(row.sprint_slot),
      conflictFlag: Boolean(row.conflict_flag),
      tasks: row.tasks,
    })) });
  } catch (error) {
    req.log?.error({ err: error }, "Sprint lookup failed");
    res.status(503).json({ error: "Unable to load sprints for this project." });
  }
});

router.post("/projects/:id/sprints", requireAuth, async (req, res): Promise<void> => {
  const projectId = asNumber(req.params.id);
  try {
    if (!projectId || !(await canAccessProject(projectId, req.authUser!.userId, req.authUser!.role))) {
      res.status(403).json({ error: "You do not have permission to create sprints for this project." });
      return;
    }

    const startDate = asString(req.body?.startDate).trim();
    const endDate = asString(req.body?.endDate).trim();
    const sprintSlot = asNumber(req.body?.sprintSlot);
    const status = asString(req.body?.status, "Planned").trim();
    const name = asString(req.body?.name, `Sprint ${sprintSlot}`).trim();

    if (![1, 2].includes(sprintSlot)) {
      res.status(400).json({ error: "Each month supports only Sprint 1 and Sprint 2." });
      return;
    }
    if (!startDate || !endDate || startDate.slice(0, 7) !== endDate.slice(0, 7)) {
      res.status(400).json({ error: "Sprint start and end dates must be in the same calendar month." });
      return;
    }

    const countResult = await pool.query<{ count: number }>(`
      SELECT count(*)::int AS count
      FROM sprints
      WHERE project_id = $1
        AND start_date >= date_trunc('month', $2::date)
        AND start_date < (date_trunc('month', $2::date) + interval '1 month')
        AND conflict_flag = FALSE
    `, [projectId, startDate]);

    if ((countResult.rows[0]?.count ?? 0) >= 2) {
      res.status(409).json({ error: "Only two sprints can be created for a calendar month." });
      return;
    }

    const result = await pool.query<DbRow>(`
      INSERT INTO sprints (project_id, name, status, start_date, end_date, sprint_slot, created_by, updated_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $7)
      RETURNING id, name, status, start_date, end_date, sprint_slot, conflict_flag
    `, [projectId, name, status, startDate, endDate, sprintSlot, req.authUser!.userId]);

    emitToAllProjectMembers(projectId, "sprint_updated", { projectId });
    res.status(201).json({ sprint: result.rows[0] });
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      res.status(409).json({ error: "That sprint slot already exists for this month." });
      return;
    }
    req.log?.error({ err: error }, "Sprint creation failed");
    res.status(500).json({ error: "Unable to create sprint." });
  }
});

async function emitToAllProjectMembers(projectId: number, eventName: string, payload: unknown) {
  const result = await pool.query<{ user_id: string }>("SELECT user_id FROM project_members WHERE project_id = $1", [projectId]);
  emitToUsers(result.rows.map((row) => row.user_id), eventName, payload);
}

router.post("/projects/:id/members", requireAuth, async (req, res): Promise<void> => {
  const projectId = asNumber(req.params.id);
  if (!projectId || !["SUPER_ADMIN", "ADMIN", "HR", "MANAGER"].includes(req.authUser!.role)) {
    res.status(403).json({ error: "Only authorized users can manage board members." });
    return;
  }
  const userId = asString(req.body?.userId).trim();
  const memberRole = asString(req.body?.role, "COLLABORATOR").trim().toUpperCase();
  if (!userId) {
    res.status(400).json({ error: "User ID is required." });
    return;
  }
  const userResult = await pool.query("SELECT 1 FROM users WHERE user_id = $1 AND status = 'Active'", [userId]);
  if (!userResult.rows[0]) {
    res.status(404).json({ error: "Active user not found." });
    return;
  }

  await pool.query(`
    INSERT INTO project_members (project_id, user_id, member_role)
    VALUES ($1, $2, $3)
    ON CONFLICT (project_id, user_id) DO UPDATE SET member_role = EXCLUDED.member_role
  `, [projectId, userId, memberRole]);
  const project = await getProjectById(projectId);
  emitToUser(userId, "project_assigned", { project });
  emitToAllProjectMembers(projectId, "project_updated", { project });
  res.status(201).json({ project });
});

router.get("/projects/:id/comments", requireAuth, async (req, res): Promise<void> => {
  const projectId = asNumber(req.params.id);
  if (!projectId || !(await canAccessProject(projectId, req.authUser!.userId, req.authUser!.role))) {
    res.status(403).json({ error: "You do not have access to this project." });
    return;
  }
  const result = await pool.query<DbRow>(`
    SELECT c.id, c.body, c.created_at, c.author_user_id, u.full_name
    FROM project_comments c
    LEFT JOIN users u ON u.user_id = c.author_user_id
    WHERE c.project_id = $1 AND c.deleted_at IS NULL
    ORDER BY c.created_at ASC, c.id ASC
  `, [projectId]);
  res.json({ comments: result.rows.map((row) => ({
    id: String(row.id),
    body: asString(row.body),
    authorUserId: asString(row.author_user_id),
    authorName: asString(row.full_name, "Unknown user"),
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : asString(row.created_at),
  })) });
});

router.post("/projects/:id/comments", requireAuth, async (req, res): Promise<void> => {
  const projectId = asNumber(req.params.id);
  if (!projectId || !(await canAccessProject(projectId, req.authUser!.userId, req.authUser!.role))) {
    res.status(403).json({ error: "You do not have permission to comment on this project." });
    return;
  }
  const body = asString(req.body?.body ?? req.body?.comment).trim();
  if (!body) {
    res.status(400).json({ error: "Comment cannot be empty." });
    return;
  }
  const result = await pool.query<DbRow>(`
    INSERT INTO project_comments (project_id, author_user_id, body)
    VALUES ($1, $2, $3)
    RETURNING id, body, created_at, author_user_id
  `, [projectId, req.authUser!.userId, body]);
  emitToAllProjectMembers(projectId, "project_updated", { projectId });
  res.status(201).json({ comment: {
    id: String(result.rows[0].id),
    body: asString(result.rows[0].body),
    authorUserId: req.authUser!.userId,
    authorName: req.authUser!.fullName,
    createdAt: result.rows[0].created_at instanceof Date ? result.rows[0].created_at.toISOString() : asString(result.rows[0].created_at),
  } });
});

router.delete("/projects/:projectId/comments/:commentId", requireAuth, async (req, res): Promise<void> => {
  const projectId = asNumber(req.params.projectId);
  const commentId = asNumber(req.params.commentId);
  if (!projectId || !commentId || !(await canAccessProject(projectId, req.authUser!.userId, req.authUser!.role))) {
    res.status(403).json({ error: "You do not have permission to delete this comment." });
    return;
  }
  const result = await pool.query<DbRow>(`
    UPDATE project_comments
    SET deleted_at = NOW()
    WHERE id = $1 AND project_id = $2 AND (author_user_id = $3 OR $4 = ANY(ARRAY['ADMIN','HR','MANAGER']))
    RETURNING id
  `, [commentId, projectId, req.authUser!.userId, req.authUser!.role]);
  if (!result.rows[0]) {
    res.status(404).json({ error: "Comment not found or cannot be deleted by this user." });
    return;
  }
  res.json({ ok: true });
});

router.get("/projects/:id/attachments", requireAuth, async (req, res): Promise<void> => {
  const projectId = asNumber(req.params.id);
  if (!projectId || !(await canAccessProject(projectId, req.authUser!.userId, req.authUser!.role))) {
    res.status(403).json({ error: "You do not have access to this project." });
    return;
  }
  const result = await pool.query<DbRow>(`
    SELECT a.id, a.file_name, a.file_type, a.file_size, a.created_at, a.uploaded_by, u.full_name
    FROM project_attachments a
    LEFT JOIN users u ON u.user_id = a.uploaded_by
    WHERE a.project_id = $1
    ORDER BY a.created_at DESC, a.id DESC
  `, [projectId]);
  res.json({ attachments: result.rows.map((row) => ({
    id: String(row.id),
    name: asString(row.file_name),
    type: asString(row.file_type),
    size: asNumber(row.file_size),
    uploadedBy: asString(row.full_name, "Unknown user"),
    uploadedAt: row.created_at instanceof Date ? row.created_at.toISOString() : asString(row.created_at),
  })) });
});

router.post("/projects/:id/attachments", requireAuth, attachmentUpload.single("file"), async (req, res): Promise<void> => {
  const projectId = asNumber(req.params.id);
  if (!projectId || !(await canAccessProject(projectId, req.authUser!.userId, req.authUser!.role))) {
    res.status(403).json({ error: "You do not have permission to upload attachments." });
    return;
  }
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: "File is required." });
    return;
  }
  if (!allowedAttachmentTypes.has(file.mimetype)) {
    res.status(400).json({ error: "Only PDF, DOCX, XLSX, and CSV files are supported." });
    return;
  }
  const ext = attachmentExtension(file);
  if (!ext) {
    res.status(400).json({ error: "File extension does not match an allowed document type." });
    return;
  }
  fs.mkdirSync(attachmentUploadsDir, { recursive: true });
  const storedName = `${crypto.randomUUID()}${ext}`;
  const storedPath = path.resolve(attachmentUploadsDir, storedName);
  if (!storedPath.startsWith(attachmentUploadsDir)) {
    res.status(400).json({ error: "Invalid attachment path." });
    return;
  }
  fs.writeFileSync(storedPath, file.buffer);
  const result = await pool.query<DbRow>(`
    INSERT INTO project_attachments (project_id, file_name, file_path, file_type, file_size, uploaded_by)
    VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING id, file_name, file_type, file_size, created_at
  `, [projectId, file.originalname, storedPath, file.mimetype, file.size, req.authUser!.userId]);
  emitToAllProjectMembers(projectId, "project_updated", { projectId });
  res.status(201).json({ attachment: {
    id: String(result.rows[0].id),
    name: asString(result.rows[0].file_name),
    type: asString(result.rows[0].file_type),
    size: asNumber(result.rows[0].file_size),
    uploadedBy: req.authUser!.fullName,
    uploadedAt: result.rows[0].created_at instanceof Date ? result.rows[0].created_at.toISOString() : asString(result.rows[0].created_at),
  } });
});

router.get("/projects/:projectId/attachments/:attachmentId/download", requireAuth, async (req, res): Promise<void> => {
  const projectId = asNumber(req.params.projectId);
  const attachmentId = asNumber(req.params.attachmentId);
  if (!projectId || !attachmentId || !(await canAccessProject(projectId, req.authUser!.userId, req.authUser!.role))) {
    res.status(403).json({ error: "You do not have access to this attachment." });
    return;
  }
  const result = await pool.query<DbRow>("SELECT file_name, file_path FROM project_attachments WHERE id = $1 AND project_id = $2", [attachmentId, projectId]);
  const row = result.rows[0];
  if (!row) {
    res.status(404).json({ error: "Attachment not found." });
    return;
  }
  const resolved = path.resolve(asString(row.file_path));
  if (!resolved.startsWith(attachmentUploadsDir) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: "Attachment file is unavailable." });
    return;
  }
  res.download(resolved, asString(row.file_name));
});

// POST /projects: ONLY ADMIN CAN CREATE PROJECTS
// Backend enforces requireRole(["ADMIN"])
router.post("/projects", requireAuth, requireRole(["ADMIN"]), async (req, res): Promise<void> => {
  const name = asString(req.body?.name).trim();
  const description = asString(req.body?.description).trim();
  const category = asString(req.body?.category, "Web Application").trim();
  const status = asString(req.body?.status, "Planning").trim();
  const startDate = asString(req.body?.startDate).trim() || null;
  const endDate = asString(req.body?.endDate).trim() || null;
  const imageColor = asString(req.body?.imageColor, "from-blue-500 to-indigo-600").trim();

  // Employee assignment field
  const assignedEmployee = asString(req.body?.assignedEmployeeId ?? req.body?.assignedTo ?? req.body?.employeeId).trim();
  const assignedStaffInput = Array.isArray(req.body?.assignedStaff) ? req.body.assignedStaff : [];
  const allAssignees = [...new Set([assignedEmployee, ...assignedStaffInput].map(String).map((s) => s.trim()).filter(Boolean))];

  if (!name) {
    res.status(400).json({ error: "Project name is required." });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const insertResult = await client.query<DbRow>(`
      INSERT INTO projects (name, description, category, status, image_color, start_date, end_date, created_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING id
    `, [name, description, category, status, imageColor, startDate, endDate, req.authUser!.userId]);

    const newProjectId = asNumber(insertResult.rows[0].id);

    const assignedUsers: Array<{ userId: string; employeeCode: string; fullName: string }> = [];

    for (const assignee of allAssignees) {
      const emp = await findEmployeeUserId(assignee);
      if (emp) {
        await client.query(`
          INSERT INTO project_members (project_id, user_id, member_role)
          VALUES ($1, $2, 'EMPLOYEE')
          ON CONFLICT (project_id, user_id) DO NOTHING
        `, [newProjectId, emp.userId]);
        assignedUsers.push(emp);
      }
    }

    // A8. PROJECT ASSIGNMENT NOTIFICATION
    // When Admin assigns a project to Employee A, send a notification using the existing notification system
    const adminName = req.authUser!.fullName || "Admin User";
    const notificationTitle = "New Project Assigned";
    const notificationMessage = `${adminName} assigned you to:\n\n${name}`;

    const createdNotifications: DbRow[] = [];
    for (const emp of assignedUsers) {
      const notifResult = await client.query<DbRow>(`
        INSERT INTO notifications (user_id, title, message, category)
        VALUES ($1, $2, $3, 'Project')
        RETURNING id, user_id, title, message, category, read_at, created_at
      `, [emp.userId, notificationTitle, notificationMessage]);

      if (notifResult.rows[0]) {
        createdNotifications.push(notifResult.rows[0]);
      }
    }

    await client.query("COMMIT");

    const formattedProject = await getProjectById(newProjectId);

    // Live delivery via existing SSE mechanism (A7)
    for (const notif of createdNotifications) {
      emitToUser(asString(notif.user_id), "notification_created", notif);
      emitToUser(asString(notif.user_id), "project_assigned", { project: formattedProject });
    }

    // Also notify admins
    const adminUsersResult = await pool.query<{ user_id: string }>(
      "SELECT user_id FROM users WHERE role = 'ADMIN' AND status = 'Active'",
    );
    const adminUserIds = adminUsersResult.rows.map((r) => r.user_id);
    emitToUsers(adminUserIds, "project_created", { project: formattedProject });

    res.status(201).json({ project: formattedProject, notifications: createdNotifications });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    req.log?.error({ err: error }, "Project creation failed");
    res.status(500).json({ error: "Unable to create project." });
  } finally {
    client.release();
  }
});

// PATCH /projects/:id & PUT /projects/:id: Update an existing project
async function handleUpdateProject(req: any, res: any): Promise<void> {
  const projectId = asNumber(req.params.id);
  if (!projectId) {
    res.status(400).json({ error: "Invalid project ID." });
    return;
  }

  const existingProject = await getProjectById(projectId);
  if (!existingProject) {
    res.status(404).json({ error: "Project not found." });
    return;
  }

  const userRole = req.authUser!.role;
  const currentUserId = req.authUser!.userId;

  // Permissions: Admin, HR, Manager can update any project.
  // Employee can update if assigned to this project.
  if (userRole !== "ADMIN" && userRole !== "HR" && userRole !== "MANAGER") {
    const isMember = await pool.query<{ count: number }>(`
      SELECT count(*)::int as count FROM project_members
      WHERE project_id = $1 AND user_id = $2
    `, [projectId, currentUserId]);

    if (!isMember.rows[0]?.count) {
      res.status(403).json({ error: "You do not have permission to update this project." });
      return;
    }
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const name = req.body?.name !== undefined ? asString(req.body.name).trim() : existingProject.name;
    const description = req.body?.description !== undefined ? asString(req.body.description).trim() : existingProject.description;
    const category = req.body?.category !== undefined ? asString(req.body.category).trim() : existingProject.category;
    const status = req.body?.status !== undefined ? asString(req.body.status).trim() : existingProject.status;
    const startDate = req.body?.startDate !== undefined ? (asString(req.body.startDate).trim() || null) : existingProject.startDate;
    const endDate = req.body?.endDate !== undefined ? (asString(req.body.endDate).trim() || null) : existingProject.endDate;
    const imageColor = req.body?.imageColor !== undefined ? asString(req.body.imageColor).trim() : existingProject.imageColor;

    if (!name) {
      await client.query("ROLLBACK");
      res.status(400).json({ error: "Project name cannot be empty." });
      return;
    }

    await client.query(`
      UPDATE projects
      SET name = $1, description = $2, category = $3, status = $4,
          start_date = $5, end_date = $6, image_color = $7, updated_at = NOW()
      WHERE id = $8
    `, [name, description, category, status, startDate, endDate, imageColor, projectId]);

    // If admin supplied staff assignments, update project_members
    if (userRole === "ADMIN" && (req.body?.assignedStaff !== undefined || req.body?.assignedEmployeeId !== undefined)) {
      const assignedEmployee = asString(req.body?.assignedEmployeeId ?? req.body?.assignedTo ?? req.body?.employeeId).trim();
      const assignedStaffInput = Array.isArray(req.body?.assignedStaff) ? req.body.assignedStaff : [];
      const allAssignees = [...new Set([assignedEmployee, ...assignedStaffInput].map(String).map((s) => s.trim()).filter(Boolean))];

      if (allAssignees.length > 0) {
        await client.query(`DELETE FROM project_members WHERE project_id = $1 AND member_role = 'EMPLOYEE'`, [projectId]);
        for (const assignee of allAssignees) {
          const emp = await findEmployeeUserId(assignee);
          if (emp) {
            await client.query(`
              INSERT INTO project_members (project_id, user_id, member_role)
              VALUES ($1, $2, 'EMPLOYEE')
              ON CONFLICT (project_id, user_id) DO NOTHING
            `, [projectId, emp.userId]);
          }
        }
      }
    }

    await client.query("COMMIT");

    const updatedProject = await getProjectById(projectId);

    // Notify project members and admins in real-time
    const membersResult = await pool.query<{ user_id: string }>(
      "SELECT user_id FROM project_members WHERE project_id = $1",
      [projectId],
    );
    const memberIds = membersResult.rows.map(r => r.user_id);
    const adminResult = await pool.query<{ user_id: string }>(
      "SELECT user_id FROM users WHERE role = 'ADMIN' AND status = 'Active'",
    );
    const adminIds = adminResult.rows.map(r => r.user_id);
    const notifyUserIds = [...new Set([...memberIds, ...adminIds])];

    emitToUsers(notifyUserIds, "project_updated", { project: updatedProject });

    res.json({ project: updatedProject, message: "Project updated successfully." });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    req.log?.error({ err: error }, "Project update failed");
    res.status(500).json({ error: "Unable to update project." });
  } finally {
    client.release();
  }
}

router.patch("/projects/:id", requireAuth, handleUpdateProject);
router.put("/projects/:id", requireAuth, handleUpdateProject);

export default router;
