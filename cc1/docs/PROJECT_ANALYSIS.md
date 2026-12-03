# Smart CP project architecture workflows and implementation analysis

Analysis date: 27 November 2026. Scope: the current working tree, including existing modified and untracked source files.

Smart CP is an internal workforce and project coordination application for Code Core. It combines employee and intern administration, project allocation, task and sprint tracking, leave requests, salary calculations, calendar events, notifications, and team chat. A separate Document Management System (DMS) provides project document storage with its own accounts and permissions.

The main business workflow is **provision people → assign projects → create and allocate work → track progress → review leave and operational records → calculate salary and report results**. Much of this workflow has real API and database implementations. Several screens mix those implementations with local demonstrations, and schema and authorization inconsistencies prevent describing the application as fully production-ready.

## Reading guide and evidence standard

- [API reference](API_REFERENCE.md): every explicit HTTP method and route registration, guard middleware, and source location.
- [Database reference](DATABASE_REFERENCE.md): initializer table definitions, column additions, indexes, and missing schema dependencies.
- [Source inventory](SOURCE_INVENTORY.md): workspace packages, frontend routes, source files, and declared dependencies.
- [Existing installation guide](../INSTALLATION_GUIDE.md), [installer build guide](../BUILD_INSTALLER.md), and [product key status](../PRODUCT_KEY_STATUS.md).

Status terminology used below:

| Status | Meaning |
| --- | --- |
| Implemented in source | The behavior has an identifiable implementation and supporting calls or storage. This is not a claim of a successful live deployment. |
| Partial | A meaningful implementation exists, but persistence, UI wiring, schema, authorization, or another required part is incomplete. |
| Local demonstration | The UI changes component state or browser storage, or generates sample content, without the claimed server workflow. |
| Not implemented | A surfaced capability has no corresponding execution path in the inspected source. |

The analysis follows executable code rather than historical prompts, filenames, or interface copy. No credentials, environment-file values, password hashes, reset tokens, or live user records are reproduced. The supplied request ends in section 12 after “Dashboard”; role workflows below also cover navigation, actions, and logout to complete its stated intent.

## 1 Application objective and boundaries

### Users and business value

The intended organization has administrators, employees, interns, HR staff, and managers. It needs a shared record of who works on which projects, who assigns tasks, what work is complete, who is absent, and what salary calculation has been recorded. Smart CP reduces switching between separate personnel lists, work boards, leave spreadsheets, and chat tools. Its useful implemented connections include assignment notifications, leave approval messages, project membership checks, recurring sprint meetings, and task status audit entries.

Business terms vary across the code. `StaffManagement` is presented as resource management; `StudentManagement`, `StudentDashboard`, and database `trainees` represent interns. “Planway”, “PLANYWAY”, and “Smart CP” coexist in branding, storage keys, and code. These are not three separate deployed products. The DMS is a distinct frontend and account domain within the same repository and API process.

### What the application currently supports

The source supports local password login, six main roles, administrator governance, employee/intern provisioning, projects and memberships, four kinds of work items, sprint boards, comments and attachments, leave submission and review, salary calculations and recorded assignments, recurring calendar events, persistent chat messages, and DMS CRUD/search/upload APIs. These capabilities are conditional on the required schema and deployment wiring being present.

It does not demonstrate actual bank payments, email delivery, an external help-desk service, a complete appraisal system, persistent shift scheduling, or product activation. Displayed success messages and charts must be interpreted using the implementation status in the module catalog.

### Repository map

| Area | Responsibility |
| --- | --- |
| `artifacts/smart-cp` | Main React application, layouts, role dashboards, operational pages, local API helpers |
| `artifacts/dms` | Separate React document portal with generated API hooks |
| `artifacts/api-server` | Express server, all main and DMS API routes, authentication, uploads, SSE |
| `artifacts/mockup-sandbox` | Developer component-preview application; not an end-user business module |
| `lib/db` | PostgreSQL pool, small Drizzle model set, raw SQL initialization and upgrades |
| `lib/api-spec` | OpenAPI definition and Orval generation configuration |
| `lib/api-client-react` | Generated TanStack Query hooks and a configurable fetch client |
| `lib/api-zod` | Generated request/response schemas and types |
| `scripts/src` | Database initialization and legacy authentication/DMS migration |
| `scripts/windows`, `SmartCP_Setup.iss` | Windows installation, protected configuration, service hosting, launcher |
| Root `.replit`, `replit.nix` | Historical Replit development workflow and environment configuration |
| `attached_assets` | Branding, images, historical requests and archives; not evidence of implemented features |

The workspace is managed with pnpm. It is a modular monolith: multiple frontend packages share one Express API process and one PostgreSQL database. It is not a microservice architecture.

## 2 Architecture and data communication

```mermaid
flowchart LR
  User[Main application user] --> Main[Smart CP React SPA]
  DocUser[DMS user] --> DMS[DMS React SPA]
  Main -->|Bearer JWT and JSON or multipart| API[Express API under /api]
  DMS -->|Separate DMS JWT and generated hooks| API
  API --> Auth[Main and DMS middleware]
  Auth --> Routes[Route handlers and business helpers]
  Routes -->|Parameterized pg queries| PG[(PostgreSQL smart_cp)]
  Routes -->|Drizzle for users and DMS| PG
  Routes --> Files[(Local upload directories)]
  Routes --> SSE[In-process SSE registry]
  SSE -->|Events over HTTP| Main
  Main --> Browser[(Local storage and component state)]
  DMS --> Browser
  Windows[Windows service host] -->|Protected process configuration| API
  Fonts[Google Fonts] --> Main
  Fonts --> DMS
```

### Frontend

Both production-oriented frontends use TypeScript, React 19.1.0 as declared in the workspace catalog, Vite, Wouter routing, Tailwind CSS, Radix-based UI components, Lucide icons, and TanStack Query providers. Charts use Recharts; animations use Framer Motion. Forms are mostly controlled React inputs with inline checks, even though reusable React Hook Form components and resolver dependencies are present.

The main app uses a distinctive shared-data approach:

1. `App.tsx` reads the local authentication session and requests `/api/app-data`.
2. `data/mockData.ts` starts with empty mutable arrays and replaces them with database results. Its name does not mean all records are mocked.
3. Pages use these arrays, page-specific fetches, and component state. `APP_DATA_UPDATED_EVENT` coordinates refreshes.
4. The root increments `dataVersion` and uses it as a router key, remounting pages when the aggregate data refreshes.
5. SSE events cause a debounced aggregate refresh, targeted browser events, unread-count refreshes, and optional chat sound/popups.

This supplies cross-screen updates but can reset unsaved component state on remount. It also creates two data projections: direct project/task routes return richer fields than the aggregate loader. The latter hardcodes project category/color, derives start date from creation, omits end date, and sets attachment counts to zero.

DMS more conventionally uses generated TanStack Query hooks, mutation callbacks, and query invalidation. Its `AuthProvider` restores `dms_token` and `dms_user` from local storage. `setupApiAuth()` supplies the token to the shared fetch client. Layout authentication checks the presence of a token; there is no equivalent of the main app's regular `/auth/me` refresh.

Sources: [main App](../artifacts/smart-cp/src/App.tsx), [shared data](../artifacts/smart-cp/src/data/mockData.ts), [main API helper](../artifacts/smart-cp/src/lib/api.ts), [DMS App](../artifacts/dms/src/App.tsx), [DMS auth](../artifacts/dms/src/lib/auth.tsx), [custom fetch](../lib/api-client-react/src/custom-fetch.ts).

### Routing and user experience

Main `ProtectedRoute` uses explicit allowed-role arrays. Unauthorized navigation returns the user to their own dashboard; missing or invalid sessions go to login. `AppLayout` combines the sidebar and topbar, with a wider chat layout. The sidebar shows role-dependent modules, while the topbar exposes search/navigation, notifications, theme/user controls and a live clock. Direct route access and server authorization are separate layers.

The main route set includes six dashboard paths, `/admin-management`, `/students`, `/students/:id`, `/staff`, `/staff/:id`, `/credentials`, `/leave`, `/tasks`, `/performance`, `/reports`, `/calendar`, `/intern/calendar`, `/notifications`, `/settings`, `/help`, `/shifts`, `/apply-leave`, `/projects`, `/projects/:id`, `/planway`, `/planway/:tab`, and `/commands`. Legacy dashboard aliases remain. DMS has its own `/dashboard`, `/projects`, `/projects/:id`, `/documents`, `/users`, and `/search` paths. See the source inventory for exact declarations.

Tables, cards, dialogs, tabs, badges, toasts, search/filter controls, scroll areas and responsive layout classes are implemented. Task boards use drag/drop and status-change dialogs. Presence of those classes and controls is not a browser accessibility or responsive-layout certification.

### Backend

Express 5 route modules act as controllers and contain most business logic. Helpers cover role inheritance, resource/user identifiers, work-item transitions, leave arithmetic, calendar recurrence, auditing, and SSE. There is no separate comprehensive service/repository layer.

`app.ts` installs Pino HTTP logging, permissive CORS, JSON and URL-encoded body parsing, and `/api` routes. In production it serves a single configured frontend directory and falls back to its `index.html` for non-API GET requests. Many handlers return explicit 400/401/403/404/409 errors and catch database errors as 500 or 503. Others rely on Express error handling; a uniform JSON error middleware is not installed.

