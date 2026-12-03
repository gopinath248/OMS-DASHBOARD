# Smart CP database reference

Snapshot: 27 November 2026. Database name enforced by the application: `smart_cp`; engine: PostgreSQL. This dictionary reflects the checked-in initializer and supplemental SQL, not an introspected running database.

The runtime initializer defines 29 tables. `holidays` is separately declared in `sql_queries_used.sql`; `attendance_records` and `employee_leave_entitlements` are queried but have no table creation in the inspected application schema. Employee resignation and department-name columns are also queried without corresponding initializer additions. See the findings in [the project analysis](PROJECT_ANALYSIS.md).

`SERIAL` implies a sequence-backed integer; `TIMESTAMPTZ` is timezone-aware. The SQL below preserves field types, defaults and declared constraints without copying seed records or credentials. Additions are listed separately; an addition may repeat a field already present in CREATE TABLE for compatibility with older databases.

## users

[lib/db/src/init.ts](../lib/db/src/init.ts#L26)

```sql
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
```

Compatible schema additions:

```sql
ADD COLUMN avatar_url TEXT
ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT FALSE
```

## staff_user_id_sequences

[lib/db/src/init.ts](../lib/db/src/init.ts#L46)

```sql
name_prefix TEXT PRIMARY KEY,
    last_sequence BIGINT NOT NULL DEFAULT 0 CHECK (last_sequence >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
```

## departments

[lib/db/src/init.ts](../lib/db/src/init.ts#L51)

```sql
id SERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
```

## employees

[lib/db/src/init.ts](../lib/db/src/init.ts#L57)

```sql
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
```

Compatible schema additions:

```sql
ADD COLUMN resource_id TEXT
ADD COLUMN bio TEXT
```

## employee_resource_id_sequences

[lib/db/src/init.ts](../lib/db/src/init.ts#L73)

```sql
id SMALLINT PRIMARY KEY CHECK (id = 1),
    last_sequence BIGINT NOT NULL DEFAULT 0 CHECK (last_sequence >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
```

## trainees

[lib/db/src/init.ts](../lib/db/src/init.ts#L138)

```sql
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
```

Compatible schema additions:

```sql
ADD COLUMN phone TEXT
ADD COLUMN project_name TEXT
ADD COLUMN manager TEXT
ADD COLUMN start_date DATE
ADD COLUMN end_date DATE
ADD COLUMN cgpa NUMERIC(4,2)
ADD COLUMN year TEXT
ADD COLUMN gender TEXT
ADD COLUMN dob DATE
ADD COLUMN address TEXT
```

## projects

[lib/db/src/init.ts](../lib/db/src/init.ts#L172)

```sql
id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Planning',
    created_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    updated_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
```

Compatible schema additions:

```sql
ADD COLUMN category TEXT DEFAULT 'Web Application'
ADD COLUMN image_color TEXT DEFAULT 'from-blue-500 to-indigo-600'
ADD COLUMN start_date DATE
ADD COLUMN end_date DATE
```

## project_members

[lib/db/src/init.ts](../lib/db/src/init.ts#L186)

```sql
id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    member_role TEXT NOT NULL DEFAULT 'MEMBER',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(project_id, user_id)
```

## project_comments

[lib/db/src/init.ts](../lib/db/src/init.ts#L194)

```sql
id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    task_id INTEGER REFERENCES tasks(id) ON DELETE CASCADE,
    author_user_id TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
```

## project_attachments

[lib/db/src/init.ts](../lib/db/src/init.ts#L204)

```sql
id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    task_id INTEGER REFERENCES tasks(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    uploaded_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
```

## sprints

[lib/db/src/init.ts](../lib/db/src/init.ts#L215)

```sql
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
```

Compatible schema additions:

```sql
ADD COLUMN sprint_slot INTEGER
ADD COLUMN conflict_flag BOOLEAN NOT NULL DEFAULT FALSE
```

## tasks

[lib/db/src/init.ts](../lib/db/src/init.ts#L230)

```sql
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
```

Compatible schema additions:

```sql
ADD COLUMN work_item_type TEXT NOT NULL DEFAULT 'TASK'
ADD COLUMN work_item_id TEXT
ADD COLUMN severity TEXT
ADD COLUMN steps_to_reproduce TEXT
ADD COLUMN expected_result TEXT
ADD COLUMN actual_result TEXT
ADD COLUMN start_date DATE
```

## leave_requests

[lib/db/src/init.ts](../lib/db/src/init.ts#L259)

```sql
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
```

Compatible schema additions:

```sql
ADD COLUMN decision_reason TEXT
ADD COLUMN half_day BOOLEAN NOT NULL DEFAULT FALSE
ADD COLUMN half_day_period TEXT
ADD COLUMN start_time TEXT DEFAULT '09:00'
ADD COLUMN end_time TEXT DEFAULT '18:00'
ADD COLUMN duration NUMERIC(5,2) DEFAULT 1.0
ADD COLUMN leave_days NUMERIC(5,2) DEFAULT 1.0
```

## salary_policy_settings

[lib/db/src/init.ts](../lib/db/src/init.ts#L280)

```sql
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
```

## salary_leave_policies

[lib/db/src/init.ts](../lib/db/src/init.ts#L296)

```sql
leave_type TEXT PRIMARY KEY,
    is_paid BOOLEAN NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
```

## employee_salary_profiles

[lib/db/src/init.ts](../lib/db/src/init.ts#L309)

```sql
employee_id TEXT PRIMARY KEY,
    employee_source TEXT NOT NULL DEFAULT 'employees',
    monthly_salary NUMERIC(12,2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
```

## salary_assignments

[lib/db/src/init.ts](../lib/db/src/init.ts#L316)

```sql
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
```

## notifications

[lib/db/src/init.ts](../lib/db/src/init.ts#L374)

```sql
id SERIAL PRIMARY KEY,
    user_id TEXT REFERENCES users(user_id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'System',
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
```

## password_reset_tokens

[lib/db/src/init.ts](../lib/db/src/init.ts#L383)

```sql
id SERIAL PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
```

## chat_messages

[lib/db/src/init.ts](../lib/db/src/init.ts#L391)

```sql
id SERIAL PRIMARY KEY,
    sender_id TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
```

Compatible schema additions:

```sql
ADD COLUMN conversation_id TEXT REFERENCES chat_conversations(id) ON DELETE CASCADE
ADD COLUMN client_message_id TEXT
ADD COLUMN message_type TEXT NOT NULL DEFAULT 'text'
ADD COLUMN is_pinned BOOLEAN NOT NULL DEFAULT FALSE
ADD COLUMN reply_to_message_id INTEGER REFERENCES chat_messages(id) ON DELETE SET NULL
ADD COLUMN attachment JSONB
ADD COLUMN edited_at TIMESTAMPTZ
ADD COLUMN deleted_at TIMESTAMPTZ
```

## chat_conversations

[lib/db/src/init.ts](../lib/db/src/init.ts#L398)

```sql
id TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('channel', 'direct')),
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    avatar TEXT,
    direct_key TEXT UNIQUE,
    created_by TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
```

## chat_conversation_members

[lib/db/src/init.ts](../lib/db/src/init.ts#L409)

```sql
conversation_id TEXT NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    member_role TEXT NOT NULL DEFAULT 'member',
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_read_at TIMESTAMPTZ,
    PRIMARY KEY (conversation_id, user_id)
```

## chat_reads

[lib/db/src/init.ts](../lib/db/src/init.ts#L425)

```sql
conversation_id TEXT NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    last_read_message_id INTEGER REFERENCES chat_messages(id) ON DELETE SET NULL,
    last_read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (conversation_id, user_id)
```

## chat_message_reactions

[lib/db/src/init.ts](../lib/db/src/init.ts#L452)

```sql
id SERIAL PRIMARY KEY,
    message_id INTEGER NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    reaction TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(message_id, user_id, reaction)
```

## events

[lib/db/src/init.ts](../lib/db/src/init.ts#L460)

```sql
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
```

Compatible schema additions:

```sql
ADD COLUMN project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL
ADD COLUMN sprint_id INTEGER REFERENCES sprints(id) ON DELETE SET NULL
ADD COLUMN series_id UUID
ADD COLUMN series_start_date DATE
ADD COLUMN series_end_date DATE
ADD COLUMN occurrence_date DATE
ADD COLUMN recurrence_frequency TEXT
ADD COLUMN recurrence_days INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[]
ADD COLUMN description TEXT NOT NULL DEFAULT ''
ADD COLUMN location TEXT
ADD COLUMN meeting_link TEXT
ADD COLUMN meeting_id TEXT
ADD COLUMN priority TEXT NOT NULL DEFAULT 'Medium'
ADD COLUMN session TEXT
ADD COLUMN assigned_members TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[]
```

## audit_logs

[lib/db/src/init.ts](../lib/db/src/init.ts#L501)

```sql
id SERIAL PRIMARY KEY,
    actor_user_id TEXT REFERENCES users(user_id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
```

## dms_users

[lib/db/src/init.ts](../lib/db/src/init.ts#L527)

```sql
id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role dms_role NOT NULL DEFAULT 'staff',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
```

## dms_projects

[lib/db/src/init.ts](../lib/db/src/init.ts#L535)

```sql
id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    description TEXT NOT NULL,
    created_by INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
```

## dms_documents

[lib/db/src/init.ts](../lib/db/src/init.ts#L544)

```sql
id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    project_id INTEGER NOT NULL,
    uploaded_by INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
```

## Indexes and supplemental constraints

```sql
CREATE UNIQUE INDEX IF NOT EXISTS users_user_id_upper_idx ON users (UPPER(user_id));
CREATE UNIQUE INDEX IF NOT EXISTS employees_resource_id_uidx ON employees(resource_id);
CREATE INDEX IF NOT EXISTS sprints_project_start_slot_idx ON sprints(project_id, start_date, sprint_slot);
CREATE UNIQUE INDEX IF NOT EXISTS tasks_work_item_id_unique_idx ON tasks(work_item_id) WHERE work_item_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS tasks_project_type_id_idx ON tasks(project_id, work_item_type, id);
CREATE INDEX IF NOT EXISTS salary_assignments_employee_month_idx ON salary_assignments(employee_id, pay_month);
CREATE UNIQUE INDEX IF NOT EXISTS events_series_occurrence_unique_idx ON events(series_id, occurrence_date) WHERE series_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS employees_department_id_idx ON employees(department_id);
CREATE INDEX IF NOT EXISTS trainees_department_id_idx ON trainees(department_id);
CREATE INDEX IF NOT EXISTS project_members_user_id_idx ON project_members(user_id);
CREATE INDEX IF NOT EXISTS project_comments_project_idx ON project_comments(project_id, created_at);
CREATE INDEX IF NOT EXISTS project_attachments_project_idx ON project_attachments(project_id, created_at);
CREATE INDEX IF NOT EXISTS password_reset_tokens_user_idx ON password_reset_tokens(user_id);
CREATE INDEX IF NOT EXISTS tasks_assigned_to_idx ON tasks(assigned_to);
CREATE INDEX IF NOT EXISTS tasks_status_idx ON tasks(status);
CREATE INDEX IF NOT EXISTS leave_requests_user_id_idx ON leave_requests(user_id);
CREATE INDEX IF NOT EXISTS leave_requests_status_idx ON leave_requests(status);
CREATE INDEX IF NOT EXISTS notifications_user_id_idx ON notifications(user_id);
CREATE INDEX IF NOT EXISTS chat_conversations_kind_idx ON chat_conversations(kind);
CREATE INDEX IF NOT EXISTS chat_conversation_members_user_idx ON chat_conversation_members(user_id);
CREATE INDEX IF NOT EXISTS chat_messages_conversation_created_idx ON chat_messages(conversation_id, created_at, id);
CREATE UNIQUE INDEX IF NOT EXISTS chat_messages_sender_client_id_idx ON chat_messages(sender_id, client_message_id) WHERE client_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS chat_message_reactions_message_idx ON chat_message_reactions(message_id);
CREATE INDEX IF NOT EXISTS audit_logs_actor_user_id_idx ON audit_logs(actor_user_id);
```

Additional checks enforce resource ID formatting, allowed work-item types, nonnegative identifier counters, the singleton salary-policy row, and channel/direct conversation kinds. A partial unique index protects recurring event dates. The sprint index is not unique and therefore does not enforce one slot per project and month.

## Supplemental and missing relations

`holidays` is defined in the standalone SQL reference with id, name, holiday_date, category, description, created_by and created_at. That file is not called by the runtime initializer or Windows schema initialization. It is not a complete substitute for the runtime initializer.

`attendance_records` is expected to contain id, user_id, attendance_date, status, check_in, check_out, total_hours, notes, edited_by, edited_at and updated_at; check-in upserts require uniqueness of (user_id, attendance_date). These are inferred requirements from queries, not verified database DDL.

`employee_leave_entitlements` is expected to contain user_id and total_entitlement. Its key and constraints are not defined in the inspected DDL. A missing row has a code fallback of 24 days, but a missing table raises a database error.

Salary optionally queries `cc1_app_staff`, `cc1_app_leave_requests` and `cc1_app_events` when present. Salary holiday dates come from label-matched `events` and optional `cc1_app_events`, not the `holidays` table. These are legacy/optional inputs, not tables created by this initializer. The separate migration script reads users and DMS tables from the legacy `cc1_app` database.

DMS project creator, document project, and uploader fields are integer references without declared foreign keys. Salary employee codes and event participant names are also logical associations. Do not treat them as database-enforced relationships.
