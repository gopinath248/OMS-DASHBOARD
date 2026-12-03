# Smart CP API reference

Snapshot: 27 November 2026. All paths include the `/api` mount from `src/app.ts`. This is a source-derived route inventory, not a live API probe. Handler-level ownership and role rules are explained in [the project analysis](PROJECT_ANALYSIS.md). Middleware alone does not describe effective authorization.

109 explicit HTTP method and path registrations were found across the mounted route files. Static avatar serving additionally uses `/api/uploads/avatars`.

| Method | Path | Declared guard | Implementation |
| --- | --- | --- | --- |
| GET | `/api/app-data` | `requireAuth` | [artifacts/api-server/src/routes/appData.ts](../artifacts/api-server/src/routes/appData.ts#L59) |
| GET | `/api/attendance` | `requireAuth` | [artifacts/api-server/src/routes/attendance.ts](../artifacts/api-server/src/routes/attendance.ts#L55) |
| GET | `/api/attendance/summary` | `requireAuth` | [artifacts/api-server/src/routes/attendance.ts](../artifacts/api-server/src/routes/attendance.ts#L109) |
| POST | `/api/attendance/check-in` | `requireAuth` | [artifacts/api-server/src/routes/attendance.ts](../artifacts/api-server/src/routes/attendance.ts#L149) |
| POST | `/api/attendance/on-duty` | `requireAuth` | [artifacts/api-server/src/routes/attendance.ts](../artifacts/api-server/src/routes/attendance.ts#L172) |
| PATCH | `/api/attendance/:id` | `requireAuth, requireRole(["ADMIN", "HR"])` | [artifacts/api-server/src/routes/attendance.ts](../artifacts/api-server/src/routes/attendance.ts#L228) |
| POST | `/api/auth/login` | `No route middleware; see handler` | [artifacts/api-server/src/routes/auth.ts](../artifacts/api-server/src/routes/auth.ts#L208) |
| POST | `/api/auth/logout` | `requireAuth` | [artifacts/api-server/src/routes/auth.ts](../artifacts/api-server/src/routes/auth.ts#L263) |
| GET | `/api/auth/me` | `requireAuth` | [artifacts/api-server/src/routes/auth.ts](../artifacts/api-server/src/routes/auth.ts#L268) |
| PATCH | `/api/auth/profile` | `requireAuth` | [artifacts/api-server/src/routes/auth.ts](../artifacts/api-server/src/routes/auth.ts#L301) |
| POST | `/api/auth/password` | `requireAuth` | [artifacts/api-server/src/routes/auth.ts](../artifacts/api-server/src/routes/auth.ts#L398) |
| POST | `/api/auth/password/forgot` | `No route middleware; see handler` | [artifacts/api-server/src/routes/auth.ts](../artifacts/api-server/src/routes/auth.ts#L445) |
| POST | `/api/auth/password/reset` | `No route middleware; see handler` | [artifacts/api-server/src/routes/auth.ts](../artifacts/api-server/src/routes/auth.ts#L493) |
| POST | `/api/auth/avatar` | `requireAuth, handleAvatarUpload` | [artifacts/api-server/src/routes/auth.ts](../artifacts/api-server/src/routes/auth.ts#L540) |
| DELETE | `/api/auth/avatar` | `requireAuth` | [artifacts/api-server/src/routes/auth.ts](../artifacts/api-server/src/routes/auth.ts#L610) |
| GET | `/api/chat/bootstrap` | `requireAuth` | [artifacts/api-server/src/routes/chat.ts](../artifacts/api-server/src/routes/chat.ts#L188) |
| GET | `/api/chat/unread-summary` | `requireAuth` | [artifacts/api-server/src/routes/chat.ts](../artifacts/api-server/src/routes/chat.ts#L309) |
| GET | `/api/chat/conversations/:conversationId/members` | `requireAuth` | [artifacts/api-server/src/routes/chat.ts](../artifacts/api-server/src/routes/chat.ts#L313) |
| GET | `/api/chat/conversations/:conversationId/messages` | `requireAuth` | [artifacts/api-server/src/routes/chat.ts](../artifacts/api-server/src/routes/chat.ts#L349) |
| POST | `/api/chat/conversations/:conversationId/read` | `requireAuth` | [artifacts/api-server/src/routes/chat.ts](../artifacts/api-server/src/routes/chat.ts#L382) |
| POST | `/api/chat/conversations/direct` | `requireAuth` | [artifacts/api-server/src/routes/chat.ts](../artifacts/api-server/src/routes/chat.ts#L411) |
| POST | `/api/chat/conversations/:conversationId/messages` | `requireAuth` | [artifacts/api-server/src/routes/chat.ts](../artifacts/api-server/src/routes/chat.ts#L453) |
| POST | `/api/chat/messages/:messageId/reactions` | `requireAuth` | [artifacts/api-server/src/routes/chat.ts](../artifacts/api-server/src/routes/chat.ts#L494) |
| POST | `/api/chat/typing` | `requireAuth` | [artifacts/api-server/src/routes/chat.ts](../artifacts/api-server/src/routes/chat.ts#L532) |
| GET | `/api/chat/events` | `JWT query token checked inside handler` | [artifacts/api-server/src/routes/chat.ts](../artifacts/api-server/src/routes/chat.ts#L549) |
| POST | `/api/dms/auth/login` | `No route middleware; see handler` | [artifacts/api-server/src/routes/dms/auth.ts](../artifacts/api-server/src/routes/dms/auth.ts#L10) |
| GET | `/api/dms/auth/me` | `requireDmsAuth` | [artifacts/api-server/src/routes/dms/auth.ts](../artifacts/api-server/src/routes/dms/auth.ts#L44) |
| GET | `/api/dms/dashboard` | `requireDmsAuth` | [artifacts/api-server/src/routes/dms/dashboard.ts](../artifacts/api-server/src/routes/dms/dashboard.ts#L34) |
| GET | `/api/dms/search` | `requireDmsAuth` | [artifacts/api-server/src/routes/dms/dashboard.ts](../artifacts/api-server/src/routes/dms/dashboard.ts#L78) |
| GET | `/api/dms/documents` | `requireDmsAuth` | [artifacts/api-server/src/routes/dms/documents.ts](../artifacts/api-server/src/routes/dms/documents.ts#L63) |
| POST | `/api/dms/documents` | `requireDmsAuth, requireDmsAdmin, upload.single("file")` | [artifacts/api-server/src/routes/dms/documents.ts](../artifacts/api-server/src/routes/dms/documents.ts#L94) |
| GET | `/api/dms/documents/:id` | `requireDmsAuth` | [artifacts/api-server/src/routes/dms/documents.ts](../artifacts/api-server/src/routes/dms/documents.ts#L132) |
| GET | `/api/dms/documents/:id/file` | `requireDmsAuth` | [artifacts/api-server/src/routes/dms/documents.ts](../artifacts/api-server/src/routes/dms/documents.ts#L165) |
| GET | `/api/dms/documents/:id/download` | `requireDmsAuth` | [artifacts/api-server/src/routes/dms/documents.ts](../artifacts/api-server/src/routes/dms/documents.ts#L193) |
| DELETE | `/api/dms/documents/:id` | `requireDmsAuth, requireDmsAdmin` | [artifacts/api-server/src/routes/dms/documents.ts](../artifacts/api-server/src/routes/dms/documents.ts#L212) |
| GET | `/api/dms/projects` | `requireDmsAuth` | [artifacts/api-server/src/routes/dms/projects.ts](../artifacts/api-server/src/routes/dms/projects.ts#L44) |
| POST | `/api/dms/projects` | `requireDmsAuth, requireDmsAdmin` | [artifacts/api-server/src/routes/dms/projects.ts](../artifacts/api-server/src/routes/dms/projects.ts#L51) |
| GET | `/api/dms/projects/:id` | `requireDmsAuth` | [artifacts/api-server/src/routes/dms/projects.ts](../artifacts/api-server/src/routes/dms/projects.ts#L73) |
| PATCH | `/api/dms/projects/:id` | `requireDmsAuth, requireDmsAdmin` | [artifacts/api-server/src/routes/dms/projects.ts](../artifacts/api-server/src/routes/dms/projects.ts#L125) |
| DELETE | `/api/dms/projects/:id` | `requireDmsAuth, requireDmsAdmin` | [artifacts/api-server/src/routes/dms/projects.ts](../artifacts/api-server/src/routes/dms/projects.ts#L157) |
| GET | `/api/dms/users` | `requireDmsAuth, requireDmsAdmin` | [artifacts/api-server/src/routes/dms/users.ts](../artifacts/api-server/src/routes/dms/users.ts#L25) |
| POST | `/api/dms/users` | `requireDmsAuth, requireDmsAdmin` | [artifacts/api-server/src/routes/dms/users.ts](../artifacts/api-server/src/routes/dms/users.ts#L30) |
| PATCH | `/api/dms/users/:id` | `requireDmsAuth, requireDmsAdmin` | [artifacts/api-server/src/routes/dms/users.ts](../artifacts/api-server/src/routes/dms/users.ts#L43) |
| DELETE | `/api/dms/users/:id` | `requireDmsAuth, requireDmsAdmin` | [artifacts/api-server/src/routes/dms/users.ts](../artifacts/api-server/src/routes/dms/users.ts#L63) |
| GET | `/api/events` | `requireAuth` | [artifacts/api-server/src/routes/events.ts](../artifacts/api-server/src/routes/events.ts#L353) |
| POST | `/api/events` | `requireAuth` | [artifacts/api-server/src/routes/events.ts](../artifacts/api-server/src/routes/events.ts#L363) |
| PATCH | `/api/events/:id` | `requireAuth` | [artifacts/api-server/src/routes/events.ts](../artifacts/api-server/src/routes/events.ts#L486) |
| PUT | `/api/events/:id` | `requireAuth` | [artifacts/api-server/src/routes/events.ts](../artifacts/api-server/src/routes/events.ts#L487) |
| DELETE | `/api/events/:id` | `requireAuth` | [artifacts/api-server/src/routes/events.ts](../artifacts/api-server/src/routes/events.ts#L489) |
| GET | `/api/healthz` | `No route middleware; see handler` | [artifacts/api-server/src/routes/health.ts](../artifacts/api-server/src/routes/health.ts#L7) |
| GET | `/api/health` | `No route middleware; see handler` | [artifacts/api-server/src/routes/health.ts](../artifacts/api-server/src/routes/health.ts#L12) |
| GET | `/api/holidays` | `requireAuth` | [artifacts/api-server/src/routes/holidays.ts](../artifacts/api-server/src/routes/holidays.ts#L95) |
| POST | `/api/holidays` | `requireAuth, requireRole(["ADMIN"])` | [artifacts/api-server/src/routes/holidays.ts](../artifacts/api-server/src/routes/holidays.ts#L125) |
| PATCH | `/api/holidays/:id` | `requireAuth, requireRole(["ADMIN"])` | [artifacts/api-server/src/routes/holidays.ts](../artifacts/api-server/src/routes/holidays.ts#L160) |
| DELETE | `/api/holidays/:id` | `requireAuth, requireRole(["ADMIN"])` | [artifacts/api-server/src/routes/holidays.ts](../artifacts/api-server/src/routes/holidays.ts#L201) |
| GET | `/api/leave-requests` | `requireAuth` | [artifacts/api-server/src/routes/leave.ts](../artifacts/api-server/src/routes/leave.ts#L236) |
| GET | `/api/leave-requests/balance` | `requireAuth` | [artifacts/api-server/src/routes/leave.ts](../artifacts/api-server/src/routes/leave.ts#L248) |
| POST | `/api/leave-requests/calculate` | `requireAuth` | [artifacts/api-server/src/routes/leave.ts](../artifacts/api-server/src/routes/leave.ts#L265) |
| POST | `/api/leave-requests` | `requireAuth` | [artifacts/api-server/src/routes/leave.ts](../artifacts/api-server/src/routes/leave.ts#L284) |
| PATCH | `/api/leave-requests/:id` | `requireAuth` | [artifacts/api-server/src/routes/leave.ts](../artifacts/api-server/src/routes/leave.ts#L410) |
| POST | `/api/leave-requests/:id/cancel` | `requireAuth` | [artifacts/api-server/src/routes/leave.ts](../artifacts/api-server/src/routes/leave.ts#L486) |
| PATCH | `/api/leave-requests/:id/status` | `requireAuth` | [artifacts/api-server/src/routes/leave.ts](../artifacts/api-server/src/routes/leave.ts#L534) |
| PATCH | `/api/notifications/:id/read` | `requireAuth` | [artifacts/api-server/src/routes/notifications.ts](../artifacts/api-server/src/routes/notifications.ts#L10) |
| PATCH | `/api/notifications/read-all` | `requireAuth` | [artifacts/api-server/src/routes/notifications.ts](../artifacts/api-server/src/routes/notifications.ts#L39) |
| DELETE | `/api/notifications/:id` | `requireAuth` | [artifacts/api-server/src/routes/notifications.ts](../artifacts/api-server/src/routes/notifications.ts#L55) |
| GET | `/api/employees` | `requireAuth` | [artifacts/api-server/src/routes/people.ts](../artifacts/api-server/src/routes/people.ts#L350) |
| POST | `/api/employees` | `requireAuth, requireRole(ADMIN_ONLY)` | [artifacts/api-server/src/routes/people.ts](../artifacts/api-server/src/routes/people.ts#L359) |
| DELETE | `/api/employees/:id` | `requireAuth, requireRole(ADMIN_ONLY)` | [artifacts/api-server/src/routes/people.ts](../artifacts/api-server/src/routes/people.ts#L507) |
| POST | `/api/employees/:id/assign-intern` | `requireAuth, requireRole(ADMIN_ONLY)` | [artifacts/api-server/src/routes/people.ts](../artifacts/api-server/src/routes/people.ts#L553) |
| POST | `/api/employees/:id/project` | `requireAuth, requireRole(PROJECT_MANAGERS)` | [artifacts/api-server/src/routes/people.ts](../artifacts/api-server/src/routes/people.ts#L644) |
| GET | `/api/interns` | `requireAuth` | [artifacts/api-server/src/routes/people.ts](../artifacts/api-server/src/routes/people.ts#L695) |
| POST | `/api/interns` | `requireAuth, requireRole(INTERN_CREATORS)` | [artifacts/api-server/src/routes/people.ts](../artifacts/api-server/src/routes/people.ts#L704) |
| DELETE | `/api/interns/:id` | `requireAuth, requireRole(ADMIN_ONLY)` | [artifacts/api-server/src/routes/people.ts](../artifacts/api-server/src/routes/people.ts#L835) |
| PUT | `/api/employees/:id` | `requireAuth, requireRole(ADMIN_ONLY)` | [artifacts/api-server/src/routes/people.ts](../artifacts/api-server/src/routes/people.ts#L875) |
| PATCH | `/api/employees/:id/status` | `requireAuth, requireRole(ADMIN_ONLY)` | [artifacts/api-server/src/routes/people.ts](../artifacts/api-server/src/routes/people.ts#L966) |
| PATCH | `/api/employees/:id/resignation` | `requireAuth, requireRole(ADMIN_ONLY)` | [artifacts/api-server/src/routes/people.ts](../artifacts/api-server/src/routes/people.ts#L1034) |
| PUT | `/api/interns/:id` | `requireAuth, requireRole(INTERN_CREATORS)` | [artifacts/api-server/src/routes/people.ts](../artifacts/api-server/src/routes/people.ts#L1107) |
| GET | `/api/profile` | `requireAuth` | [artifacts/api-server/src/routes/profile.ts](../artifacts/api-server/src/routes/profile.ts#L17) |
| PATCH | `/api/profile` | `requireAuth` | [artifacts/api-server/src/routes/profile.ts](../artifacts/api-server/src/routes/profile.ts#L66) |
| GET | `/api/projects` | `requireAuth` | [artifacts/api-server/src/routes/projects.ts](../artifacts/api-server/src/routes/projects.ts#L164) |
| GET | `/api/projects/:id/sprints` | `requireAuth` | [artifacts/api-server/src/routes/projects.ts](../artifacts/api-server/src/routes/projects.ts#L196) |
| POST | `/api/projects/:id/sprints` | `requireAuth` | [artifacts/api-server/src/routes/projects.ts](../artifacts/api-server/src/routes/projects.ts#L235) |
| POST | `/api/projects/:id/members` | `requireAuth` | [artifacts/api-server/src/routes/projects.ts](../artifacts/api-server/src/routes/projects.ts#L295) |
| GET | `/api/projects/:id/comments` | `requireAuth` | [artifacts/api-server/src/routes/projects.ts](../artifacts/api-server/src/routes/projects.ts#L324) |
| POST | `/api/projects/:id/comments` | `requireAuth` | [artifacts/api-server/src/routes/projects.ts](../artifacts/api-server/src/routes/projects.ts#L346) |
| DELETE | `/api/projects/:projectId/comments/:commentId` | `requireAuth` | [artifacts/api-server/src/routes/projects.ts](../artifacts/api-server/src/routes/projects.ts#L372) |
| GET | `/api/projects/:id/attachments` | `requireAuth` | [artifacts/api-server/src/routes/projects.ts](../artifacts/api-server/src/routes/projects.ts#L392) |
| POST | `/api/projects/:id/attachments` | `requireAuth, attachmentUpload.single("file")` | [artifacts/api-server/src/routes/projects.ts](../artifacts/api-server/src/routes/projects.ts#L415) |
| GET | `/api/projects/:projectId/attachments/:attachmentId/download` | `requireAuth` | [artifacts/api-server/src/routes/projects.ts](../artifacts/api-server/src/routes/projects.ts#L459) |
| POST | `/api/projects` | `requireAuth, requireRole(["ADMIN"])` | [artifacts/api-server/src/routes/projects.ts](../artifacts/api-server/src/routes/projects.ts#L482) |
| PATCH | `/api/projects/:id` | `requireAuth` | [artifacts/api-server/src/routes/projects.ts](../artifacts/api-server/src/routes/projects.ts#L678) |
| PUT | `/api/projects/:id` | `requireAuth` | [artifacts/api-server/src/routes/projects.ts](../artifacts/api-server/src/routes/projects.ts#L679) |
| GET | `/api/salary/dashboard` | `requireAuth, requireRole([...ADMIN_ONLY])` | [artifacts/api-server/src/routes/salary.ts](../artifacts/api-server/src/routes/salary.ts#L372) |
| GET | `/api/salary/calculation/:employeeId` | `requireAuth, requireRole([...ADMIN_ONLY])` | [artifacts/api-server/src/routes/salary.ts](../artifacts/api-server/src/routes/salary.ts#L406) |
| POST | `/api/salary/assign` | `requireAuth, requireRole([...ADMIN_ONLY])` | [artifacts/api-server/src/routes/salary.ts](../artifacts/api-server/src/routes/salary.ts#L428) |
| GET | `/api/superadmin/dashboard-stats` | `requireAuth, requireRole(SUPER_ADMIN_ONLY)` | [artifacts/api-server/src/routes/superadmin.ts](../artifacts/api-server/src/routes/superadmin.ts#L51) |
| GET | `/api/superadmin/admins` | `requireAuth, requireRole(SUPER_ADMIN_ONLY)` | [artifacts/api-server/src/routes/superadmin.ts](../artifacts/api-server/src/routes/superadmin.ts#L88) |
| GET | `/api/superadmin/admins/:id` | `requireAuth, requireRole(SUPER_ADMIN_ONLY)` | [artifacts/api-server/src/routes/superadmin.ts](../artifacts/api-server/src/routes/superadmin.ts#L150) |
| POST | `/api/superadmin/admins` | `requireAuth, requireRole(SUPER_ADMIN_ONLY)` | [artifacts/api-server/src/routes/superadmin.ts](../artifacts/api-server/src/routes/superadmin.ts#L207) |
| PATCH | `/api/superadmin/admins/:id` | `requireAuth, requireRole(SUPER_ADMIN_ONLY)` | [artifacts/api-server/src/routes/superadmin.ts](../artifacts/api-server/src/routes/superadmin.ts#L308) |
| PATCH | `/api/superadmin/admins/:id/status` | `requireAuth, requireRole(SUPER_ADMIN_ONLY)` | [artifacts/api-server/src/routes/superadmin.ts](../artifacts/api-server/src/routes/superadmin.ts#L421) |
| POST | `/api/superadmin/admins/:id/reset-password` | `requireAuth, requireRole(SUPER_ADMIN_ONLY)` | [artifacts/api-server/src/routes/superadmin.ts](../artifacts/api-server/src/routes/superadmin.ts#L499) |
| DELETE | `/api/superadmin/admins/:id` | `requireAuth, requireRole(SUPER_ADMIN_ONLY)` | [artifacts/api-server/src/routes/superadmin.ts](../artifacts/api-server/src/routes/superadmin.ts#L571) |
| GET | `/api/superadmin/audit-logs` | `requireAuth, requireRole(SUPER_ADMIN_ONLY)` | [artifacts/api-server/src/routes/superadmin.ts](../artifacts/api-server/src/routes/superadmin.ts#L630) |
| GET | `/api/tasks` | `requireAuth` | [artifacts/api-server/src/routes/tasks.ts](../artifacts/api-server/src/routes/tasks.ts#L194) |
| GET | `/api/tasks/:id` | `requireAuth` | [artifacts/api-server/src/routes/tasks.ts](../artifacts/api-server/src/routes/tasks.ts#L242) |
| POST | `/api/tasks` | `requireAuth` | [artifacts/api-server/src/routes/tasks.ts](../artifacts/api-server/src/routes/tasks.ts#L351) |
| PATCH | `/api/tasks/:id` | `requireAuth` | [artifacts/api-server/src/routes/tasks.ts](../artifacts/api-server/src/routes/tasks.ts#L552) |
| DELETE | `/api/tasks/:id` | `requireAuth, requireRole(["ADMIN"])` | [artifacts/api-server/src/routes/tasks.ts](../artifacts/api-server/src/routes/tasks.ts#L803) |

## API contract boundaries

The OpenAPI specification and Orval clients principally cover DMS, health, and main login. They do not enumerate the entire Smart CP API above. The DMS file streaming route is also implemented outside the generated contract. The main frontend generally uses its own `apiJson` helper or direct `fetch`, whereas DMS uses generated TanStack Query hooks.

Typical main responses use wrapper objects such as `{ projects }`, `{ tasks }`, `{ leaveRequests }` and `{ employees }`. DMS lists return arrays. Errors often use `{ error }`; status codes and error handling vary by route. Main `apiJson` accepts empty 204 responses. Most lists are unpaginated; chat history supports bounded message retrieval.

Parameter and body validation is in each linked handler. Representative inputs and workflows are documented in the main analysis; the route implementations are authoritative for full field-level contracts.