Database communication mixes parameterized `pg` queries with Drizzle. Larger operations such as task creation, status updates, leave decisions, and administrator changes use transactions. Several other operations, including filesystem plus metadata writes and salary-message propagation, span separate writes without an encompassing transaction.

Pino redacts authentication/cookie headers and the request serializer strips query strings. `audit_logs` stores selected business actions. The shared `logAuditAction()` catches and logs failures instead of failing the main operation, whereas some task/admin audit inserts occur inside the business transaction. Audit coverage therefore varies.

Sources: [server app](../artifacts/api-server/src/app.ts), [route mounting](../artifacts/api-server/src/routes/index.ts), [logger](../artifacts/api-server/src/lib/logger.ts), [audit helper](../artifacts/api-server/src/lib/auditLog.ts).

## 3 Module and feature catalog

Role abbreviations in this section: SA = SUPER_ADMIN, A = ADMIN, E = EMPLOYEE, I = INTERN, H = HR, M = MANAGER. “All” means those six main roles, not DMS accounts. Backend exceptions are recorded explicitly rather than inferred from sidebar visibility.

| Module and purpose | User interactions and supporting implementation | API and data dependencies | Access and current status |
| --- | --- | --- | --- |
| Authentication and personal settings | Login by user ID/password, restore session, update name/phone, change password, upload/remove avatar, choose light/dark/system theme | `/auth/*`; `users`, `employees`, `trainees`, `password_reset_tokens`; local theme key; avatar files | All; implemented login/profile/password change. Reset delivery and forced temporary-password replacement are partial. |
| Super Admin governance | Admin counts, account search, create/edit, activate/deactivate, reset password and audit list; delete API also exists | `/superadmin/*`; `users`, `employees`, `audit_logs` | SA; substantial implementation, but creation omits required `resource_id` and can fail against the current schema. |
| Administrator dashboard | Personnel/project/task/leave counts, notification inbox, charts and downloadable HTML summary | `/app-data`, notification read APIs; aggregated main tables and DMS metadata | A dashboard route; partial analytics because trends/history and some scores are fixed or synthetic. SA has a separate governance dashboard. |
| Staff dashboards | Personal work/project overview, own leave history/application, attendance/holiday views, on-duty requests | `/app-data`, `/leave-requests`, `/attendance/*`, `/holidays` | E/H/M on distinct routes using `StaffDashboard`; partial because attendance/entitlement schema is missing from initialization. |
| Intern dashboard | Own tasks, assigned projects, progress and radar chart | `/app-data`; `trainees`, `tasks`, `project_members`; computed `performanceData` | I; partial. Leave balance is fixed at 10 Days, and most radar metrics are zero placeholders. |
| Resource management | List/search/filter employees, provision account, edit designation/details, delete, associate intern/project, export CSV/print; backend status/resignation operations | `/employees*`; `users`, `employees`, identifier counters, salary profiles, project memberships, trainees | Page SA/A/H/M; writes mostly SA/A, project assignment also H/M. Partial due to missing employee columns in schema. |
| Intern management | List/search/filter, provision and edit intern, delete, assign project in the UI, export CSV/print | `/interns*`; `users`, `trainees`, salary profiles, shared project data | Page SA/A/E/H/M; create/edit same set, delete SA/A. API provisioning exists; separate project selector changes cached UI records without membership persistence. |
| Personnel profiles | Details, contact data, assigned work and intern relationships, performance visualizations | Shared `/app-data` arrays; separate `/profile` API also exists | Employee profile page SA/A/H/M; intern profile SA/A/E/H/M. Partial: staff scores/history are synthetic and an unknown profile ID falls back to the first record. |
| Projects overview | Search/filter project cards, create projects, assign resources, inspect project/team details | `/projects`, `/projects/:id`; `projects`, `project_members`, users, notifications | All can open page; A/SA create through middleware. E/I normally see assigned projects. Partial role consistency and aggregate-field fidelity. |
| Work-item management | Project selection, task/ticket/request/bug tabs, search/filter/sort, create, edit, duplicate, delete, assign, move, priority and reason dialogs | `/tasks*`; `tasks`, `sprints`, project memberships, notifications, audit log | All page access; I cannot create. A-like creators assign employees; E assigns related interns. Only literal A has unrestricted PATCH management fields. Partial advanced menu actions. |
| Sprint planning | Summary, backlog, Kanban board, timeline, reports, project selection, two monthly sprint slots, assign/remove work from sprint, edit project | `/projects/:id/sprints`, `/tasks*`, `/projects*`; `sprints`, `tasks`, memberships | Page SA/A/E/H/M; backend sprint creation uses project access and can also admit an assigned I. Implemented core; partial slot integrity, permissions and burndown analytics. |
| Board collaboration | Add members, read/post/delete comments, upload/download project documents | `/projects/:id/members`, `/comments`, `/attachments`; project members/comments/attachments, disk files | Membership managers SA/A/H/M; project viewers can collaborate. Implemented with upload and integrity limitations. |
| Main project-detail documents | Select file, add/delete displayed document, download purported file | `ProjectDetail.tsx` component state; initially reads `dms_documents` metadata via `/app-data` | Local demonstration. Uploaded bytes are not sent; download generates a dummy PDF/HTML file. |
| Leave management | Own requests, on-behalf submission, dates/full/half-day selection, overlap and balance checks, edit/cancel, approve/reject with reason | `/leave-requests*`; leave requests, users, notifications, audit logs, chat, holidays, entitlements | All may apply via API; I has Apply Leave page; other roles use dashboard/leave page. Review SA/A only. Partial due to missing schema and accounting/transition issues. |
| Attendance and on-duty | Query personal/all attendance, summary, check-in, request official duty, administrative correction | `/attendance*`; expected `attendance_records`, users/employees, audit log | Authenticated access with query scoping; correction SA/A/H. Partial: expected table absent from supplied schema, no dedicated attendance route/page or checkout endpoint. |
| Calendar and holidays | Browse events, create/edit/delete, recurring weekday/custom-day meetings, project/sprint association and participants, holiday display | `/events*`, `/holidays*`, project/sprint/person lookups; events and holidays | All calendar page access; holiday writes SA/A. Partial security: event reads global and deletion has no ownership/role check. |
| Salary management | Select month, view records, calculate employee salary, inspect breakdown, record/update assignment, export/print | `/salary/dashboard`, `/salary/calculation/:employeeId`, `/salary/assign`; salary policy/profile/assignment tables, leave and optional holidays, chat/notifications | SA/A; calculation and recording implemented. No banking integration; attendance is derived from leave rather than clock records. |
| Chat Center | Channels, direct conversations, search, history, send/reply/react, read state, unread badges, online presence, popup/sound | `/chat/*`; conversations/members/messages/reads/reactions; SSE registry | All; core messaging implemented. Attachments are metadata, and several message fields/events have no edit/delete/pin/upload route. |
| Notifications | Search/filter, mark read/all read, delayed delete with undo; open task context; local board-movement detail/comment | `/app-data`, `/notifications/*`; notifications plus browser board history | All; persistent notifications implemented, board history remains browser-local. Global notification rows share read/delete state. |
| Performance | Select employee/intern, task/project completion and status counts, charts | Shared main data; task and project calculations | SA/A; useful work counts implemented. No persisted multi-metric appraisal workflow. |
| Reports | Attendance/performance/leave/task/program reports, filters, CSV and print, share controls | Client calculations over `/app-data`; no report API or report table | SA/A; partial. Ticket-by-type report returns empty data, and underlying placeholder metrics propagate. |
| Shift management | Request/approve/reject shift changes and show shift counts | React state only; `/app-data` returns `shifts: []` | All page access; local demonstration. Fixed offsets inflate displayed shift totals; no persisted shift table/API or review authorization. |
| Help Center | FAQ/search/articles/tutorial cards, contact form, ticket history | Local storage and timeouts, sample thumbnail URLs | All; content UI exists, support submission/contact delivery is a local demonstration. |
| Credential Management | Describes credential policy and provisioning | Static component only | SA/A; informational screen, not a credential management API. Its bootstrap variable names are stale. |
| DMS dashboard/search | Counts, recent documents, project-type breakdown, project/document search | `/dms/dashboard`, `/dms/search`; DMS tables | DMS admin/staff; implemented metadata operations. |
| DMS project/document management | Project CRUD, list/search documents, multipart upload, delete, file-download links | `/dms/projects*`, `/dms/documents*`; DMS tables and local files | DMS admin mutates, both roles read. Partial end-to-end: browser download links omit Bearer authentication; project deletion leaves documents behind. |
| DMS user administration | Create/edit/delete users and assign admin/staff | `/dms/users*`; `dms_users` | DMS admin only; implemented, with weak password validation and stale-token role risks. |
| Installation and service operation | Package app, install PostgreSQL if needed, initialize database, bootstrap SA, protect config, run local service and launcher | PowerShell, Inno Setup, .NET service host, PostgreSQL tools | Machine administrator installs; implemented tooling, not a verified fresh-install outcome. Product activation is not implemented. |

