-- SQL queries used by the CC1 application
-- Database: PostgreSQL
--
-- This file is a readable SQL reference compiled from:
--   cc1/lib/db/src/init.ts
--   cc1/artifacts/api-server/src/routes/*.ts
--   cc1/artifacts/api-server/src/lib/*.ts
--
-- Runtime parameters are represented by PostgreSQL placeholders ($1, $2, ...).
-- The application also uses Drizzle ORM for some DMS operations; those ORM
-- operations are not repeated here because their SQL is generated at runtime.

BEGIN;

-- ---------------------------------------------------------------------------
-- Database initialization and migrations
-- ---------------------------------------------------------------------------

CREATE TYPE IF NOT EXISTS user_role AS ENUM ('ADMIN', 'EMPLOYEE', 'INTERN');

CREATE TABLE IF NOT EXISTS users (
  user_id TEXT PRIMARY KEY,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role user_role NOT NULL DEFAULT 'EMPLOYEE',
  status TEXT NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login TIMESTAMPTZ,
  avatar_url TEXT,
  must_change_password BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS departments (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS employees (
  id SERIAL PRIMARY KEY,
  employee_code TEXT NOT NULL UNIQUE,
  resource_id TEXT UNIQUE,
  user_id TEXT REFERENCES users(user_id) ON DELETE SET NULL,
  department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
  designation TEXT,
  phone TEXT,
  bio TEXT,
  status TEXT NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trainees (
  id SERIAL PRIMARY KEY,
  trainee_code TEXT NOT NULL UNIQUE,
  user_id TEXT REFERENCES users(user_id) ON DELETE SET NULL,
  department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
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
  status TEXT NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS projects (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT DEFAULT 'Web Application',
  image_color TEXT DEFAULT 'from-blue-500 to-indigo-600',
  status TEXT NOT NULL DEFAULT 'Active',
  start_date DATE,
  end_date DATE,
  created_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS project_members (
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  member_role TEXT NOT NULL DEFAULT 'EMPLOYEE',
  PRIMARY KEY (project_id, user_id)
);

CREATE TABLE IF NOT EXISTS project_comments (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  author_user_id TEXT REFERENCES users(user_id) ON DELETE SET NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS project_attachments (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_type TEXT,
  file_size BIGINT,
  uploaded_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sprints (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Planned',
  start_date DATE,
  end_date DATE,
  sprint_slot INTEGER,
  conflict_flag BOOLEAN NOT NULL DEFAULT FALSE,
  created_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
  updated_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tasks (
  id SERIAL PRIMARY KEY,
  work_item_id TEXT UNIQUE,
  work_item_type TEXT NOT NULL DEFAULT 'TASK',
  project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE,
  sprint_id INTEGER REFERENCES sprints(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'Todo',
  priority TEXT NOT NULL DEFAULT 'Medium',
  assigned_to TEXT REFERENCES users(user_id) ON DELETE SET NULL,
  created_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
  severity TEXT,
  steps_to_reproduce TEXT,
  expected_result TEXT,
  actual_result TEXT,
  start_date DATE,
  due_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS leave_requests (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  leave_type TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  start_time TEXT DEFAULT '09:00',
  end_time TEXT DEFAULT '18:00',
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'Pending',
  decision_reason TEXT,
  half_day BOOLEAN NOT NULL DEFAULT FALSE,
  half_day_period TEXT,
  duration NUMERIC(5,2) DEFAULT 1.0,
  leave_days NUMERIC(5,2) DEFAULT 1.0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  category TEXT,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS holidays (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  holiday_date DATE NOT NULL,
  category TEXT,
  description TEXT,
  created_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS events (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  event_type TEXT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  location TEXT,
  meeting_link TEXT,
  meeting_id TEXT,
  priority TEXT NOT NULL DEFAULT 'Medium',
  session TEXT,
  project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  sprint_id INTEGER REFERENCES sprints(id) ON DELETE SET NULL,
  series_id UUID,
  occurrence_date DATE,
  recurrence_frequency TEXT,
  recurrence_days INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  assigned_members TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  created_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_user_id TEXT,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS employees_department_id_idx ON employees(department_id);
CREATE INDEX IF NOT EXISTS trainees_department_id_idx ON trainees(department_id);
CREATE INDEX IF NOT EXISTS project_members_user_id_idx ON project_members(user_id);
CREATE INDEX IF NOT EXISTS tasks_assigned_to_idx ON tasks(assigned_to);
CREATE INDEX IF NOT EXISTS tasks_status_idx ON tasks(status);
CREATE INDEX IF NOT EXISTS leave_requests_user_id_idx ON leave_requests(user_id);
CREATE INDEX IF NOT EXISTS notifications_user_id_idx ON notifications(user_id);
CREATE INDEX IF NOT EXISTS events_starts_at_idx ON events(starts_at);

-- ---------------------------------------------------------------------------
-- Common application queries
-- ---------------------------------------------------------------------------

-- Health check
SELECT 1;

-- Dashboard/application data
SELECT e.employee_code, e.resource_id, e.user_id, e.designation, e.phone,
       e.bio, e.status, e.created_at, u.full_name, u.email, u.role
FROM employees e
LEFT JOIN users u ON u.user_id = e.user_id
ORDER BY e.created_at DESC;

SELECT t.trainee_code, t.user_id, t.college, t.degree, t.phone,
       t.project_name, t.manager, t.start_date, t.end_date, t.status,
       u.full_name, u.email
FROM trainees t
LEFT JOIN users u ON u.user_id = t.user_id
ORDER BY t.created_at DESC;

SELECT p.id, p.name, p.description, p.status, p.category,
       p.image_color, p.start_date, p.end_date, p.created_by,
       p.created_at, p.updated_at
FROM projects p
ORDER BY p.updated_at DESC;

SELECT t.id, t.work_item_id, t.work_item_type, t.created_at,
       t.project_id, t.sprint_id, t.title, t.description, t.status,
       t.priority, t.assigned_to, t.created_by, t.due_date
FROM tasks t
ORDER BY t.created_at DESC;

SELECT id, category, title, message, read_at, created_at
FROM notifications
WHERE user_id = $1
ORDER BY created_at DESC;

SELECT id, title, event_type, starts_at, ends_at, description,
       location, meeting_link, project_id, sprint_id
FROM events
WHERE starts_at < $2 AND ends_at > $1
ORDER BY starts_at;

-- Authentication
SELECT user_id, password_hash, full_name, email, role, status,
       must_change_password
FROM users
WHERE LOWER(email) = LOWER($1);

UPDATE users
SET last_login = NOW(), updated_at = NOW()
WHERE user_id = $1;

-- Project access and membership
SELECT count(*)::int AS count
FROM project_members
WHERE project_id = $1 AND user_id = $2;

INSERT INTO project_members (project_id, user_id, member_role)
VALUES ($1, $2, $3)
ON CONFLICT (project_id, user_id)
DO UPDATE SET member_role = EXCLUDED.member_role;

DELETE FROM project_members
WHERE project_id = $1 AND user_id = $2;

-- Tasks
SELECT id, project_id, sprint_id, title, status, priority,
       assigned_to, due_date
FROM tasks
WHERE id = $1;

INSERT INTO tasks (project_id, sprint_id, title, description, status,
                   priority, assigned_to, created_by, due_date)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
RETURNING *;

UPDATE tasks
SET title = $2, description = $3, status = $4, priority = $5,
    assigned_to = $6, due_date = $7, updated_at = NOW()
WHERE id = $1
RETURNING *;

DELETE FROM tasks
WHERE id = $1
RETURNING id;

-- Leave requests
SELECT lr.id, lr.user_id, lr.leave_type, lr.start_date, lr.end_date,
       lr.start_time, lr.end_time, lr.reason, lr.status, lr.half_day,
       lr.half_day_period, lr.duration, lr.leave_days, lr.created_at
FROM leave_requests lr
WHERE lr.user_id = $1
ORDER BY lr.start_date DESC;

INSERT INTO leave_requests
  (user_id, leave_type, start_date, end_date, start_time, end_time,
   reason, half_day, half_day_period, duration, leave_days)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
RETURNING *;

UPDATE leave_requests
SET status = $2, decision_reason = $3, updated_at = NOW()
WHERE id = $1
RETURNING *;

-- Holidays
SELECT id, name, holiday_date, category, description, created_by, created_at
FROM holidays
WHERE holiday_date BETWEEN $1 AND $2
ORDER BY holiday_date;

INSERT INTO holidays (name, holiday_date, category, description, created_by)
VALUES ($1, $2, $3, $4, $5)
RETURNING *;

DELETE FROM holidays
WHERE id = $1
RETURNING id, name;

-- Events and recurring event cleanup
SELECT id, project_id, start_date, end_date
FROM sprints
WHERE id = $1;

DELETE FROM events
WHERE series_id = $1
  AND NOT (occurrence_date = ANY($2::date[]));

DELETE FROM events
WHERE id = $1
RETURNING id;

-- Chat
SELECT user_id
FROM chat_conversation_members
WHERE conversation_id = $1;

SELECT kind
FROM chat_conversations
WHERE id = $1;

INSERT INTO chat_messages
  (conversation_id, sender_id, body, message_type)
VALUES ($1, $2, $3, $4)
RETURNING *;

-- Audit logging
INSERT INTO audit_logs
  (actor_user_id, action, entity_type, entity_id, metadata)
VALUES ($1, $2, $3, $4, $5::jsonb);

COMMIT;
