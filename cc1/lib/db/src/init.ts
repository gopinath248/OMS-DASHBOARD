import { sql } from "drizzle-orm";
import { db } from "./index";

const CREATE_ENUM_STATEMENTS = [
  `DO $$ BEGIN
    CREATE TYPE user_role AS ENUM ('SUPER_ADMIN', 'ADMIN', 'EMPLOYEE', 'INTERN', 'HR', 'MANAGER');
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$`,
  `ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'SUPER_ADMIN'`,
  `ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'ADMIN'`,
  `ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'EMPLOYEE'`,
  `ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'INTERN'`,
  `ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'HR'`,
  `ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'MANAGER'`,
  `DO $$ BEGIN
    CREATE TYPE user_status AS ENUM ('Active', 'Inactive');
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$`,
  `DO $$ BEGIN
    CREATE TYPE dms_role AS ENUM ('admin', 'staff');
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$`,
];

const CREATE_TABLE_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    user_id TEXT PRIMARY KEY,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    role user_role NOT NULL,
    status user_status NOT NULL DEFAULT 'Active',
    avatar_url TEXT,
    must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_login TIMESTAMPTZ
  )`,
  `UPDATE users SET role = 'ADMIN'::user_role WHERE role::text = 'Admin'`,
  `UPDATE users SET role = 'SUPER_ADMIN'::user_role WHERE role::text = 'SuperAdmin'`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE`,
  `UPDATE users SET role = 'EMPLOYEE'::user_role WHERE role::text = 'Employee'`,
  `UPDATE users SET role = 'INTERN'::user_role WHERE role::text IN ('Intern', 'TRAINEE')`,
  `CREATE UNIQUE INDEX IF NOT EXISTS users_user_id_upper_idx ON users (UPPER(user_id))`,
  `CREATE TABLE IF NOT EXISTS staff_user_id_sequences (
    name_prefix TEXT PRIMARY KEY,
    last_sequence BIGINT NOT NULL DEFAULT 0 CHECK (last_sequence >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS departments (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS employees (
    id SERIAL PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE REFERENCES users(user_id) ON DELETE CASCADE,
    employee_code TEXT NOT NULL UNIQUE,
    resource_id TEXT,
    department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
    designation TEXT,
    phone TEXT,
    bio TEXT,
    status TEXT NOT NULL DEFAULT 'Active',
    created_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    updated_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE employees ADD COLUMN IF NOT EXISTS resource_id TEXT`,
  `CREATE TABLE IF NOT EXISTS employee_resource_id_sequences (
    id SMALLINT PRIMARY KEY CHECK (id = 1),
    last_sequence BIGINT NOT NULL DEFAULT 0 CHECK (last_sequence >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `WITH ranked_resource_ids AS (
    SELECT id, resource_id,
           ROW_NUMBER() OVER (PARTITION BY resource_id ORDER BY id) AS duplicate_rank
    FROM employees
    WHERE CASE
      WHEN resource_id ~ '^CCGHTS-RES-[0-9]{3,}$' THEN
        SUBSTRING(resource_id FROM 12)::NUMERIC BETWEEN 1 AND 9223372036854775807
        AND resource_id = 'CCGHTS-RES-' || LPAD(SUBSTRING(resource_id FROM 12)::NUMERIC::TEXT, 3, '0')
      ELSE FALSE
    END
  ),
  kept_resource_ids AS (
    SELECT id, resource_id, SUBSTRING(resource_id FROM 12)::BIGINT AS sequence_number
    FROM ranked_resource_ids
    WHERE duplicate_rank = 1
  ),
  resources_needing_ids AS (
    SELECT e.id, ROW_NUMBER() OVER (ORDER BY e.id) AS row_number
    FROM employees e
    WHERE NOT EXISTS (SELECT 1 FROM kept_resource_ids k WHERE k.id = e.id)
  ),
  available_sequences AS (
    SELECT candidate.sequence_number, ROW_NUMBER() OVER (ORDER BY candidate.sequence_number) AS row_number
    FROM GENERATE_SERIES(
      1::BIGINT,
      (SELECT COUNT(*) FROM kept_resource_ids) + (SELECT COUNT(*) FROM resources_needing_ids)
    ) AS candidate(sequence_number)
    WHERE NOT EXISTS (SELECT 1 FROM kept_resource_ids k WHERE k.sequence_number = candidate.sequence_number)
  ),
  assigned_resource_ids AS (
    SELECT needs.id,
           'CCGHTS-RES-' || LPAD(available.sequence_number::TEXT, 3, '0') AS resource_id
    FROM resources_needing_ids needs
    JOIN available_sequences available USING (row_number)
  )
  UPDATE employees e
  SET resource_id = COALESCE(kept.resource_id, assigned.resource_id)
  FROM employees existing
  LEFT JOIN kept_resource_ids kept ON kept.id = existing.id
  LEFT JOIN assigned_resource_ids assigned ON assigned.id = existing.id
  WHERE e.id = existing.id
    AND e.resource_id IS DISTINCT FROM COALESCE(kept.resource_id, assigned.resource_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS employees_resource_id_uidx ON employees(resource_id)`,
  `ALTER TABLE employees ALTER COLUMN resource_id SET NOT NULL`,
  `DO $$ BEGIN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'employees_resource_id_format_chk'
        AND conrelid = 'employees'::regclass
    ) THEN
      ALTER TABLE employees ADD CONSTRAINT employees_resource_id_format_chk
        CHECK (resource_id ~ '^CCGHTS-RES-[0-9]{3,}$');
    END IF;
  END $$`,
  `INSERT INTO employee_resource_id_sequences (id, last_sequence)
   SELECT 1, COALESCE(MAX(SUBSTRING(resource_id FROM 12)::BIGINT), 0)
   FROM employees
   ON CONFLICT (id) DO UPDATE SET
     last_sequence = GREATEST(employee_resource_id_sequences.last_sequence, EXCLUDED.last_sequence),
     updated_at = NOW()`,
  `CREATE TABLE IF NOT EXISTS trainees (
    id SERIAL PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE REFERENCES users(user_id) ON DELETE CASCADE,
    trainee_code TEXT NOT NULL UNIQUE,
    college TEXT,
    degree TEXT,
    phone TEXT,
    project_name TEXT,
    manager TEXT,
    start_date DATE,
    end_date DATE,
    cgpa NUMERIC(4,2),
    year TEXT,
    gender TEXT,
    dob DATE,
    address TEXT,
    department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'Active',
    created_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    updated_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE employees ADD COLUMN IF NOT EXISTS bio TEXT`,
  `ALTER TABLE trainees ADD COLUMN IF NOT EXISTS phone TEXT`,
  `ALTER TABLE trainees ADD COLUMN IF NOT EXISTS project_name TEXT`,
  `ALTER TABLE trainees ADD COLUMN IF NOT EXISTS manager TEXT`,
  `ALTER TABLE trainees ADD COLUMN IF NOT EXISTS start_date DATE`,
  `ALTER TABLE trainees ADD COLUMN IF NOT EXISTS end_date DATE`,
  `ALTER TABLE trainees ADD COLUMN IF NOT EXISTS cgpa NUMERIC(4,2)`,
  `ALTER TABLE trainees ADD COLUMN IF NOT EXISTS year TEXT`,
  `ALTER TABLE trainees ADD COLUMN IF NOT EXISTS gender TEXT`,
  `ALTER TABLE trainees ADD COLUMN IF NOT EXISTS dob DATE`,
  `ALTER TABLE trainees ADD COLUMN IF NOT EXISTS address TEXT`,
  `CREATE TABLE IF NOT EXISTS projects (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Planning',
    created_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    updated_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE projects ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'Web Application'`,
  `ALTER TABLE projects ADD COLUMN IF NOT EXISTS image_color TEXT DEFAULT 'from-blue-500 to-indigo-600'`,
  `ALTER TABLE projects ADD COLUMN IF NOT EXISTS start_date DATE`,
  `ALTER TABLE projects ADD COLUMN IF NOT EXISTS end_date DATE`,
  `CREATE TABLE IF NOT EXISTS project_members (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    member_role TEXT NOT NULL DEFAULT 'MEMBER',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(project_id, user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS project_comments (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    task_id INTEGER REFERENCES tasks(id) ON DELETE CASCADE,
    author_user_id TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
  )`,
  `CREATE TABLE IF NOT EXISTS project_attachments (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    task_id INTEGER REFERENCES tasks(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    uploaded_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS sprints (
    id SERIAL PRIMARY KEY,
    project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Planned',
    start_date DATE,
    end_date DATE,
    created_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    updated_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE sprints ADD COLUMN IF NOT EXISTS sprint_slot INTEGER`,
  `ALTER TABLE sprints ADD COLUMN IF NOT EXISTS conflict_flag BOOLEAN NOT NULL DEFAULT FALSE`,
  `CREATE INDEX IF NOT EXISTS sprints_project_start_slot_idx ON sprints(project_id, start_date, sprint_slot)`,
  `CREATE TABLE IF NOT EXISTS tasks (
    id SERIAL PRIMARY KEY,
    project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
    sprint_id INTEGER REFERENCES sprints(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'To Do',
    priority TEXT NOT NULL DEFAULT 'Medium',
    assigned_to TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    created_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    updated_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    due_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS work_item_type TEXT NOT NULL DEFAULT 'TASK'`,
  `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS work_item_id TEXT`,
  `CREATE UNIQUE INDEX IF NOT EXISTS tasks_work_item_id_unique_idx ON tasks(work_item_id) WHERE work_item_id IS NOT NULL`,
  `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS severity TEXT`,
  `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS steps_to_reproduce TEXT`,
  `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS expected_result TEXT`,
  `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS actual_result TEXT`,
  `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS start_date DATE`,
  `DO $$ BEGIN
    ALTER TABLE tasks ADD CONSTRAINT tasks_work_item_type_check
      CHECK (work_item_type IN ('TICKET', 'REQUEST', 'BUG', 'TASK'));
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$`,
  `CREATE INDEX IF NOT EXISTS tasks_project_type_id_idx ON tasks(project_id, work_item_type, id)`,
  `CREATE TABLE IF NOT EXISTS leave_requests (
    id SERIAL PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    leave_type TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Pending',
    decided_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    decision_reason TEXT,
    decided_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE leave_requests ADD COLUMN IF NOT EXISTS decision_reason TEXT`,
  `ALTER TABLE leave_requests ADD COLUMN IF NOT EXISTS half_day BOOLEAN NOT NULL DEFAULT FALSE`,
  `ALTER TABLE leave_requests ADD COLUMN IF NOT EXISTS half_day_period TEXT`,
  `ALTER TABLE leave_requests ADD COLUMN IF NOT EXISTS start_time TEXT DEFAULT '09:00'`,
  `ALTER TABLE leave_requests ADD COLUMN IF NOT EXISTS end_time TEXT DEFAULT '18:00'`,
  `ALTER TABLE leave_requests ADD COLUMN IF NOT EXISTS duration NUMERIC(5,2) DEFAULT 1.0`,
  `ALTER TABLE leave_requests ADD COLUMN IF NOT EXISTS leave_days NUMERIC(5,2) DEFAULT 1.0`,
  `CREATE TABLE IF NOT EXISTS salary_policy_settings (
    id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
    weekly_off_days INTEGER[] NOT NULL DEFAULT ARRAY[0],
    hra_percent NUMERIC(5,2) NOT NULL DEFAULT 40,
    travel_percent NUMERIC(5,2) NOT NULL DEFAULT 8,
    medical_percent NUMERIC(5,2) NOT NULL DEFAULT 5,
    bonus_percent NUMERIC(5,2) NOT NULL DEFAULT 12,
    pf_percent NUMERIC(5,2) NOT NULL DEFAULT 12,
    professional_tax NUMERIC(12,2) NOT NULL DEFAULT 200,
    default_monthly_salary NUMERIC(12,2) NOT NULL DEFAULT 80000,
    unknown_leave_paid BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `INSERT INTO salary_policy_settings (id)
   VALUES (TRUE)
   ON CONFLICT (id) DO NOTHING`,
  `CREATE TABLE IF NOT EXISTS salary_leave_policies (
    leave_type TEXT PRIMARY KEY,
    is_paid BOOLEAN NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `INSERT INTO salary_leave_policies (leave_type, is_paid)
   VALUES
    ('Sick Leave', TRUE),
    ('Casual Leave', TRUE),
    ('Personal Leave', FALSE),
    ('Emergency Leave', FALSE)
   ON CONFLICT (leave_type) DO NOTHING`,
  `CREATE TABLE IF NOT EXISTS employee_salary_profiles (
    employee_id TEXT PRIMARY KEY,
    employee_source TEXT NOT NULL DEFAULT 'employees',
    monthly_salary NUMERIC(12,2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS salary_assignments (
    id SERIAL PRIMARY KEY,
    employee_id TEXT NOT NULL,
    employee_source TEXT NOT NULL DEFAULT 'employees',
    employee_name TEXT NOT NULL,
    employee_user_id TEXT,
    pay_month DATE NOT NULL,
    monthly_salary NUMERIC(12,2) NOT NULL,
    gross_salary NUMERIC(12,2) NOT NULL,
    total_deductions NUMERIC(12,2) NOT NULL,
    leave_deduction NUMERIC(12,2) NOT NULL,
    net_salary NUMERIC(12,2) NOT NULL,
    calculation JSONB NOT NULL DEFAULT '{}'::jsonb,
    assigned_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(employee_id, pay_month)
  )`,
  `CREATE INDEX IF NOT EXISTS salary_assignments_employee_month_idx ON salary_assignments(employee_id, pay_month)`,
  `INSERT INTO employee_salary_profiles (employee_id, employee_source, monthly_salary)
   SELECT e.employee_code, 'employees',
          CASE COALESCE(e.designation, '')
            WHEN 'Senior Engineer' THEN 95000
            WHEN 'Lead Data Scientist' THEN 105000
            WHEN 'Product Manager' THEN 90000
            WHEN 'DevOps Lead' THEN 98000
            WHEN 'ML Research Engineer' THEN 102000
            WHEN 'Full Stack Engineer' THEN 85000
            WHEN 'HR Specialist' THEN 72000
            WHEN 'Hardware Engineer' THEN 80000
            WHEN 'Power Systems Expert' THEN 88000
            WHEN 'Security Engineer' THEN 92000
            ELSE (SELECT default_monthly_salary FROM salary_policy_settings WHERE id = TRUE)
          END
   FROM employees e
   ON CONFLICT (employee_id) DO NOTHING`,
  `DO $$
   BEGIN
     IF to_regclass('public.cc1_app_staff') IS NOT NULL THEN
       INSERT INTO employee_salary_profiles (employee_id, employee_source, monthly_salary)
       SELECT s.id, 'cc1_app_staff',
              CASE COALESCE(s.designation, '')
                WHEN 'Senior Engineer' THEN 95000
                WHEN 'Lead Data Scientist' THEN 105000
                WHEN 'Product Manager' THEN 90000
                WHEN 'DevOps Lead' THEN 98000
                WHEN 'ML Research Engineer' THEN 102000
                WHEN 'Full Stack Engineer' THEN 85000
                WHEN 'HR Specialist' THEN 72000
                WHEN 'Hardware Engineer' THEN 80000
                WHEN 'Power Systems Expert' THEN 88000
                WHEN 'Security Engineer' THEN 92000
                ELSE (SELECT default_monthly_salary FROM salary_policy_settings WHERE id = TRUE)
              END
       FROM cc1_app_staff s
       ON CONFLICT (employee_id) DO NOTHING;
     END IF;
   END $$`,
  `CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    user_id TEXT REFERENCES users(user_id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'System',
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id SERIAL PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS chat_messages (
    id SERIAL PRIMARY KEY,
    sender_id TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS chat_conversations (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('channel', 'direct')),
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    avatar TEXT,
    direct_key TEXT UNIQUE,
    created_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS chat_conversation_members (
    conversation_id TEXT NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    member_role TEXT NOT NULL DEFAULT 'member',
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_read_at TIMESTAMPTZ,
    PRIMARY KEY (conversation_id, user_id)
  )`,
  `ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS conversation_id TEXT REFERENCES chat_conversations(id) ON DELETE CASCADE`,
  `ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS client_message_id TEXT`,
  `ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS message_type TEXT NOT NULL DEFAULT 'text'`,
  `ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT FALSE`,
  `ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS reply_to_message_id INTEGER REFERENCES chat_messages(id) ON DELETE SET NULL`,
  `ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS attachment JSONB`,
  `ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ`,
  `ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ`,
  `CREATE TABLE IF NOT EXISTS chat_reads (
    conversation_id TEXT NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    last_read_message_id INTEGER REFERENCES chat_messages(id) ON DELETE SET NULL,
    last_read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (conversation_id, user_id)
  )`,
  `INSERT INTO chat_conversations (id, kind, title, description, avatar)
   VALUES
    ('channel:announcements', 'channel', 'Announcements', 'Official company announcements and policy updates', 'Megaphone'),
    ('channel:leave-requests', 'channel', 'Leave Requests', 'Leave approvals, rejections, and status updates', 'CalendarDays'),
    ('channel:project-updates', 'channel', 'Project Updates', 'Project progress, milestones, and blockers', 'FolderOpen'),
    ('channel:sprint-updates', 'channel', 'Sprint Updates', 'Sprint ceremonies, tickets, and velocity tracking', 'Kanban'),
    ('channel:general', 'channel', 'General', 'General discussion, water-cooler chats', 'Hash'),
    ('channel:hr-updates', 'channel', 'HR Updates', 'HR policies, onboarding, performance news', 'Users'),
    ('channel:task-completions', 'channel', 'Task Completions', 'Task done notifications and recognition', 'CheckCircle2')
   ON CONFLICT (id) DO UPDATE SET
    title = EXCLUDED.title,
    description = EXCLUDED.description,
    avatar = EXCLUDED.avatar,
    updated_at = NOW()`,
  `INSERT INTO chat_conversation_members (conversation_id, user_id, member_role)
   SELECT c.id, u.user_id, 'member'
   FROM chat_conversations c
   CROSS JOIN users u
   WHERE c.kind = 'channel' AND u.status = 'Active'
   ON CONFLICT (conversation_id, user_id) DO NOTHING`,
  `CREATE TABLE IF NOT EXISTS chat_message_reactions (
    id SERIAL PRIMARY KEY,
    message_id INTEGER NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    reaction TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(message_id, user_id, reaction)
  )`,
  `CREATE TABLE IF NOT EXISTS events (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    event_type TEXT NOT NULL DEFAULT 'Event',
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ,
    project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
    sprint_id INTEGER REFERENCES sprints(id) ON DELETE SET NULL,
    series_id UUID,
    series_start_date DATE,
    series_end_date DATE,
    occurrence_date DATE,
    recurrence_frequency TEXT,
    recurrence_days INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
    description TEXT NOT NULL DEFAULT '',
    location TEXT,
    meeting_link TEXT,
    meeting_id TEXT,
    priority TEXT NOT NULL DEFAULT 'Medium',
    session TEXT,
    assigned_members TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    created_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL`,
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS sprint_id INTEGER REFERENCES sprints(id) ON DELETE SET NULL`,
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS series_id UUID`,
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS series_start_date DATE`,
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS series_end_date DATE`,
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS occurrence_date DATE`,
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS recurrence_frequency TEXT`,
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS recurrence_days INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[]`,
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS location TEXT`,
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS meeting_link TEXT`,
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS meeting_id TEXT`,
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'Medium'`,
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS session TEXT`,
  `ALTER TABLE events ADD COLUMN IF NOT EXISTS assigned_members TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[]`,
  `CREATE UNIQUE INDEX IF NOT EXISTS events_series_occurrence_unique_idx ON events(series_id, occurrence_date) WHERE series_id IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id SERIAL PRIMARY KEY,
    actor_user_id TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE INDEX IF NOT EXISTS employees_department_id_idx ON employees(department_id)`,
  `CREATE INDEX IF NOT EXISTS trainees_department_id_idx ON trainees(department_id)`,
  `CREATE INDEX IF NOT EXISTS project_members_user_id_idx ON project_members(user_id)`,
  `CREATE INDEX IF NOT EXISTS project_comments_project_idx ON project_comments(project_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS project_attachments_project_idx ON project_attachments(project_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS password_reset_tokens_user_idx ON password_reset_tokens(user_id)`,
  `CREATE INDEX IF NOT EXISTS tasks_assigned_to_idx ON tasks(assigned_to)`,
  `CREATE INDEX IF NOT EXISTS tasks_status_idx ON tasks(status)`,
  `CREATE INDEX IF NOT EXISTS leave_requests_user_id_idx ON leave_requests(user_id)`,
  `CREATE INDEX IF NOT EXISTS leave_requests_status_idx ON leave_requests(status)`,
  `CREATE INDEX IF NOT EXISTS notifications_user_id_idx ON notifications(user_id)`,
  `CREATE INDEX IF NOT EXISTS chat_conversations_kind_idx ON chat_conversations(kind)`,
  `CREATE INDEX IF NOT EXISTS chat_conversation_members_user_idx ON chat_conversation_members(user_id)`,
  `CREATE INDEX IF NOT EXISTS chat_messages_conversation_created_idx ON chat_messages(conversation_id, created_at, id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS chat_messages_sender_client_id_idx ON chat_messages(sender_id, client_message_id) WHERE client_message_id IS NOT NULL`,
  `CREATE INDEX IF NOT EXISTS chat_message_reactions_message_idx ON chat_message_reactions(message_id)`,
  `CREATE INDEX IF NOT EXISTS audit_logs_actor_user_id_idx ON audit_logs(actor_user_id)`,
  `CREATE TABLE IF NOT EXISTS dms_users (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role dms_role NOT NULL DEFAULT 'staff',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS dms_projects (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    description TEXT NOT NULL,
    created_by INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS dms_documents (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    project_id INTEGER NOT NULL,
    uploaded_by INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
];

export async function ensureDatabaseReady() {
  await db.execute(sql`SELECT 1`);

  for (const statement of CREATE_ENUM_STATEMENTS) {
    await db.execute(sql.raw(statement));
  }

  for (const statement of CREATE_TABLE_STATEMENTS) {
    await db.execute(sql.raw(statement));
  }

  return {
    ok: true,
    tables: [
      "users",
      "departments",
      "employees",
      "trainees",
      "projects",
      "project_members",
      "project_comments",
      "project_attachments",
      "sprints",
      "tasks",
      "leave_requests",
      "salary_policy_settings",
      "salary_leave_policies",
      "employee_salary_profiles",
      "salary_assignments",
      "notifications",
      "password_reset_tokens",
      "chat_conversations",
      "chat_conversation_members",
      "chat_messages",
      "chat_message_reactions",
      "chat_reads",
      "events",
      "audit_logs",
      "dms_users",
      "dms_projects",
      "dms_documents",
    ],
  };
}

export async function initializeDatabase() {
  try {
    return await ensureDatabaseReady();
  } catch (error) {
    console.error("Database initialization failed:", error);
    throw error;
  }
}