### Feature categories and status interpretation

| Requested feature category | Features and implementation status | Supporting modules |
| --- | --- | --- |
| Core | Project membership, work items and sprint tracking implemented; persistent workflow gaps listed above | Projects, tasks, sprint planning |
| User management | Local accounts and roles, staff/intern provisioning, profile edits implemented; administrator creation currently conflicts with resource-ID schema | Authentication, people, Super Admin |
| Business logic | Assignment hierarchy, work-item states, leave overlap/balance checks, salary calculations implemented in code; accounting and schema limitations remain | Tasks, leave, salary |
| Dashboard | Role-specific landing pages and live aggregate counts implemented; historical trend and some score displays partial | Four dashboard components serving six main roles |
| Data management | SQL CRUD, upload metadata, file storage, search and CSV/print implemented in selected modules; main project-detail document controls are demonstrations | People, projects, boards, DMS |
| Communication | Persisted chat, replies, reactions, notifications and SSE implemented; email and help-desk delivery not implemented | Chat, notifications, auth reset, help |
| Automation | Post-write notifications, recurrence expansion, identifier allocation and UI refresh implemented; no durable job queue or cron runner found | API helpers, route handlers, service host |
| Analytics and reporting | Client-side work/leave summaries implemented; full attendance/appraisal/history analytics partial | Reports, performance, dashboards, sprint reports |
| Security | Hashing, JWT verification, some live role checks, parameterized queries and upload bounds implemented; security gaps in section 9 | Auth, middleware, routes, installer |
| Integration | PostgreSQL, local disk, external font assets and browser share links implemented; no payment/email/AI provider integration found | Section 8 |
| Administrative | User governance, salary recording, leave review, project allocation and holiday writes implemented or partial as cataloged | SA/A modules |
| Advanced | Optimistic task concurrency, advisory locks, recurring-event expansion, SSE and Windows protected service config implemented | Tasks, calendar, realtime, installer |

Feature status is scoped to individual behaviors. For example, “chat implemented” does not imply attachment upload exists, and “salary implemented” means calculating and recording an assignment, not transferring funds.

## 4 Startup authentication and shared workflow

### Server startup

`index.ts` first loads environment configuration, imports the database and Express app, validates `PORT`, optionally initializes the database, optionally bootstraps the first Super Admin, and starts listening. Initialization is enabled unless `RUN_DATABASE_INIT` is exactly `false`. A schema/bootstrap failure stops startup. Production requires both an appropriate JWT configuration and `SMART_CP_WEB_ROOT`; DMS middleware is imported in the same process and independently requires `SESSION_SECRET` in production.

The environment loader considers `.env`, `.env.local`, `.env.development`, and `.env.development.local` in that order. It assigns only unset variables, so the first file wins rather than later files overriding it. It does not select files based on production mode. `SMART_CP_PROTECTED_CONFIG=true` bypasses this loader for installed service operation.

### Main application session

```mermaid
sequenceDiagram
  actor U as User
  participant UI as React app
  participant API as Express API
  participant DB as PostgreSQL
  participant RT as SSE registry
  U->>UI: Open site and enter user ID/password
  UI->>API: POST /api/auth/login
  API->>DB: Find normalized user ID
  API->>API: Compare bcrypt hash and check role/status
  alt Credentials accepted and account active
    API->>DB: Update last_login
    API->>RT: Mark online
    API-->>UI: JWT and safe user profile
    UI->>UI: Save auth_token/auth_user and choose dashboard
    UI->>API: GET /api/app-data with Bearer token
    API->>DB: Parallel aggregate queries
    DB-->>API: Records
    API-->>UI: Frontend projections
    UI->>UI: Replace shared arrays and render dashboard
    UI->>API: GET /api/chat/events with query token
    API->>RT: Register connection
    loop Protected page session check every 30 seconds
      UI->>API: GET /api/auth/me
      API->>DB: Check current user role and status
      API-->>UI: User or authentication error
    end
  else Invalid credentials or disabled account
    API-->>UI: 400, 401, or 403 error
    UI-->>U: Login error
  end
```

The main JWT defaults to eight hours, configurable by `JWT_EXPIRES_IN`. The frontend decodes expiry when reading a session but relies on the backend for signature verification. `ProtectedRoute` periodically calls `/auth/me`; network/server failures retain the local session, while 401/403 clears it. Many API endpoints merely verify the token, so browser session validation is not a universal server-side revocation mechanism.

Logout calls `/auth/logout` to update presence, removes main local-storage session keys, clears shared app data, and closes the frontend SSE connection. It does not revoke the JWT. Password changes also leave previously issued tokens valid until expiry. DMS logout only clears its separate browser session.

## 5 End-to-end operational workflows

### Provisioning and project allocation

1. An installation/bootstrap process creates the first SA account if one does not already exist. The bootstrap validates password strength and uses a transaction plus advisory lock.
2. SA opens Admin Management and creates A accounts. The intended account+employee+audit transaction exists, but its employee insert must be corrected to supply the required resource ID before this works against the current initializer schema.
3. A creates employees/resources with designation, supported role, salary, contact details and a temporary password. The backend hashes the password, allocates identifiers, creates the related user/profile/salary rows, and returns safe profile data.
4. Authorized staff create interns, supplying program/project dates and personnel fields. People APIs use validation and transaction boundaries, but list/profile queries depend on employee columns missing from the initializer.
5. A creates a project, supplies optional resource assignees, and the API inserts project memberships and notifications. Notifications and project SSE events update recipients' views.
6. Resource-to-intern assignment can derive from an explicit manager reference or shared project membership. The manager field is text matched against name, employee code, or user ID, not a supervisor foreign key.

Sources: [bootstrap](../artifacts/api-server/src/bootstrap-superadmin.ts), [administrator routes](../artifacts/api-server/src/routes/superadmin.ts), [people routes](../artifacts/api-server/src/routes/people.ts), [project routes](../artifacts/api-server/src/routes/projects.ts).

### Work items and sprint boards

```mermaid
flowchart TD
  P[Choose accessible project] --> W[Load project work items and sprints]
  W --> C{Create or update}
  C -->|Create| R[Check role, assignee and project/sprint relationship]
  R --> V[Validate type, fields, status, priority and bug reproduction steps]
  V --> ID[Allocate identifier inside transaction]
  ID --> Save[Insert task and assignment notification]
  C -->|Update| Own[Check management rights or assignee/creator]
  Own --> State[Validate status and require movement reason]
  State --> Version[Compare xmin row version]
  Version -->|Conflict| Reload[Return 409 and reload]
  Version -->|Current| Update[Update task and write status audit]
  Save --> Commit[Commit database transaction]
  Update --> Commit
  Commit --> Live[Emit task and recipient notification events]
  Live --> Refresh[Refresh board and aggregate data]
```

All work items live in `tasks`, distinguished by `work_item_type`. The allowed status sets are:

| Type | Allowed statuses | Transition behavior |
| --- | --- | --- |
| TASK | To Do, In Progress, Testing, Review, Blocked, Done, Completed | The helper accepts movement to any valid task status; the displayed transition map is not enforced for TASK. |
| TICKET | Open, In Progress, Resolved, Closed | Specific transition graph, including reopening, is enforced. |
| REQUEST | Submitted, Approved, Fulfilled, Rejected, Closed | Specific approval/fulfillment/rejection graph is enforced. |
| BUG | New, In Progress, Fixed, Retested, Reopened, Closed | Specific fix/retest/reopen graph is enforced; reproduction steps required. |

Creates require an assignee: SA/A/H/M creation logic selects an active EMPLOYEE; E selects an active intern linked by manager identity or shared project. I cannot create work items. Edit logic differs: `tasks.ts` uses literal `actorRole === "ADMIN"` for broad management fields. SA/H/M do not inherit this branch and can be rejected even when their UI exposes related controls.

Task display IDs use `CCG-TSK-YYMM-NNN`; TASK primary keys encode month/sequence as negative integers. TICKET persists a separate `CCG-TKT-YYMM-NNN` display ID with a serial primary key. These two creation branches use advisory locking and a 001–999 allocation range. BUG and REQUEST use ordinary inserts and formatted fallback IDs; do not assume identical monthly allocation for all types. Deleted sequence gaps can be reused, so display identifiers are not an immutable audit identity by themselves.

The update uses PostgreSQL `xmin` as an optimistic concurrency version and checks it in the actual `UPDATE` predicate. Status changes require a reason and write an audit row. Assignment and project movement can create recipient notifications. Task events currently broadcast complete task payloads to all SSE clients, an access-control concern described later.

Sprint creation accepts slots 1 or 2, checks start/end month equality, and counts existing non-conflict sprints for that project/month. The schema has a non-unique index, not a unique slot constraint; concurrent requests and duplicate slot numbers are not fully protected. The API does not implement a full sprint update/delete lifecycle. Assignment/removal changes a task's `sprintId`. Story points are inferred from priority (Critical 8, High 5, Medium 3, Low 1), not independently estimated and stored. Timeline/status summaries use fetched sprint records, while burndown history is hardcoded.

Sources: [work item rules](../artifacts/api-server/src/lib/work-items.ts), [task routes](../artifacts/api-server/src/routes/tasks.ts), [task page](../artifacts/smart-cp/src/pages/TaskManagement.tsx), [sprint page](../artifacts/smart-cp/src/pages/PlanWay.tsx), [point helper](../artifacts/smart-cp/src/lib/taskPoints.ts).

### Leave request and review

```mermaid
flowchart TD
  Applicant[Applicant or authorized on-behalf submitter] --> Form[Type, dates, reason and single-date duration]
  Form --> Validate[Validate dates and reason of at least 15 characters]
  Validate --> Overlap[Check Pending or Approved overlap]
  Overlap --> Days[Calculate working-day duration]
  Days --> Balance[Load entitlement and approved usage]
  Balance --> Insert[Save Pending request, reviewer notifications and channel activity]
  Insert --> Review[Super Admin or Admin reviews]
  Review --> Own{Own request}
  Own -->|Yes| Deny[Reject self-review]
  Own -->|No| Decision{Approve or reject}
  Decision -->|Approve| Approved[Save Approved and decision metadata]
  Decision -->|Reject with reason| Rejected[Save Rejected and decision metadata]
  Approved --> Notify[Notify applicant and reviewers through SSE]
  Rejected --> Notify
  Approved --> Salary[Approved leave considered by salary calculator]
```

The leave calculator excludes Sundays and database holiday dates for full-day ranges. Single-date half-day requests return 0.5 early. The general calculator returns at least 0.5 even when a range has no working days. Entitlement defaults to 24 only if the entitlement table exists and has no matching row. Available balance subtracts approved usage, while pending usage is reported separately. Usage is not limited to a year in the current query. The pending-request edit check additionally adds the old request duration to available balance even though pending usage was not subtracted, allowing an over-generous edit limit.

Applicants can edit pending requests; cancellation allows the owner or SA/A/H and only rejects an already-cancelled request. Review is restricted to SA/A and prevents self-approval. The review update does not require the existing status to be Pending, so final decisions can be overwritten. Overlap and balance checks occur before the insert transaction and do not serialize simultaneous submissions. These are current business-rule limitations, not intended policy assertions.

The source depends on `holidays` and `employee_leave_entitlements`; the runtime initializer does not create them. The holiday API's built-in government-holiday display rows are not automatically inserted into the table used by leave calculations. Displaying a holiday therefore does not guarantee that leave arithmetic excludes it.

Sources: [leave routes](../artifacts/api-server/src/routes/leave.ts), [leave calculator](../artifacts/api-server/src/lib/leaveCalculator.ts), [holiday routes](../artifacts/api-server/src/routes/holidays.ts).

### Attendance and salary

Check-in upserts a record for the current date, preserves an existing check-in value, sets Present on insertion and initially records 8 hours. It is not a worked-time calculation and there is no checkout endpoint. On-duty requests save a date, reason and optional document URL in notes as `On Duty Pending`; they do not upload a supporting file. SA/A/H can correct attendance. The attendance summary groups stored status values and reports half-day count as zero.

Salary is computed on demand:

1. Load staff salary profiles and policy percentages; optionally read legacy staff/leave/event sources when their tables exist.
2. Establish calendar days and configurable weekly offs. Treat `events` records whose type/title contains holiday, or whose title contains closed, as holidays; optionally include `cc1_app_events`. This calculation does not read the `holidays` table used by the leave calculator.
3. Count approved paid/unpaid leave within the working-day set, ignoring Pending, Rejected and Cancelled requests and deduplicating matching leave entries.
4. Compute allowances from base monthly salary, then gross salary, daily rate, unpaid leave deduction, provident fund, professional tax, total deductions and nonnegative net salary.
5. Record a JSON calculation snapshot in `salary_assignments`, unique per employee code and pay month. An existing record requires `updateExisting` to bypass the initial conflict response.
6. Write salary chat/notification activity and emit recipient events.

The implemented formula is `gross = base + HRA + travel + medical + bonus`; `daily rate = gross / working days`; `deductions = PF + professional tax + unpaid days × daily rate`; `net = max(gross − deductions, 0)`. These are application defaults, not a verified payroll or tax compliance model. No financial guidance is implied. Recorded attendance does not drive this calculator: its “present days” are working days minus approved leave. The outgoing chat text about crediting salary is not evidence of any bank transaction. The unused `usedByDate` map does not prevent all overlapping leave from being counted twice, and cross-month leave allocation needs careful validation.

Sources: [attendance](../artifacts/api-server/src/routes/attendance.ts), [salary](../artifacts/api-server/src/routes/salary.ts), [salary UI](../artifacts/smart-cp/src/pages/SalaryManagement.tsx).

### Calendar recurrence

The calendar supports single events, weekdays, or selected custom days over a bounded date range. Dates and 24-hour times are validated; schedules spanning more than 366 inclusive days are rejected. Sprint meetings check the project/sprint association, sprint bounds, and that selected participant names belong to employees assigned tasks in that sprint.

Creation materializes occurrences immediately into `events`, using a UUID series and unique series/date index. An advisory lock and duplicate query protect matching schedules. Editing an entire series updates/adds occurrences and removes dates outside the new schedule. Editing one occurrence detaches it from its series. Deletion can target one occurrence or a series. This is request-driven expansion, not a scheduled background job. Times are stored and formatted as UTC wall-clock values; there is no user timezone preference or explicit India-local conversion in this workflow.

Event list and SSE broadcasts are global. Create/update checks project access when a project is supplied, but not event ownership. Delete does not check owner or project membership. Meeting links are stored strings, not automatically created Zoom/Teams/Google Calendar meetings.

Sources: [events](../artifacts/api-server/src/routes/events.ts), [recurrence helper](../artifacts/api-server/src/lib/calendar-events.ts), [calendar UI](../artifacts/smart-cp/src/pages/Calendar.tsx).

### Chat and notifications

The chat bootstrap ensures active users belong to the predefined channels, returns conversations/people and supports read-state tracking. Direct conversations use a stable sorted-user key and membership rows. Channel access is available to authenticated main users; direct conversations check membership. Messages persist before being emitted. `clientMessageId` provides sender-scoped deduplication. Reply metadata and one selected reaction per user are supported by route logic.

SSE uses `/chat/events?token=...`, a process-local client map and 25-second heartbeats. Main App listens for chat, presence, notification, task, project, leave, event and sprint events. Reconnection is browser EventSource behavior; there is no persistent event replay queue or cross-process pub/sub.

Incoming chat can update unread badges, play a short Web Audio tone and show a dismissible popup. Browser autoplay policy can block audio. Typing has a server endpoint, but the current main chat page does not call it. The schema's attachment JSON, pin/edit/delete fields and frontend event listeners do not establish complete upload or message editing/deletion features: those mutation routes are absent.

Persistent notifications use per-user rows, with nullable `user_id` for global records. Local board-move audit notifications use browser storage keys shared across accounts in the same browser. They are distinct from server task status audits. Deleting a notification in the UI waits six seconds to permit undo; this is a frontend timer, not a durable server job.

Sources: [chat API](../artifacts/api-server/src/routes/chat.ts), [realtime registry](../artifacts/api-server/src/lib/realtime.ts), [chat UI](../artifacts/smart-cp/src/pages/Commands.tsx), [notifications](../artifacts/api-server/src/routes/notifications.ts), [local board history](../artifacts/smart-cp/src/lib/boardAudit.ts).

### DMS and file handling

```mermaid
sequenceDiagram
  actor U as DMS user
  participant UI as DMS frontend
  participant API as DMS routes
  participant DB as PostgreSQL DMS tables
  participant FS as Local disk
  U->>UI: Login with email/password
  UI->>API: POST /api/dms/auth/login
  API->>DB: Find DMS user and verify hash
  API-->>UI: Seven-day DMS JWT and profile
  UI->>API: Dashboard, project and document queries
  alt DMS admin uploads
    UI->>API: Multipart file/title/projectId with Bearer token
    API->>FS: Multer writes file
    API->>DB: Validate project and insert metadata
    API-->>UI: Document record
    UI->>UI: Invalidate relevant query caches
  end
  U->>UI: Click current download anchor
  UI->>API: GET file URL without Authorization header
  API-->>UI: 401 under current Bearer-only middleware
  Note over UI,API: Authenticated file endpoint exists; download UI needs a token-bearing fetch
```

There are three separate file flows, not one integrated document subsystem:

| Flow | Stored data and validation | Current behavior |
| --- | --- | --- |
| Avatar | `users.avatar_url` plus disk file; 3 MB limit; MIME, extension and simple PNG/JPEG/WEBP signature checks; UUID filename | Authenticated mutation, public static retrieval; replacing/removing avatar attempts old-file cleanup. |
| Project attachment in sprint board | `project_attachments` plus disk file; 10 MB limit; PDF/DOCX/XLSX/CSV MIME and extension checks; UUID filename | Project-access checks on upload/list/download; token-bearing frontend fetch downloads bytes. No malware scanning or full content validation. |
| DMS document | `dms_documents` plus disk file; 50 MB limit; title and project validation; generated filename | DMS-admin upload/delete, authenticated read/file API. No type allowlist. Download anchors lack token; invalid metadata after disk upload can leave orphan files. |

Main `ProjectDetail.tsx` is a fourth UI experience but not a fourth persistent file service: its uploads/deletes are local and downloads fabricate sample content. `/app-data` loads DMS document metadata and compares DMS project IDs to main project IDs, although `dms_projects` and `projects` are independent tables. Matching integer IDs do not prove that the documents belong to the displayed main project.

DMS project deletion does not cascade or manually delete its documents/files, because those reference columns lack foreign keys. Document deletion removes metadata then attempts a synchronous file unlink. File and database mutations are not atomic. The legacy migration copies document metadata/path values; it does not establish that the corresponding binary files have been transferred.

## 6 Workflows and access by user role

All six main roles log in through the same user-ID/password endpoint, load the aggregate data, use their allowed routes and share the same logout mechanism. DMS roles use a separate email/password login, token and user table.

```mermaid
flowchart TD
  L[Main login] --> R{Current main role}
  R -->|SUPER_ADMIN| SA[Governance dashboard and Admin Management]
  R -->|ADMIN| A[Organization dashboard and operations]
  R -->|HR| H[Staff dashboard and personnel coordination]
  R -->|MANAGER| M[Staff dashboard and project coordination]
  R -->|EMPLOYEE| E[Own dashboard and assigned projects]
  R -->|INTERN| I[Intern dashboard and assigned work]
  SA --> Shared[Allowed modules, chat, calendar, settings and notifications]
  A --> Shared
  H --> Shared
  M --> Shared
  E --> Shared
  I --> Shared
  Shared --> Logout[Logout clears browser session and updates presence]
  DL[DMS email login] --> DR{DMS role}
  DR -->|admin| DA[Manage users, projects and documents]
  DR -->|staff| DS[Read, search and request files]
```

| Role | Landing page and normal activity sequence | Boundaries and exceptions |
| --- | --- | --- |
| SUPER_ADMIN | `/superadmin/dashboard` → inspect administrator totals → `/admin-management` → create/edit/toggle/reset admins and inspect audit history → operational modules → logout | Middleware inherits A access, but literal role checks in project listing and task updates do not consistently do so. Admin creation has a resource-ID schema conflict. |
| ADMIN | `/admin/dashboard` → review counts/notifications → manage resources/interns → create/assign project → task/sprint board → review leave → record salary → performance/reports → logout | No Admin Management access. Cannot use employee creation to create another administrator. Main document-detail controls and some analytics are demonstrations. |
| HR | `/hr/dashboard` → personal leave/attendance → resource/intern lists → provision/edit interns and coordinate project assignments → calendar/chat → logout | Staff mutations mostly SA/A only. HR can edit attendance and submit on behalf; cannot approve/reject leave under current reviewer rule. No salary/reports/performance route. |
| MANAGER | `/manager/dashboard` → personal records → resource/intern oversight → project membership/assignment → sprint planning and calendar → chat → logout | Can create/edit interns and manage project allocation, but not unrestricted employee CRUD, attendance correction, salary or leave approval. Task management PATCH privileges are narrower than creation. |
| EMPLOYEE | `/employee/dashboard` → assigned projects → own tasks → provision/manage interns → create work for linked interns → sprint board → submit own leave/on-duty → chat → logout | No staff management page, salary, reports or performance page. Can access intern records through APIs more broadly than a strict supervisor-only policy would allow. |
| INTERN | `/intern/dashboard` → own task/project views → update assigned task status with reason → `/apply-leave` for leave or on-duty → calendar/chat/notifications → settings → logout | No `/planway` route, personnel lists or task creation UI. Backend project/sprint permissions are not identical to route visibility; assigned-project sprint creation is not explicitly denied by role. |
| DMS admin | `/` login → `/dashboard` → create/edit projects → upload documents → manage users → search/delete → logout | Token role is trusted until expiry; no live role lookup on each privileged request. Upload and metadata CRUD exist; download UI needs correction. |
| DMS staff | `/` login → `/dashboard` → browse projects/documents → search → click download → logout | Read access is global within DMS; no per-project ACL. Mutations are admin-only; current download link fails Bearer-only authentication. |

The route guards are a navigation policy, not proof of data isolation. In particular, `/app-data` returns all employee/intern records, tasks, leave records, event summaries and DMS document metadata to any valid main token, while only its project query is role-scoped. See section 9.

## 7 Core objects and database architecture

### Storage and schema ownership

PostgreSQL database `smart_cp` is enforced in `connection-string.ts`. The connection is a shared `pg.Pool`; Drizzle wraps that pool. If `DB_PASSWORD` is set, separate `DB_*` values take precedence over `DATABASE_URL`. Otherwise a supplied `DATABASE_URL` is used and its database pathname checked. No production database was introspected for this analysis.

The authoritative runtime schema is mostly raw SQL in `lib/db/src/init.ts`. Drizzle declares only `users` and the three DMS tables. Consequently `drizzle-kit push` is not a complete main-application migration mechanism. Initialization executes idempotent-looking DDL statements sequentially, with data backfills and seed policies/channels, but has no numbered migration history or all-or-nothing transaction. The standalone SQL reference differs from it and is not automatically executed.

### Entity responsibilities and relationships

The database reference contains field-level definitions and indexes; this table describes how those entities participate in business workflows.

| Entity | Important attributes and identity | Relationships, operations and consumers |
| --- | --- | --- |
| `users` | Text `user_id` PK, unique email, password hash, role/status enums, name, avatar, password-change flag, timestamps | Central main identity. One-to-one optional employee/intern profiles; referenced by assignments, leave, chat, audit and notifications. Login, provisioning, profile update, deactivate/delete. |
| `departments` | Serial PK, unique name, timestamps | Employee/intern `department_id`; deleting a department sets those references null. No standalone department CRUD UI/API. |
| `employees` | Serial PK; unique user/code/resource ID; designation, phone, bio, department, status, audit users | Resource management and salary/project membership mapping. `resource_id` is required and formatted `CCGHTS-RES-NNN...`. Route-only department/resignation fields are not supplied by initializer. |
| `trainees` | Serial PK, unique user and trainee code, college/degree/CGPA/year, dates, contact/demographic data, project/manager text, department/status | Intern provisioning, assignment, dashboard and reports. Manager/project-name strings are not foreign keys. |
| Identifier counters | `staff_user_id_sequences.name_prefix` and `employee_resource_id_sequences.id=1`; nonnegative bigint counters | User/resource allocation and backfill. Staff IDs normalize names and use padded suffixes; resource identity is independent of employee code. |
| `projects` | Serial PK, name, description, status, category/color, start/end, creator/updater | Main project portfolio; members/sprints/comments/attachments; tasks and events. Create/read/update implemented; no main project delete route. |
| `project_members` | Serial PK, project/user FKs, `member_role`, unique project/user pair | Many-to-many project access, allocations and notifications. `member_role` is separate from global account role. |
| `sprints` | Serial PK, project FK, name/status, dates, slot, conflict flag, audit users | Sprint planning and meeting bounds; contains tasks. Create/list APIs; two-slot rule partly application-enforced. |
| `tasks` | Integer PK, optional unique display ID, type/title/description/status/priority, project/sprint/assignee FKs, dates, bug fields, audit users | Shared task/ticket/request/bug model. CRUD, state transition, assignment, board/report derivation; `xmin` supplies an unmodeled concurrency token. |
| `project_comments` | Serial PK, project FK, optional task FK, author FK, body, timestamps and soft-delete timestamp | Project collaboration. Current project routes create project comments; optional task FK does not prove task-level comment UI integration. |
| `project_attachments` | Serial PK, project/optional task FKs, filename/path/type/size, uploader, timestamp | Project board uploads and downloads; binary content on disk. |
| `leave_requests` | Serial PK, user FK, type, dates/times, reason, status, duration/leave_days, half-day metadata, decision user/reason/time | Submission, modification, review/cancel, notifications and salary inputs. Status is text, not a DB enum/transition constraint. |
| `salary_policy_settings` | Singleton boolean PK; weekly off array, allowance/deduction percentages, tax, default salary and unknown-leave policy | Salary calculation; initializer provides defaults. No policy-edit API found. |
| `salary_leave_policies` | Leave type text PK, paid boolean and timestamps | Classifies leave for salary. Seeded policies include paid sick/casual and unpaid personal/emergency leave. |
| `employee_salary_profiles` | Employee-code text PK, source text, monthly salary | Polymorphic logical reference to employee/intern/legacy code; no FK. People create/update and salary read. |
| `salary_assignments` | Serial PK, employee identity/name snapshot, month, amounts, JSON calculation, assigning user, timestamps; unique employee/month | Persists calculated result; not payment status or bank-transfer record. |
| `notifications` | Serial PK, nullable recipient FK, title/message/category, read/created timestamps | Notification list/read/delete and SSE activity. Global rows have shared rather than per-user read state. |
| `password_reset_tokens` | Serial PK, user FK, unique SHA-256 token hash, expiry/used/created timestamps | Single-use reset transaction. Delivery of the raw token is absent. |
| `chat_conversations` | Text PK, channel/direct kind, title/description/avatar, unique direct key, creator | Predefined channels and direct-message pairs. |
| `chat_conversation_members` | Composite conversation/user PK, member role, join/read times | Direct-chat access and unread counting; active users auto-join channels. |
| `chat_messages` | Serial PK, conversation/sender/reply FKs, body, client-message ID, type, attachment JSON, pin/edit/delete metadata, timestamps | Persistent messaging/replies/deduplication; unused schema capabilities exceed current mutation routes. |
| `chat_reads` | Composite conversation/user PK, last-read message FK and timestamp | Per-conversation unread tracking. |
| `chat_message_reactions` | Serial PK, message/user FKs, reaction, unique message/user/reaction | Reaction toggle; handler removes other reactions by that user before inserting a new one. |
| `events` | Serial PK; title/type, start/end, project/sprint FKs, series UUID, occurrence/range dates, recurrence/day arrays, participant names, meeting/location metadata | Calendar CRUD and recurring occurrence expansion. Participant names in `TEXT[]` are not relational user references. |
| `audit_logs` | Serial PK, actor FK, action/entity type/entity ID, JSON metadata, timestamp | Selected governance, task, leave, attendance and profile actions. Admin audit output removes sensitive-key metadata. |
| `dms_users` | Serial PK, name, unique email, password hash, lowercase admin/staff enum, creation time | Independent DMS identities. No mapping to main `users`. |
| `dms_projects` | Serial PK, name/type/description, creator integer, timestamps | DMS categorization and project CRUD; creator is a logical reference without FK. |
| `dms_documents` | Serial PK, title, filename/path/type/size, project/uploader integers, timestamp | DMS search/list/upload/delete/download; project/uploader relationships are not FK-enforced. |
| `holidays` | Supplemental SQL: serial ID, date/name/category/description/creator/time | Calendar display and leave-duration calculation. Missing from runtime initializer; salary instead derives holidays from event labels. |
| `attendance_records` | Query-inferred date/status/times/hours/user/editor/notes | Attendance APIs; no supplied table definition. |
| `employee_leave_entitlements` | Query-inferred user and total entitlement | Leave balance; no supplied table definition. |

### Relationship diagram

Solid identifying/non-identifying distinctions below follow Mermaid notation; all relationships in the first diagram represent declared foreign keys. Some child FK columns are nullable, and an account can exist without an employee or intern profile. Secondary creator/updater links are omitted for readability.

```mermaid
erDiagram
  users ||--o| employees : profile
  users ||--o| trainees : profile
  departments o|--o{ employees : department
  departments o|--o{ trainees : department
  users ||--o{ project_members : joins
  projects ||--o{ project_members : includes
  projects o|--o{ sprints : groups
  projects o|--o{ tasks : contains
  sprints o|--o{ tasks : schedules
  users o|--o{ tasks : assigned
  projects ||--o{ project_comments : discussions
  tasks o|--o{ project_comments : context
  projects ||--o{ project_attachments : files
  tasks o|--o{ project_attachments : context
  users ||--o{ leave_requests : requests
  users o|--o{ notifications : receives
  users ||--o{ password_reset_tokens : resets
  users o|--o{ audit_logs : acts
  projects o|--o{ events : context
  sprints o|--o{ events : context
  chat_conversations ||--o{ chat_conversation_members : includes
  users ||--o{ chat_conversation_members : participates
  chat_conversations o|--o{ chat_messages : contains
  users o|--o{ chat_messages : sends
  chat_messages o|--o{ chat_messages : replies
  chat_messages ||--o{ chat_message_reactions : reactions
  users ||--o{ chat_message_reactions : reacts
  users ||--o{ chat_reads : reads
  chat_conversations ||--o{ chat_reads : tracks
  chat_messages o|--o{ chat_reads : cursor
```

These additional associations are logical only, not enforced foreign keys:

```mermaid
erDiagram
  dms_users ||..o{ dms_projects : creator_id
  dms_projects ||..o{ dms_documents : project_id
  dms_users ||..o{ dms_documents : uploader_id
  employees ||..o| employee_salary_profiles : employee_code
  employees ||..o{ salary_assignments : employee_code
```

`trainees` and optional legacy staff can also be sources for salary-profile codes. There is deliberately no relationship between main `projects` and `dms_projects` in the diagram.

### Constraints indexing and deletion

The schema uses primary keys, unique emails/codes, a case-insensitive unique index on `UPPER(users.user_id)`, membership uniqueness, task type/resource-ID checks, salary month uniqueness, message deduplication, and event-series occurrence uniqueness. Foreign-key indexes support assignee, department, recipient, membership, leave status and chat history access. The database reference lists exact indexes.

Deleting main users cascades their employee/intern profiles, memberships, leave rows and recipient notifications; assignee/sender/actor references generally become null. Project membership/comment/attachment references cascade on project deletion, while task project references become null; the current public main project API does not expose deletion. DMS deletion has no corresponding FK cleanup. There is no database row-level security policy in the supplied schema, so application scoping is the effective isolation boundary.

### Core TypeScript and service objects

Most business code is functional rather than class-based. Important types include `AuthUser`, `AuthSession`, `AuthJwtPayload`, `DmsJwtPayload`, frontend `Student`, `Staff`, `Task`, `Project`, `LeaveRequest`, `AppData`, sprint/ticket projection types, `WorkItemType`, `EventInput`, `SalaryEmployee`, `SalaryPolicy`, `LeaveCalculationResult`, and `EmployeeLeaveBalance`. Drizzle exports selected user/DMS row and insert types. `ApiError` and `ResponseParseError` represent fetch failures; `EventInputError` represents calendar validation errors. In the Windows host, `SmartCpWorker` owns the Node child process and `Dpapi` wraps native configuration encryption.

## 8 Integrations dependencies and external boundaries

### Actual service infrastructure and asset integrations

| Integration | Purpose, files and workflow | Data exchanged and current status | Dependencies and risks |
| --- | --- | --- | --- |
| PostgreSQL | `lib/db/src/index.ts`, connection builder, routes; pool connects and executes SQL/Drizzle | Identity and all persistent business metadata; implemented. Database name `smart_cp`. | Requires schema alignment, database reachability and suitable credentials. Local defaults do not establish cloud hosting or TLS. |
| Local filesystem | Auth, project and DMS upload routes | Avatar/document bytes plus file paths in PostgreSQL; implemented per file flow | Backup must include files and database; no object storage or shared filesystem orchestration. |
| Browser SSE/EventSource | `lib/realtime.ts`, chat event route, main App | Chat and business event JSON from API to connected browsers; implemented | In-process only, query token, no replay, role-scoping and stale-presence limitations. This is not MQTT or WebSocket. |
| Windows services and DPAPI | `scripts/windows/ServiceHost`, configuration and service scripts | Encrypted configuration is decrypted into child-process environment; service supervises Node | Machine-scope DPAPI depends on filesystem ACLs. LocalService/service SID configuration exists. No installer execution was performed for this review. |
| PostgreSQL distribution | `Install-PostgreSQL.ps1` uses an EnterpriseDB download URL for a pinned installer | Downloads PostgreSQL installer when needed; code performs installation/readiness checks | Network and vendor installer availability; pin is repository configuration, not a claim about latest PostgreSQL. |
| Node.js distribution | `Build-Installer.ps1` downloads Node 22.17.0 and SHA-256 listing from nodejs.org | Bundles verified Node executable and license | Build-time internet requirement and pinned runtime maintenance. |
| Google Fonts | Both app HTML files and CSS; mockup sandbox also loads fonts | Browser requests Inter/Poppins or DMS font CSS/font files; implemented asset dependency | External network/privacy/offline rendering dependency; no business-record API exchange. |
| Email client and clipboard sharing | `Reports.tsx` opens a `mailto:` link or copies the current URL through the browser Clipboard API | User-triggered subject/page-link handoff; implemented browser features | Does not send email from the server or attach the generated report. Requires a configured mail client or available clipboard permission. |
| WhatsApp share URL | `Reports.tsx` opens `wa.me` with encoded report label/current page URL | User-triggered link/text sharing; implemented browser link | Not WhatsApp Business API, not background messaging, no report file transfer. Localhost URL may be unusable by recipients. |
| Microsoft Teams share URL | `Reports.tsx` opens the Teams share URL | Current page URL; implemented browser link | No Graph API, OAuth, meeting provisioning or Teams message delivery integration. |
| YouTube thumbnail host | `HelpCenter.tsx` contains repeated sample image URLs | External thumbnail images; demonstration content | Does not establish a real training-video API or distinct tutorial videos. |
| Replit development tooling | Root `.replit`, Nix config and Vite Replit plugins | Development preview, overlay/banner/cartography behavior | Config remains, but the root workflow starts only frontend and uses the API's default port; it is not proof of an operational deployment. |

### Application libraries and internal packages

These are code dependencies, not independent external service connections:

| Group | Libraries or packages and usage |
| --- | --- |
| UI/routing | React/ReactDOM, Wouter; Radix primitives and local UI wrappers; Tailwind, clsx, tailwind-merge and class-variance-authority; Lucide icons; Framer Motion animations |
| Data/rendering | TanStack Query actively used by DMS; Recharts for browser charts; date-fns and native Date/Intl utilities; browser Blob/print APIs for exports |
| Forms | Controlled input validation in business pages; React Hook Form, resolvers and Zod are also present in reusable form infrastructure |
| Backend | Express, cors, bcryptjs, jsonwebtoken, multer, pino and pino-http; `cookie-parser` is declared but not mounted in the inspected app |
| Database | pg, Drizzle ORM, Drizzle-Zod/Drizzle Kit; most main tables are raw SQL rather than Drizzle models |
| Code generation | Orval reads `openapi.yaml` and generates React Query and Zod packages with `customFetch` |
| Build | TypeScript, Vite, esbuild and Pino build plugin; pnpm workspace/catalog; Inno Setup; .NET Windows service hosting |
| Internal helpers | Main `apiJson`, `mockData` store, role helpers, identifier/recurrence/leave helpers, audit helper and SSE registry |

See the source inventory for every direct manifest dependency and declared version. Large esbuild `external` lists contain prospective names such as AWS, Azure, Google, email and AI-related packages; those strings explicitly do not prove installed or used integrations. Likewise sample project “technology stack” labels such as Firebase, TensorFlow, Docker or Kubernetes are display fallbacks, not application architecture evidence. The workspace's package-age exclusion for a Stripe-related name is not a payment integration.

No application implementation was found for a cloud identity provider, payment gateway, email transport, SMS gateway, AI model API, maps, webhooks, MQTT, external analytics collection, cloud object storage, or remote licensing service. This conclusion concerns the inspected repository, not services configured outside it.

## 9 Security access control and verified risks

### Verified mechanisms

- Main passwords are bcrypt-hashed; main password change/reset and SA provisioning use cost 12. DMS account creation uses cost 10. Hashes are excluded from ordinary user responses.
- Main login verifies the password and active account status. `requireAuth` verifies JWT signature/expiry. `requireRole` additionally reloads live role/status and supports SA inheritance where A is allowed.
- Project and direct-chat operations contain membership checks; task changes enforce assignee/creator rules and optimistic concurrency. These are route-specific, not universal controls.
- Most variable SQL data is passed through query parameters; selected dynamic SQL fragments come from application logic. Schema statements use fixed raw SQL.
- Password reset hashes random tokens, checks expiry and use under a row lock, and marks tokens consumed transactionally. Delivery is missing.
- Avatar validation includes size/MIME/extension/signature checks. Other uploads have size limits; project attachments also have a type allowlist.
- Production rejects missing JWT secrets; installed service config uses DPAPI and ACLs, and service logs redact configured password/secret values.
- The installer uses a non-superuser application role and a LocalService-based host, with schema initialization performed separately under administrator credentials. Its table grants still include broad privileges such as TRUNCATE/TRIGGER.

### Findings requiring correction

Priorities here describe remediation order for this codebase, not a formal penetration-test score. Findings are source-verified; runtime consequences are stated conditionally when not reproduced against a live database.

| Priority | Finding and evidence | Practical consequence and correction |
| --- | --- | --- |
| P0 | `appData.ts` queries and returns all personnel, tasks and leave requests to any authenticated main token; `/employees` and `/interns` list APIs also lack role/ownership filters and include salaries when queries succeed | Screen filtering does not protect personnel PII, leave reasons, salary or project work. Apply authorization and row/field scoping in each server query. |
| P0 | `events.ts` delete checks only token and ID/series; reads are global, and update lacks owner checks | Any valid main token can delete another user's event/series. Define event ownership/manager policy and enforce it for read/update/delete. |
| P0 | `tasks.ts` sends task payloads through `emitToAll`; `events.ts` broadcasts complete event objects | SSE can disclose private project work and meeting details independently of REST membership checks. Send only to authorized users or emit a minimal refresh signal. |
| P0 | `init.ts` creates `project_comments` and `project_attachments`, which reference `tasks`, before creating `tasks` | An empty database initialization can fail before later tables are created. Reorder DDL or add dependent FKs after all tables exist; verify from an empty isolated database. |
| P0 | Initializer lacks `attendance_records`, `employee_leave_entitlements`, `holidays`, and employee `department_name`, `is_resigned`, `resigned_date` expected by routes | People/profile/attendance/leave features can fail even after other schema is established. Reconcile the authoritative migration with every route dependency. `holidays` appears only in the standalone SQL reference. |
| P0 | Super Admin account creation inserts an employee without `resource_id`, but initializer marks it NOT NULL with no default | Administrator creation can roll back against the current schema. Reuse the resource-ID allocator within that transaction. |
| P1 | Most endpoints use `requireAuth` alone and trust the token role; logout/password change do not revoke it; DMS admin guard trusts token role | Disabled, deleted, demoted or reset accounts may retain abilities on some routes until expiry. Centralize live account checks or token-version/revocation handling. |
| P1 | Main auth may fall back to `SESSION_SECRET`, also used by DMS, without audience/issuer or payload-shape validation | If configured with the same key, tokens are cryptographically interchangeable at middleware level despite different identity types. Some main endpoints do not need a valid user lookup to mutate records. Separate keys and validate audience/issuer/claims. |
| P1 | Literal ADMIN comparisons differ from role helper, including main project list and task PATCH | SA can be filtered out or denied operations allowed by navigation/middleware; H/M creation and edit rights differ. Use shared capability checks and route integration tests. |
| P1 | `must_change_password` is stored and returned but never enforced by frontend routing or general auth middleware | Temporary-password replacement is not mandatory despite API text. Implement a restricted password-change session/flow. |
| P1 | People provisioning checks temporary password length, whereas reset/SA paths require character classes; DMS generated creation schema accepts plain strings | Password policy is inconsistent, and DMS creation does not enforce a minimum/strong password. Centralize policy and validation. |
| P1 | No rate limiting/account lockout mechanism is installed on login or password-reset requests | Automated guessing and reset-request abuse are not controlled in this source. Add bounded throttling and observable rejection behavior. |
| P1 | DMS browser file anchors cannot set Authorization; backend requires Bearer | Document downloads fail from the current UI. Use authenticated fetch-to-Blob or a deliberately designed secure download mechanism. |
| P1 | DMS references lack FKs; deleting a DMS project leaves document metadata/files; disk writes occur before final upload validation | Orphans and inconsistent storage are possible. Add relational integrity and compensating file cleanup. |
| P1 | Main ProjectDetail joins DMS metadata to main projects by independent IDs and fabricates download contents | Users can see misleading document associations and believe unsaved files are stored. Integrate one real file model and remove dummy behavior. |
| P1 | Leave availability ignores pending reservations/year boundaries; approvals lack Pending-only condition; check/insert has no serialization | Overcommitment, stale decisions and inconsistent payroll inputs are possible. Specify policy, enforce transitions atomically and test boundary cases. |
| P2 | JWTs are kept in local storage; SSE token is in URL; CORS accepts arbitrary origins | Script compromise can expose tokens; URL tokens can reach upstream access logs even though Pino strips them. Consider deployment-specific token storage, origin controls and short-lived event credentials. |
| P2 | Global notifications have one `read_at`, and any recipient can delete the shared row | One user can mark/read/delete the message for everyone. Separate notification content from recipient state. |
| P2 | Browser board audits use common keys with no user scope; local storage persists across logout | Another account on that browser may see prior local movement history. Namespace/clear account-specific state or persist authorized history server-side. |
| P2 | `authenticatedOnlineUserIds` is not cleared on ordinary SSE disconnect | Users may remain online after closing a tab or losing connectivity. Base presence on active connections/expiry and test reconnect/logout cases. |
| P2 | Non-unique sprint slot index plus count-before-insert; several textual states lack DB constraints | Duplicate slots and invalid states can appear through races or alternate callers. Add uniqueness and centralized validation. |
| P2 | DMS accepts arbitrary file types; upload metadata and paths lack a complete storage-boundary/cleanup policy | Untrusted files, disk exhaustion and orphan paths need controls; size limits alone are insufficient. Validate allowed content, normalize containment and design quotas/cleanup. |
| P2 | Health endpoint exposes database target host/port/name/user without auth | Operational metadata is publicly readable wherever the API is reachable. Return minimal public health and protect diagnostics. |
| P2 | Dashboard/profile/report/sprint charts mix fixed data, zero metrics and differing completion definitions | Reports can misrepresent performance. Remove synthetic production data and centralize status/metric definitions. |

Other practical limitations: unrestricted list sizes, N+1 project/member and salary calculations, no durable event queue, no frontend E2E tests found, and no comprehensive integration tests for SQL/schema behavior. These make deployment verification especially important even when TypeScript and unit tests pass.

## 10 Automation and advanced functionality

| Trigger | Processing | Outcome and limitation |
| --- | --- | --- |
| Application start | Sequential enum/table upgrades, backfill of resource IDs, salary policy/channel seeds, active channel membership insertion | Reduces manual setup but mutates schema/data on startup unless disabled; fresh-schema order is currently broken. |
| Initial SA environment configured | Locked transaction checks existing SA, hashes password, inserts account/audit | First account provisioning; existing SA is preserved. No unattended known password is documented here. |
| Employee creation | Advisory lock, normalized-name user-ID allocation and resource counter | Consistent identifiers and linked records. |
| Task/ticket creation | Month-scoped advisory lock and sequence allocation | Human-readable work IDs; 999-per-month branch limit, gap reuse and different BUG/REQUEST handling. |
| Task status change | Validate status/reason and row version; transactional update/audit | Persisted history and conflict detection; emits broad SSE payload. |
| Project/assignment change | Insert memberships/notifications and emit recipient events | Assigned people see project/work updates without manual reload. |
| Leave submission/decision | Persist request/decision, notification and leave-channel activity | Reviewers/applicant receive updates; some audit writes are best-effort. |
| Calendar recurrence submission | Expand weekday/custom dates, lock/check duplicates, upsert series occurrences | Many meetings created in one request; no external calendar synchronization. |
| Salary assignment | Save monthly calculation, create/update chat activity and notify | Internal recorded salary statement; no payment execution. |
| Chat message/reaction/read | Persist rows and publish to conversation participants/channels | Live collaboration and unread indicators; no durable replay or multi-node bus. |
| Protected page is open | `/auth/me` every 30 seconds | Refresh browser user state or redirect invalid session; does not replace server endpoint authorization. |
| SSE connection | Heartbeat every 25 seconds, local reconnect/presence handling | Connection liveness signals; stale-online limitation remains. |
| Notification delete action | Six-second browser timer before persistence | Undo opportunity; lost tab/timer is not a durable deletion job. |
| Windows installation/start | Back up existing DB, initialize, protect config, start service and check health | Local packaged operation; build/install requires its dependencies and corrected schema. |

There is no scheduled payroll runner, periodic report generation, email reminder worker, AI processing, durable background queue, or external synchronization engine in the inspected application.

## 11 Configuration build and deployment

### Environment variable map

Values below are source defaults or descriptions only; they are not extracted credentials.

| Variable | Consumer and purpose |
| --- | --- |
| `DATABASE_URL` | Database connection fallback when `DB_PASSWORD` is absent; database path must target `smart_cp`. |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Separate PostgreSQL connection configuration. Source defaults: localhost, 5432, smart_cp, postgres; password required if this path is used. |
| `PORT`, `HOST` | API port required; API host defaults to `0.0.0.0`. Installed service overrides to loopback port 5000. Frontend Vite also uses PORT, so separate processes need separate values. |
| `JWT_SECRET` | Main signing key; falls back to `SESSION_SECRET`. Actual key values are omitted. |
| `SESSION_SECRET` | DMS signing key; required in production even when a separate main JWT key is supplied. |
| `JWT_EXPIRES_IN` | Main JWT lifetime, default 8h. DMS lifetime is fixed in code at 7d. |
| `PASSWORD_RESET_TTL_MINUTES` | Reset-token lifetime, default 30. Does not configure email delivery. |
| `RUN_DATABASE_INIT` | Exact value `false` skips runtime schema initialization. |
| `SUPER_ADMIN_USERNAME`, `SUPER_ADMIN_PASSWORD`, `SUPER_ADMIN_FULL_NAME`, `SUPER_ADMIN_EMAIL` | Initial SA bootstrap; not ongoing login-provider configuration. |
| `SMART_CP_WEB_ROOT` | Required production static frontend directory. |
| `SMART_CP_DATA_DIR` | Base directory for avatar/project/document uploads. |
| `SMART_CP_PROTECTED_CONFIG` | `true` skips plain env-file loading; service supplies decrypted config. |
| `NODE_ENV`, `LOG_LEVEL` | Production serving/logging behavior; log level defaults to info. |
| `BASE_PATH`, `VITE_API_TARGET` | Main Vite base defaults `/`; dev API proxy defaults `http://localhost:5000`. DMS requires BASE_PATH and has no API proxy in its Vite config. |
| `REPL_ID` | Enables optional Replit dev plugins in nonproduction builds. |
| `PSQL_PATH`, `AUTH_TEST_USER_ID`, `AUTH_TEST_PASSWORD`, `DMS_TEST_EMAIL`, `DMS_TEST_PASSWORD` | Legacy migration executable override and optional migration verification credentials. |
| `PGPASSWORD`, `SMART_CP_DB_PASSWORD` | Temporary PostgreSQL tooling/configuration process inputs in migration/Windows setup. |

The Credential Management screen mentions `ADMIN_USERNAME`/`ADMIN_PASSWORD`, but the actual current bootstrap uses `SUPER_ADMIN_*`. Do not use the static screen text as the setup contract.

### Development and build paths

The root workspace commands include `dev:backend`, `dev:frontend`, `db:init`, `db:setup`, `typecheck` and `build`. `db:setup` reaches schema initialization and first-SA bootstrap. The root build performs typechecks and recursive package builds; Vite packages requiring PORT/BASE_PATH need those inputs. Main development defaults to frontend port 19315 and API proxy port 5000.

The API build emits bundled ESM entrypoints for the server, database initialization, and SA bootstrap. Vite builds to `dist/public`. DMS uses same-origin `/api` paths, but its standalone dev config does not proxy them; deployment must provide an API mapping. The production server serves one frontend root, and the Windows installer includes only Smart CP frontend assets. DMS backend routes being mounted does not mean its frontend is included in the installed application.

The workspace catalog pins React and defines package versions. It declares a package minimum-release-age policy and a long set of platform overrides, including excluding the Windows esbuild package; those exclusions can make a clean Windows dependency installation inconsistent with the Windows installer build. Existing installed dependencies and passing typechecks do not validate a clean install. `scripts/post-merge.sh` installs dependencies and runs the database package’s Drizzle push command. That command covers only the declared Drizzle models, so it is not a replacement for the raw SQL initializer and should not be treated as a complete migration.

Root Replit configuration uses `socket-pnpm`, starts only Smart CP Vite, and assigns port 5000, which is also the default proxy target. The shown workflow is insufficient to start the full stack and can create a self-proxy conflict. No Docker/Kubernetes deployment or CI pipeline was found in the inspected project configuration.

### Windows deployment workflow

```mermaid
flowchart TD
  Build[Build Smart CP frontend and API] --> Host[Publish self-contained .NET Windows host]
  Host --> Node[Download Node runtime and verify SHA-256]
  Node --> Pack[Compile Inno Setup installer]
  Pack --> Install[Install app files and prepare service]
  Install --> PG[Detect or install PostgreSQL 17 series]
  PG --> Backup[Back up existing database or optionally restore new empty DB]
  Backup --> Schema[Initialize schema and bootstrap first SA]
  Schema --> Config[Save DPAPI-protected config and ACLs]
  Config --> Service[Start SmartCP service under LocalService]
  Service --> API[Node serves loopback API and Smart CP assets]
  API --> Health[Launcher checks health and opens browser]
```

The build script pins Node 22.17.0; PostgreSQL installer script pins 17.10, and configuration accepts 17.10 or later within major 17. The .NET service host targets `net10.0-windows` and publishes self-contained. Application data, logs, config and backups live under the common application-data Smart CP directory. The service sets production mode, skips runtime initialization, binds `127.0.0.1:5000`, and launches the bundled Node process with environment values from protected configuration. It is a browser-based local application packaged with a service, not an Electron client.

Before schema work on an existing database, setup creates a custom-format backup and verifies that `pg_restore --list` can read it. That checks archive structure, not a successful full restore. Backup retention, scheduled backups, log rotation and a tested disaster-recovery process are not implemented by this workflow. Uploaded files require their own backup alongside the database.

Product-key entry is explicitly unvalidated and unused: no validation, activation, transmission or persistence occurs. Existing binaries and installer outputs are not evidence that the current source successfully installs.

## 12 Validation and completion criteria

The analysis was performed without changing application behavior or running schema initialization against an existing database. Existing source modifications were preserved. Static verification covered mounted API modules, business helpers, both app routers and business-page handlers, aggregate mappings, database definitions, package/configuration files, and deployment scripts. Generic UI primitives/generated outputs are indexed and inspected as infrastructure rather than independently treated as business features. Binary archives, generated .NET runtime files and historical prompts are outside active-code conclusions.

Checks run against the working tree:

- `corepack pnpm --filter @workspace/api-server test`: **20 tests passed, zero failed**, including the requested repeat. The suite covers calendar date/recurrence helpers, resource/user/work-item IDs, role inheritance and middleware authorization using a mocked database query.
- `corepack pnpm --filter @workspace/api-server --filter @workspace/smart-cp --filter @workspace/dms typecheck`: **all three passed** on the requested repeat.
- Source inventories identify **109 explicit API method/path registrations**, **29 runtime-initializer table definitions**, and **10 workspace package manifests**.
- Documentation checks verify relative source links, route inventory completeness and balanced code fences. Mermaid diagrams are provided as source for a Mermaid-capable viewer; visual rendering was not exercised.

These checks do not execute schema initialization, validate SQL against PostgreSQL, exercise uploads through a browser, verify an installer, or prove production access isolation. The schema failures above are derived from the current DDL and query definitions, not claimed live reproduction.

The next useful acceptance checks are: initialize an empty disposable `smart_cp` database; create SA → A → employee → intern; verify role/row/field isolation for REST and SSE; complete task/sprint and leave/salary flows; exercise real file upload/download/delete; verify recurring-event permissions and timezone expectations; and install on a clean Windows machine. Those checks should follow correction of the identified schema and access-control defects. Application behavior was not changed as part of this analysis.
