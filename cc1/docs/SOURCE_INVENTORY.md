# Smart CP source inventory

Snapshot: 27 November 2026. This index covers application and configuration source; generated runtime binaries, package-store contents, attachments and archive payloads are not treated as active application features.

## Workspace packages

| Package | Location | Scripts |
| --- | --- | --- |
| `workspace` | [package.json](../package.json) | preinstall, build, db:init, db:setup, dev:backend, dev:frontend, typecheck:libs, typecheck |
| `@workspace/api-server` | [artifacts/api-server/package.json](../artifacts/api-server/package.json) | dev, dev:build, build, start, typecheck, bootstrap:superadmin, test |
| `@workspace/dms` | [artifacts/dms/package.json](../artifacts/dms/package.json) | dev, build, serve, typecheck |
| `@workspace/mockup-sandbox` | [artifacts/mockup-sandbox/package.json](../artifacts/mockup-sandbox/package.json) | dev, build, preview, typecheck |
| `@workspace/smart-cp` | [artifacts/smart-cp/package.json](../artifacts/smart-cp/package.json) | dev, build, serve, typecheck |
| `@workspace/api-client-react` | [lib/api-client-react/package.json](../lib/api-client-react/package.json) |  |
| `@workspace/api-spec` | [lib/api-spec/package.json](../lib/api-spec/package.json) | codegen |
| `@workspace/api-zod` | [lib/api-zod/package.json](../lib/api-zod/package.json) |  |
| `@workspace/db` | [lib/db/package.json](../lib/db/package.json) | push, push-force |
| `@workspace/scripts` | [scripts/package.json](../scripts/package.json) | hello, auth:migrate-from-cc1-app, db:init, db:bootstrap, setup:smart-cp, typecheck |

## Frontend routes

| Application | Route | Declared roles or page | Source |
| --- | --- | --- | --- |
| smart-cp | `/` | `Login` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L124) |
| smart-cp | `/login` | `Login` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L125) |
| smart-cp | `/admin/dashboard` | `ADMIN_ROLE_ONLY` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L127) |
| smart-cp | `/admin` | `ADMIN_ROLE_ONLY` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L128) |
| smart-cp | `/superadmin/dashboard` | `SUPER_ADMIN_ONLY` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L129) |
| smart-cp | `/admin-management` | `SUPER_ADMIN_ONLY` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L130) |
| smart-cp | `/employee/dashboard` | `EMPLOYEE_ONLY` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L131) |
| smart-cp | `/hr/dashboard` | `HR_ONLY` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L132) |
| smart-cp | `/manager/dashboard` | `MANAGER_ONLY` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L133) |
| smart-cp | `/staff-dashboard` | `EMPLOYEE_ONLY` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L134) |
| smart-cp | `/intern/dashboard` | `INTERN_ONLY` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L135) |
| smart-cp | `/student-dashboard` | `INTERN_ONLY` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L136) |
| smart-cp | `/students` | `ADMIN_EMPLOYEE_HR_MANAGER` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L138) |
| smart-cp | `/students/:id` | `ADMIN_EMPLOYEE_HR_MANAGER` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L139) |
| smart-cp | `/staff` | `ADMIN_HR_MANAGER` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L141) |
| smart-cp | `/staff/:id` | `ADMIN_HR_MANAGER` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L142) |
| smart-cp | `/credentials` | `ADMIN_ONLY` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L143) |
| smart-cp | `/leave` | `ADMIN_EMPLOYEE_HR_MANAGER` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L145) |
| smart-cp | `/tasks` | `ALL_ROLES` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L146) |
| smart-cp | `/performance` | `ADMIN_ONLY` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L147) |
| smart-cp | `/reports` | `ADMIN_ONLY` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L148) |
| smart-cp | `/calendar` | `ALL_ROLES` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L150) |
| smart-cp | `/intern/calendar` | `INTERN_ONLY` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L151) |
| smart-cp | `/notifications` | `ALL_ROLES` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L152) |
| smart-cp | `/settings` | `ALL_ROLES` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L153) |
| smart-cp | `/help` | `ALL_ROLES` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L154) |
| smart-cp | `/shifts` | `ALL_ROLES` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L155) |
| smart-cp | `/apply-leave` | `INTERN_ONLY` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L156) |
| smart-cp | `/projects` | `ALL_ROLES` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L157) |
| smart-cp | `/projects/:id` | `ALL_ROLES` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L158) |
| smart-cp | `/planway/:tab` | `ADMIN_EMPLOYEE_HR_MANAGER` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L159) |
| smart-cp | `/planway` | `ADMIN_EMPLOYEE_HR_MANAGER` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L160) |
| smart-cp | `/salary` | `ADMIN_ONLY` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L161) |
| smart-cp | `/commands` | `ALL_ROLES` | [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx#L162) |
| dms | `/` | `Login` | [artifacts/dms/src/App.tsx](../artifacts/dms/src/App.tsx#L21) |
| dms | `/dashboard` | `Dashboard` | [artifacts/dms/src/App.tsx](../artifacts/dms/src/App.tsx#L22) |
| dms | `/projects` | `Projects` | [artifacts/dms/src/App.tsx](../artifacts/dms/src/App.tsx#L23) |
| dms | `/projects/:id` | `ProjectDetail` | [artifacts/dms/src/App.tsx](../artifacts/dms/src/App.tsx#L24) |
| dms | `/documents` | `Documents` | [artifacts/dms/src/App.tsx](../artifacts/dms/src/App.tsx#L25) |
| dms | `/users` | `Users` | [artifacts/dms/src/App.tsx](../artifacts/dms/src/App.tsx#L26) |
| dms | `/search` | `SearchResults` | [artifacts/dms/src/App.tsx](../artifacts/dms/src/App.tsx#L27) |

## Source file map

| File | Lines |
| --- | --- |
| [artifacts/api-server/build.mjs](../artifacts/api-server/build.mjs) | 130 |
| [artifacts/api-server/package.json](../artifacts/api-server/package.json) | 42 |
| [artifacts/api-server/src/app.ts](../artifacts/api-server/src/app.ts) | 58 |
| [artifacts/api-server/src/bootstrap-superadmin.ts](../artifacts/api-server/src/bootstrap-superadmin.ts) | 89 |
| [artifacts/api-server/src/index.ts](../artifacts/api-server/src/index.ts) | 48 |
| [artifacts/api-server/src/initialize-database.ts](../artifacts/api-server/src/initialize-database.ts) | 10 |
| [artifacts/api-server/src/lib/auditLog.ts](../artifacts/api-server/src/lib/auditLog.ts) | 19 |
| [artifacts/api-server/src/lib/calendar-events.test.ts](../artifacts/api-server/src/lib/calendar-events.test.ts) | 36 |
| [artifacts/api-server/src/lib/calendar-events.ts](../artifacts/api-server/src/lib/calendar-events.ts) | 62 |
| [artifacts/api-server/src/lib/leaveCalculator.ts](../artifacts/api-server/src/lib/leaveCalculator.ts) | 176 |
| [artifacts/api-server/src/lib/logger.ts](../artifacts/api-server/src/lib/logger.ts) | 20 |
| [artifacts/api-server/src/lib/realtime.ts](../artifacts/api-server/src/lib/realtime.ts) | 117 |
| [artifacts/api-server/src/lib/resource-id.test.ts](../artifacts/api-server/src/lib/resource-id.test.ts) | 20 |
| [artifacts/api-server/src/lib/resource-id.ts](../artifacts/api-server/src/lib/resource-id.ts) | 20 |
| [artifacts/api-server/src/lib/roles.test.ts](../artifacts/api-server/src/lib/roles.test.ts) | 17 |
| [artifacts/api-server/src/lib/roles.ts](../artifacts/api-server/src/lib/roles.ts) | 9 |
| [artifacts/api-server/src/lib/staff-user-id.test.ts](../artifacts/api-server/src/lib/staff-user-id.test.ts) | 36 |
| [artifacts/api-server/src/lib/staff-user-id.ts](../artifacts/api-server/src/lib/staff-user-id.ts) | 36 |
| [artifacts/api-server/src/lib/work-items.test.ts](../artifacts/api-server/src/lib/work-items.test.ts) | 77 |
| [artifacts/api-server/src/lib/work-items.ts](../artifacts/api-server/src/lib/work-items.ts) | 125 |
| [artifacts/api-server/src/load-env.ts](../artifacts/api-server/src/load-env.ts) | 47 |
| [artifacts/api-server/src/middlewares/auth.test.ts](../artifacts/api-server/src/middlewares/auth.test.ts) | 69 |
| [artifacts/api-server/src/middlewares/auth.ts](../artifacts/api-server/src/middlewares/auth.ts) | 84 |
| [artifacts/api-server/src/middlewares/dmsAuth.ts](../artifacts/api-server/src/middlewares/dmsAuth.ts) | 61 |
| [artifacts/api-server/src/routes/appData.ts](../artifacts/api-server/src/routes/appData.ts) | 374 |
| [artifacts/api-server/src/routes/attendance.ts](../artifacts/api-server/src/routes/attendance.ts) | 292 |
| [artifacts/api-server/src/routes/auth.ts](../artifacts/api-server/src/routes/auth.ts) | 645 |
| [artifacts/api-server/src/routes/chat.ts](../artifacts/api-server/src/routes/chat.ts) | 567 |
| [artifacts/api-server/src/routes/dms/auth.ts](../artifacts/api-server/src/routes/dms/auth.ts) | 59 |
| [artifacts/api-server/src/routes/dms/dashboard.ts](../artifacts/api-server/src/routes/dms/dashboard.ts) | 134 |
| [artifacts/api-server/src/routes/dms/documents.ts](../artifacts/api-server/src/routes/dms/documents.ts) | 233 |
| [artifacts/api-server/src/routes/dms/projects.ts](../artifacts/api-server/src/routes/dms/projects.ts) | 172 |
| [artifacts/api-server/src/routes/dms/users.ts](../artifacts/api-server/src/routes/dms/users.ts) | 78 |
| [artifacts/api-server/src/routes/events.ts](../artifacts/api-server/src/routes/events.ts) | 535 |
| [artifacts/api-server/src/routes/health.ts](../artifacts/api-server/src/routes/health.ts) | 23 |
| [artifacts/api-server/src/routes/holidays.ts](../artifacts/api-server/src/routes/holidays.ts) | 226 |
| [artifacts/api-server/src/routes/index.ts](../artifacts/api-server/src/routes/index.ts) | 45 |
| [artifacts/api-server/src/routes/leave.ts](../artifacts/api-server/src/routes/leave.ts) | 607 |
| [artifacts/api-server/src/routes/notifications.ts](../artifacts/api-server/src/routes/notifications.ts) | 83 |
| [artifacts/api-server/src/routes/people.ts](../artifacts/api-server/src/routes/people.ts) | 1195 |
| [artifacts/api-server/src/routes/profile.ts](../artifacts/api-server/src/routes/profile.ts) | 122 |
| [artifacts/api-server/src/routes/projects.ts](../artifacts/api-server/src/routes/projects.ts) | 681 |
| [artifacts/api-server/src/routes/salary.ts](../artifacts/api-server/src/routes/salary.ts) | 546 |
| [artifacts/api-server/src/routes/superadmin.ts](../artifacts/api-server/src/routes/superadmin.ts) | 702 |
| [artifacts/api-server/src/routes/tasks.ts](../artifacts/api-server/src/routes/tasks.ts) | 828 |
| [artifacts/api-server/tsconfig.json](../artifacts/api-server/tsconfig.json) | 19 |
| [artifacts/dms/components.json](../artifacts/dms/components.json) | 20 |
| [artifacts/dms/index.html](../artifacts/dms/index.html) | 24 |
| [artifacts/dms/package.json](../artifacts/dms/package.json) | 77 |
| [artifacts/dms/src/App.tsx](../artifacts/dms/src/App.tsx) | 48 |
| [artifacts/dms/src/components/layout/AppLayout.tsx](../artifacts/dms/src/components/layout/AppLayout.tsx) | 31 |
| [artifacts/dms/src/components/layout/Sidebar.tsx](../artifacts/dms/src/components/layout/Sidebar.tsx) | 85 |
| [artifacts/dms/src/components/layout/Topbar.tsx](../artifacts/dms/src/components/layout/Topbar.tsx) | 40 |
| [artifacts/dms/src/components/ui/accordion.tsx](../artifacts/dms/src/components/ui/accordion.tsx) | 55 |
| [artifacts/dms/src/components/ui/alert-dialog.tsx](../artifacts/dms/src/components/ui/alert-dialog.tsx) | 139 |
| [artifacts/dms/src/components/ui/alert.tsx](../artifacts/dms/src/components/ui/alert.tsx) | 59 |
| [artifacts/dms/src/components/ui/aspect-ratio.tsx](../artifacts/dms/src/components/ui/aspect-ratio.tsx) | 5 |
| [artifacts/dms/src/components/ui/avatar.tsx](../artifacts/dms/src/components/ui/avatar.tsx) | 50 |
| [artifacts/dms/src/components/ui/badge.tsx](../artifacts/dms/src/components/ui/badge.tsx) | 43 |
| [artifacts/dms/src/components/ui/breadcrumb.tsx](../artifacts/dms/src/components/ui/breadcrumb.tsx) | 115 |
| [artifacts/dms/src/components/ui/button-group.tsx](../artifacts/dms/src/components/ui/button-group.tsx) | 83 |
| [artifacts/dms/src/components/ui/button.tsx](../artifacts/dms/src/components/ui/button.tsx) | 65 |
| [artifacts/dms/src/components/ui/calendar.tsx](../artifacts/dms/src/components/ui/calendar.tsx) | 213 |
| [artifacts/dms/src/components/ui/card.tsx](../artifacts/dms/src/components/ui/card.tsx) | 76 |
| [artifacts/dms/src/components/ui/carousel.tsx](../artifacts/dms/src/components/ui/carousel.tsx) | 260 |
| [artifacts/dms/src/components/ui/chart.tsx](../artifacts/dms/src/components/ui/chart.tsx) | 367 |
| [artifacts/dms/src/components/ui/checkbox.tsx](../artifacts/dms/src/components/ui/checkbox.tsx) | 28 |
| [artifacts/dms/src/components/ui/collapsible.tsx](../artifacts/dms/src/components/ui/collapsible.tsx) | 11 |
| [artifacts/dms/src/components/ui/command.tsx](../artifacts/dms/src/components/ui/command.tsx) | 153 |
| [artifacts/dms/src/components/ui/context-menu.tsx](../artifacts/dms/src/components/ui/context-menu.tsx) | 198 |
| [artifacts/dms/src/components/ui/dialog.tsx](../artifacts/dms/src/components/ui/dialog.tsx) | 120 |
| [artifacts/dms/src/components/ui/drawer.tsx](../artifacts/dms/src/components/ui/drawer.tsx) | 116 |
| [artifacts/dms/src/components/ui/dropdown-menu.tsx](../artifacts/dms/src/components/ui/dropdown-menu.tsx) | 201 |
| [artifacts/dms/src/components/ui/empty.tsx](../artifacts/dms/src/components/ui/empty.tsx) | 104 |
| [artifacts/dms/src/components/ui/field.tsx](../artifacts/dms/src/components/ui/field.tsx) | 244 |
| [artifacts/dms/src/components/ui/form.tsx](../artifacts/dms/src/components/ui/form.tsx) | 176 |
| [artifacts/dms/src/components/ui/hover-card.tsx](../artifacts/dms/src/components/ui/hover-card.tsx) | 27 |
| [artifacts/dms/src/components/ui/input-group.tsx](../artifacts/dms/src/components/ui/input-group.tsx) | 168 |
| [artifacts/dms/src/components/ui/input-otp.tsx](../artifacts/dms/src/components/ui/input-otp.tsx) | 69 |
| [artifacts/dms/src/components/ui/input.tsx](../artifacts/dms/src/components/ui/input.tsx) | 22 |
| [artifacts/dms/src/components/ui/item.tsx](../artifacts/dms/src/components/ui/item.tsx) | 193 |
| [artifacts/dms/src/components/ui/kbd.tsx](../artifacts/dms/src/components/ui/kbd.tsx) | 28 |
| [artifacts/dms/src/components/ui/label.tsx](../artifacts/dms/src/components/ui/label.tsx) | 26 |
| [artifacts/dms/src/components/ui/menubar.tsx](../artifacts/dms/src/components/ui/menubar.tsx) | 254 |
| [artifacts/dms/src/components/ui/navigation-menu.tsx](../artifacts/dms/src/components/ui/navigation-menu.tsx) | 128 |
| [artifacts/dms/src/components/ui/pagination.tsx](../artifacts/dms/src/components/ui/pagination.tsx) | 117 |
| [artifacts/dms/src/components/ui/popover.tsx](../artifacts/dms/src/components/ui/popover.tsx) | 31 |
| [artifacts/dms/src/components/ui/progress.tsx](../artifacts/dms/src/components/ui/progress.tsx) | 28 |
| [artifacts/dms/src/components/ui/radio-group.tsx](../artifacts/dms/src/components/ui/radio-group.tsx) | 42 |
| [artifacts/dms/src/components/ui/resizable.tsx](../artifacts/dms/src/components/ui/resizable.tsx) | 45 |
| [artifacts/dms/src/components/ui/scroll-area.tsx](../artifacts/dms/src/components/ui/scroll-area.tsx) | 46 |
| [artifacts/dms/src/components/ui/select.tsx](../artifacts/dms/src/components/ui/select.tsx) | 159 |
| [artifacts/dms/src/components/ui/separator.tsx](../artifacts/dms/src/components/ui/separator.tsx) | 29 |
| [artifacts/dms/src/components/ui/sheet.tsx](../artifacts/dms/src/components/ui/sheet.tsx) | 140 |
| [artifacts/dms/src/components/ui/sidebar.tsx](../artifacts/dms/src/components/ui/sidebar.tsx) | 727 |
| [artifacts/dms/src/components/ui/skeleton.tsx](../artifacts/dms/src/components/ui/skeleton.tsx) | 15 |
| [artifacts/dms/src/components/ui/slider.tsx](../artifacts/dms/src/components/ui/slider.tsx) | 26 |
| [artifacts/dms/src/components/ui/sonner.tsx](../artifacts/dms/src/components/ui/sonner.tsx) | 31 |
| [artifacts/dms/src/components/ui/spinner.tsx](../artifacts/dms/src/components/ui/spinner.tsx) | 16 |
| [artifacts/dms/src/components/ui/switch.tsx](../artifacts/dms/src/components/ui/switch.tsx) | 27 |
| [artifacts/dms/src/components/ui/table.tsx](../artifacts/dms/src/components/ui/table.tsx) | 120 |
| [artifacts/dms/src/components/ui/tabs.tsx](../artifacts/dms/src/components/ui/tabs.tsx) | 53 |
| [artifacts/dms/src/components/ui/textarea.tsx](../artifacts/dms/src/components/ui/textarea.tsx) | 22 |
| [artifacts/dms/src/components/ui/toast.tsx](../artifacts/dms/src/components/ui/toast.tsx) | 127 |
| [artifacts/dms/src/components/ui/toaster.tsx](../artifacts/dms/src/components/ui/toaster.tsx) | 33 |
| [artifacts/dms/src/components/ui/toggle-group.tsx](../artifacts/dms/src/components/ui/toggle-group.tsx) | 61 |
| [artifacts/dms/src/components/ui/toggle.tsx](../artifacts/dms/src/components/ui/toggle.tsx) | 43 |
| [artifacts/dms/src/components/ui/tooltip.tsx](../artifacts/dms/src/components/ui/tooltip.tsx) | 32 |
| [artifacts/dms/src/hooks/use-mobile.tsx](../artifacts/dms/src/hooks/use-mobile.tsx) | 19 |
| [artifacts/dms/src/hooks/use-toast.ts](../artifacts/dms/src/hooks/use-toast.ts) | 191 |
| [artifacts/dms/src/index.css](../artifacts/dms/src/index.css) | 179 |
| [artifacts/dms/src/lib/api.ts](../artifacts/dms/src/lib/api.ts) | 7 |
| [artifacts/dms/src/lib/auth.tsx](../artifacts/dms/src/lib/auth.tsx) | 75 |
| [artifacts/dms/src/lib/utils.ts](../artifacts/dms/src/lib/utils.ts) | 27 |
| [artifacts/dms/src/main.tsx](../artifacts/dms/src/main.tsx) | 5 |
| [artifacts/dms/src/pages/Dashboard.tsx](../artifacts/dms/src/pages/Dashboard.tsx) | 117 |
| [artifacts/dms/src/pages/Documents.tsx](../artifacts/dms/src/pages/Documents.tsx) | 230 |
| [artifacts/dms/src/pages/Login.tsx](../artifacts/dms/src/pages/Login.tsx) | 102 |
| [artifacts/dms/src/pages/not-found.tsx](../artifacts/dms/src/pages/not-found.tsx) | 21 |
| [artifacts/dms/src/pages/ProjectDetail.tsx](../artifacts/dms/src/pages/ProjectDetail.tsx) | 335 |
| [artifacts/dms/src/pages/Projects.tsx](../artifacts/dms/src/pages/Projects.tsx) | 328 |
| [artifacts/dms/src/pages/SearchResults.tsx](../artifacts/dms/src/pages/SearchResults.tsx) | 168 |
| [artifacts/dms/src/pages/Users.tsx](../artifacts/dms/src/pages/Users.tsx) | 373 |
| [artifacts/dms/tsconfig.json](../artifacts/dms/tsconfig.json) | 24 |
| [artifacts/dms/vite.config.ts](../artifacts/dms/vite.config.ts) | 78 |
| [artifacts/mockup-sandbox/components.json](../artifacts/mockup-sandbox/components.json) | 21 |
| [artifacts/mockup-sandbox/index.html](../artifacts/mockup-sandbox/index.html) | 31 |
| [artifacts/mockup-sandbox/mockupPreviewPlugin.ts](../artifacts/mockup-sandbox/mockupPreviewPlugin.ts) | 180 |
| [artifacts/mockup-sandbox/package.json](../artifacts/mockup-sandbox/package.json) | 74 |
| [artifacts/mockup-sandbox/src/.generated/mockup-components.ts](../artifacts/mockup-sandbox/src/.generated/mockup-components.ts) | 5 |
| [artifacts/mockup-sandbox/src/App.tsx](../artifacts/mockup-sandbox/src/App.tsx) | 146 |
| [artifacts/mockup-sandbox/src/components/ui/accordion.tsx](../artifacts/mockup-sandbox/src/components/ui/accordion.tsx) | 55 |
| [artifacts/mockup-sandbox/src/components/ui/alert-dialog.tsx](../artifacts/mockup-sandbox/src/components/ui/alert-dialog.tsx) | 139 |
| [artifacts/mockup-sandbox/src/components/ui/alert.tsx](../artifacts/mockup-sandbox/src/components/ui/alert.tsx) | 59 |
| [artifacts/mockup-sandbox/src/components/ui/aspect-ratio.tsx](../artifacts/mockup-sandbox/src/components/ui/aspect-ratio.tsx) | 5 |
| [artifacts/mockup-sandbox/src/components/ui/avatar.tsx](../artifacts/mockup-sandbox/src/components/ui/avatar.tsx) | 50 |
| [artifacts/mockup-sandbox/src/components/ui/badge.tsx](../artifacts/mockup-sandbox/src/components/ui/badge.tsx) | 37 |
| [artifacts/mockup-sandbox/src/components/ui/breadcrumb.tsx](../artifacts/mockup-sandbox/src/components/ui/breadcrumb.tsx) | 115 |
| [artifacts/mockup-sandbox/src/components/ui/button-group.tsx](../artifacts/mockup-sandbox/src/components/ui/button-group.tsx) | 83 |
| [artifacts/mockup-sandbox/src/components/ui/button.tsx](../artifacts/mockup-sandbox/src/components/ui/button.tsx) | 58 |
| [artifacts/mockup-sandbox/src/components/ui/calendar.tsx](../artifacts/mockup-sandbox/src/components/ui/calendar.tsx) | 213 |
| [artifacts/mockup-sandbox/src/components/ui/card.tsx](../artifacts/mockup-sandbox/src/components/ui/card.tsx) | 76 |
| [artifacts/mockup-sandbox/src/components/ui/carousel.tsx](../artifacts/mockup-sandbox/src/components/ui/carousel.tsx) | 260 |
| [artifacts/mockup-sandbox/src/components/ui/chart.tsx](../artifacts/mockup-sandbox/src/components/ui/chart.tsx) | 365 |
| [artifacts/mockup-sandbox/src/components/ui/checkbox.tsx](../artifacts/mockup-sandbox/src/components/ui/checkbox.tsx) | 28 |
| [artifacts/mockup-sandbox/src/components/ui/collapsible.tsx](../artifacts/mockup-sandbox/src/components/ui/collapsible.tsx) | 11 |
| [artifacts/mockup-sandbox/src/components/ui/command.tsx](../artifacts/mockup-sandbox/src/components/ui/command.tsx) | 153 |
| [artifacts/mockup-sandbox/src/components/ui/context-menu.tsx](../artifacts/mockup-sandbox/src/components/ui/context-menu.tsx) | 198 |
| [artifacts/mockup-sandbox/src/components/ui/dialog.tsx](../artifacts/mockup-sandbox/src/components/ui/dialog.tsx) | 120 |
| [artifacts/mockup-sandbox/src/components/ui/drawer.tsx](../artifacts/mockup-sandbox/src/components/ui/drawer.tsx) | 116 |
| [artifacts/mockup-sandbox/src/components/ui/dropdown-menu.tsx](../artifacts/mockup-sandbox/src/components/ui/dropdown-menu.tsx) | 201 |
| [artifacts/mockup-sandbox/src/components/ui/empty.tsx](../artifacts/mockup-sandbox/src/components/ui/empty.tsx) | 104 |
| [artifacts/mockup-sandbox/src/components/ui/field.tsx](../artifacts/mockup-sandbox/src/components/ui/field.tsx) | 244 |
| [artifacts/mockup-sandbox/src/components/ui/form.tsx](../artifacts/mockup-sandbox/src/components/ui/form.tsx) | 176 |
| [artifacts/mockup-sandbox/src/components/ui/hover-card.tsx](../artifacts/mockup-sandbox/src/components/ui/hover-card.tsx) | 27 |
| [artifacts/mockup-sandbox/src/components/ui/input-group.tsx](../artifacts/mockup-sandbox/src/components/ui/input-group.tsx) | 165 |
| [artifacts/mockup-sandbox/src/components/ui/input-otp.tsx](../artifacts/mockup-sandbox/src/components/ui/input-otp.tsx) | 69 |
| [artifacts/mockup-sandbox/src/components/ui/input.tsx](../artifacts/mockup-sandbox/src/components/ui/input.tsx) | 22 |
| [artifacts/mockup-sandbox/src/components/ui/item.tsx](../artifacts/mockup-sandbox/src/components/ui/item.tsx) | 193 |
| [artifacts/mockup-sandbox/src/components/ui/kbd.tsx](../artifacts/mockup-sandbox/src/components/ui/kbd.tsx) | 28 |
| [artifacts/mockup-sandbox/src/components/ui/label.tsx](../artifacts/mockup-sandbox/src/components/ui/label.tsx) | 26 |
| [artifacts/mockup-sandbox/src/components/ui/menubar.tsx](../artifacts/mockup-sandbox/src/components/ui/menubar.tsx) | 254 |
| [artifacts/mockup-sandbox/src/components/ui/navigation-menu.tsx](../artifacts/mockup-sandbox/src/components/ui/navigation-menu.tsx) | 128 |
| [artifacts/mockup-sandbox/src/components/ui/pagination.tsx](../artifacts/mockup-sandbox/src/components/ui/pagination.tsx) | 117 |
| [artifacts/mockup-sandbox/src/components/ui/popover.tsx](../artifacts/mockup-sandbox/src/components/ui/popover.tsx) | 31 |
| [artifacts/mockup-sandbox/src/components/ui/progress.tsx](../artifacts/mockup-sandbox/src/components/ui/progress.tsx) | 28 |
| [artifacts/mockup-sandbox/src/components/ui/radio-group.tsx](../artifacts/mockup-sandbox/src/components/ui/radio-group.tsx) | 42 |
| [artifacts/mockup-sandbox/src/components/ui/resizable.tsx](../artifacts/mockup-sandbox/src/components/ui/resizable.tsx) | 45 |
| [artifacts/mockup-sandbox/src/components/ui/scroll-area.tsx](../artifacts/mockup-sandbox/src/components/ui/scroll-area.tsx) | 46 |
| [artifacts/mockup-sandbox/src/components/ui/select.tsx](../artifacts/mockup-sandbox/src/components/ui/select.tsx) | 159 |
| [artifacts/mockup-sandbox/src/components/ui/separator.tsx](../artifacts/mockup-sandbox/src/components/ui/separator.tsx) | 29 |
| [artifacts/mockup-sandbox/src/components/ui/sheet.tsx](../artifacts/mockup-sandbox/src/components/ui/sheet.tsx) | 140 |
| [artifacts/mockup-sandbox/src/components/ui/sidebar.tsx](../artifacts/mockup-sandbox/src/components/ui/sidebar.tsx) | 714 |
| [artifacts/mockup-sandbox/src/components/ui/skeleton.tsx](../artifacts/mockup-sandbox/src/components/ui/skeleton.tsx) | 15 |
| [artifacts/mockup-sandbox/src/components/ui/slider.tsx](../artifacts/mockup-sandbox/src/components/ui/slider.tsx) | 26 |
| [artifacts/mockup-sandbox/src/components/ui/sonner.tsx](../artifacts/mockup-sandbox/src/components/ui/sonner.tsx) | 31 |
| [artifacts/mockup-sandbox/src/components/ui/spinner.tsx](../artifacts/mockup-sandbox/src/components/ui/spinner.tsx) | 16 |
| [artifacts/mockup-sandbox/src/components/ui/switch.tsx](../artifacts/mockup-sandbox/src/components/ui/switch.tsx) | 27 |
| [artifacts/mockup-sandbox/src/components/ui/table.tsx](../artifacts/mockup-sandbox/src/components/ui/table.tsx) | 120 |
| [artifacts/mockup-sandbox/src/components/ui/tabs.tsx](../artifacts/mockup-sandbox/src/components/ui/tabs.tsx) | 53 |
| [artifacts/mockup-sandbox/src/components/ui/textarea.tsx](../artifacts/mockup-sandbox/src/components/ui/textarea.tsx) | 22 |
| [artifacts/mockup-sandbox/src/components/ui/toast.tsx](../artifacts/mockup-sandbox/src/components/ui/toast.tsx) | 127 |
| [artifacts/mockup-sandbox/src/components/ui/toaster.tsx](../artifacts/mockup-sandbox/src/components/ui/toaster.tsx) | 33 |
| [artifacts/mockup-sandbox/src/components/ui/toggle-group.tsx](../artifacts/mockup-sandbox/src/components/ui/toggle-group.tsx) | 61 |
| [artifacts/mockup-sandbox/src/components/ui/toggle.tsx](../artifacts/mockup-sandbox/src/components/ui/toggle.tsx) | 43 |
| [artifacts/mockup-sandbox/src/components/ui/tooltip.tsx](../artifacts/mockup-sandbox/src/components/ui/tooltip.tsx) | 32 |
| [artifacts/mockup-sandbox/src/hooks/use-mobile.tsx](../artifacts/mockup-sandbox/src/hooks/use-mobile.tsx) | 19 |
| [artifacts/mockup-sandbox/src/hooks/use-toast.ts](../artifacts/mockup-sandbox/src/hooks/use-toast.ts) | 189 |
| [artifacts/mockup-sandbox/src/index.css](../artifacts/mockup-sandbox/src/index.css) | 185 |
| [artifacts/mockup-sandbox/src/lib/utils.ts](../artifacts/mockup-sandbox/src/lib/utils.ts) | 6 |
| [artifacts/mockup-sandbox/src/main.tsx](../artifacts/mockup-sandbox/src/main.tsx) | 5 |
| [artifacts/mockup-sandbox/tsconfig.json](../artifacts/mockup-sandbox/tsconfig.json) | 18 |
| [artifacts/mockup-sandbox/vite.config.ts](../artifacts/mockup-sandbox/vite.config.ts) | 71 |
| [artifacts/smart-cp/components.json](../artifacts/smart-cp/components.json) | 20 |
| [artifacts/smart-cp/index.html](../artifacts/smart-cp/index.html) | 24 |
| [artifacts/smart-cp/package.json](../artifacts/smart-cp/package.json) | 76 |
| [artifacts/smart-cp/src/App.tsx](../artifacts/smart-cp/src/App.tsx) | 437 |
| [artifacts/smart-cp/src/components/auth/ProtectedRoute.tsx](../artifacts/smart-cp/src/components/auth/ProtectedRoute.tsx) | 81 |
| [artifacts/smart-cp/src/components/layout/AppLayout.tsx](../artifacts/smart-cp/src/components/layout/AppLayout.tsx) | 56 |
| [artifacts/smart-cp/src/components/layout/Sidebar.tsx](../artifacts/smart-cp/src/components/layout/Sidebar.tsx) | 380 |
| [artifacts/smart-cp/src/components/layout/Topbar.tsx](../artifacts/smart-cp/src/components/layout/Topbar.tsx) | 491 |
| [artifacts/smart-cp/src/components/ui/accordion.tsx](../artifacts/smart-cp/src/components/ui/accordion.tsx) | 55 |
| [artifacts/smart-cp/src/components/ui/alert-dialog.tsx](../artifacts/smart-cp/src/components/ui/alert-dialog.tsx) | 139 |
| [artifacts/smart-cp/src/components/ui/alert.tsx](../artifacts/smart-cp/src/components/ui/alert.tsx) | 59 |
| [artifacts/smart-cp/src/components/ui/aspect-ratio.tsx](../artifacts/smart-cp/src/components/ui/aspect-ratio.tsx) | 5 |
| [artifacts/smart-cp/src/components/ui/avatar.tsx](../artifacts/smart-cp/src/components/ui/avatar.tsx) | 50 |
| [artifacts/smart-cp/src/components/ui/badge.tsx](../artifacts/smart-cp/src/components/ui/badge.tsx) | 43 |
| [artifacts/smart-cp/src/components/ui/breadcrumb.tsx](../artifacts/smart-cp/src/components/ui/breadcrumb.tsx) | 115 |
| [artifacts/smart-cp/src/components/ui/button-group.tsx](../artifacts/smart-cp/src/components/ui/button-group.tsx) | 83 |
| [artifacts/smart-cp/src/components/ui/button.tsx](../artifacts/smart-cp/src/components/ui/button.tsx) | 65 |
| [artifacts/smart-cp/src/components/ui/calendar.tsx](../artifacts/smart-cp/src/components/ui/calendar.tsx) | 213 |
| [artifacts/smart-cp/src/components/ui/card.tsx](../artifacts/smart-cp/src/components/ui/card.tsx) | 76 |
| [artifacts/smart-cp/src/components/ui/carousel.tsx](../artifacts/smart-cp/src/components/ui/carousel.tsx) | 260 |
| [artifacts/smart-cp/src/components/ui/chart.tsx](../artifacts/smart-cp/src/components/ui/chart.tsx) | 367 |
| [artifacts/smart-cp/src/components/ui/checkbox.tsx](../artifacts/smart-cp/src/components/ui/checkbox.tsx) | 28 |
| [artifacts/smart-cp/src/components/ui/collapsible.tsx](../artifacts/smart-cp/src/components/ui/collapsible.tsx) | 11 |
| [artifacts/smart-cp/src/components/ui/command.tsx](../artifacts/smart-cp/src/components/ui/command.tsx) | 153 |
| [artifacts/smart-cp/src/components/ui/context-menu.tsx](../artifacts/smart-cp/src/components/ui/context-menu.tsx) | 198 |
| [artifacts/smart-cp/src/components/ui/dialog.tsx](../artifacts/smart-cp/src/components/ui/dialog.tsx) | 120 |
| [artifacts/smart-cp/src/components/ui/drawer.tsx](../artifacts/smart-cp/src/components/ui/drawer.tsx) | 116 |
| [artifacts/smart-cp/src/components/ui/dropdown-menu.tsx](../artifacts/smart-cp/src/components/ui/dropdown-menu.tsx) | 201 |
| [artifacts/smart-cp/src/components/ui/empty.tsx](../artifacts/smart-cp/src/components/ui/empty.tsx) | 104 |
| [artifacts/smart-cp/src/components/ui/field.tsx](../artifacts/smart-cp/src/components/ui/field.tsx) | 244 |
| [artifacts/smart-cp/src/components/ui/form.tsx](../artifacts/smart-cp/src/components/ui/form.tsx) | 176 |
| [artifacts/smart-cp/src/components/ui/hover-card.tsx](../artifacts/smart-cp/src/components/ui/hover-card.tsx) | 27 |
| [artifacts/smart-cp/src/components/ui/input-group.tsx](../artifacts/smart-cp/src/components/ui/input-group.tsx) | 168 |
| [artifacts/smart-cp/src/components/ui/input-otp.tsx](../artifacts/smart-cp/src/components/ui/input-otp.tsx) | 69 |
| [artifacts/smart-cp/src/components/ui/input.tsx](../artifacts/smart-cp/src/components/ui/input.tsx) | 22 |
| [artifacts/smart-cp/src/components/ui/item.tsx](../artifacts/smart-cp/src/components/ui/item.tsx) | 193 |
| [artifacts/smart-cp/src/components/ui/kbd.tsx](../artifacts/smart-cp/src/components/ui/kbd.tsx) | 28 |
| [artifacts/smart-cp/src/components/ui/label.tsx](../artifacts/smart-cp/src/components/ui/label.tsx) | 26 |
| [artifacts/smart-cp/src/components/ui/menubar.tsx](../artifacts/smart-cp/src/components/ui/menubar.tsx) | 254 |
| [artifacts/smart-cp/src/components/ui/navigation-menu.tsx](../artifacts/smart-cp/src/components/ui/navigation-menu.tsx) | 128 |
| [artifacts/smart-cp/src/components/ui/pagination.tsx](../artifacts/smart-cp/src/components/ui/pagination.tsx) | 117 |
| [artifacts/smart-cp/src/components/ui/popover.tsx](../artifacts/smart-cp/src/components/ui/popover.tsx) | 31 |
| [artifacts/smart-cp/src/components/ui/progress.tsx](../artifacts/smart-cp/src/components/ui/progress.tsx) | 28 |
| [artifacts/smart-cp/src/components/ui/radio-group.tsx](../artifacts/smart-cp/src/components/ui/radio-group.tsx) | 42 |
| [artifacts/smart-cp/src/components/ui/resizable.tsx](../artifacts/smart-cp/src/components/ui/resizable.tsx) | 45 |
| [artifacts/smart-cp/src/components/ui/scroll-area.tsx](../artifacts/smart-cp/src/components/ui/scroll-area.tsx) | 46 |
| [artifacts/smart-cp/src/components/ui/select.tsx](../artifacts/smart-cp/src/components/ui/select.tsx) | 159 |
| [artifacts/smart-cp/src/components/ui/separator.tsx](../artifacts/smart-cp/src/components/ui/separator.tsx) | 29 |
| [artifacts/smart-cp/src/components/ui/sheet.tsx](../artifacts/smart-cp/src/components/ui/sheet.tsx) | 140 |
| [artifacts/smart-cp/src/components/ui/sidebar.tsx](../artifacts/smart-cp/src/components/ui/sidebar.tsx) | 727 |
| [artifacts/smart-cp/src/components/ui/skeleton.tsx](../artifacts/smart-cp/src/components/ui/skeleton.tsx) | 15 |
| [artifacts/smart-cp/src/components/ui/slider.tsx](../artifacts/smart-cp/src/components/ui/slider.tsx) | 26 |
| [artifacts/smart-cp/src/components/ui/sonner.tsx](../artifacts/smart-cp/src/components/ui/sonner.tsx) | 31 |
| [artifacts/smart-cp/src/components/ui/spinner.tsx](../artifacts/smart-cp/src/components/ui/spinner.tsx) | 16 |
| [artifacts/smart-cp/src/components/ui/switch.tsx](../artifacts/smart-cp/src/components/ui/switch.tsx) | 27 |
| [artifacts/smart-cp/src/components/ui/table.tsx](../artifacts/smart-cp/src/components/ui/table.tsx) | 120 |
| [artifacts/smart-cp/src/components/ui/tabs.tsx](../artifacts/smart-cp/src/components/ui/tabs.tsx) | 53 |
| [artifacts/smart-cp/src/components/ui/textarea.tsx](../artifacts/smart-cp/src/components/ui/textarea.tsx) | 22 |
| [artifacts/smart-cp/src/components/ui/toast.tsx](../artifacts/smart-cp/src/components/ui/toast.tsx) | 127 |
| [artifacts/smart-cp/src/components/ui/toaster.tsx](../artifacts/smart-cp/src/components/ui/toaster.tsx) | 33 |
| [artifacts/smart-cp/src/components/ui/toggle-group.tsx](../artifacts/smart-cp/src/components/ui/toggle-group.tsx) | 61 |
| [artifacts/smart-cp/src/components/ui/toggle.tsx](../artifacts/smart-cp/src/components/ui/toggle.tsx) | 43 |
| [artifacts/smart-cp/src/components/ui/tooltip.tsx](../artifacts/smart-cp/src/components/ui/tooltip.tsx) | 32 |
| [artifacts/smart-cp/src/data/mockData.ts](../artifacts/smart-cp/src/data/mockData.ts) | 228 |
| [artifacts/smart-cp/src/hooks/use-mobile.tsx](../artifacts/smart-cp/src/hooks/use-mobile.tsx) | 19 |
| [artifacts/smart-cp/src/hooks/use-toast.ts](../artifacts/smart-cp/src/hooks/use-toast.ts) | 191 |
| [artifacts/smart-cp/src/index.css](../artifacts/smart-cp/src/index.css) | 299 |
| [artifacts/smart-cp/src/lib/api.ts](../artifacts/smart-cp/src/lib/api.ts) | 57 |
| [artifacts/smart-cp/src/lib/auth.ts](../artifacts/smart-cp/src/lib/auth.ts) | 422 |
| [artifacts/smart-cp/src/lib/boardAudit.ts](../artifacts/smart-cp/src/lib/boardAudit.ts) | 137 |
| [artifacts/smart-cp/src/lib/chatPresence.ts](../artifacts/smart-cp/src/lib/chatPresence.ts) | 18 |
| [artifacts/smart-cp/src/lib/staff-designations.ts](../artifacts/smart-cp/src/lib/staff-designations.ts) | 132 |
| [artifacts/smart-cp/src/lib/taskPoints.ts](../artifacts/smart-cp/src/lib/taskPoints.ts) | 10 |
| [artifacts/smart-cp/src/lib/terminology.ts](../artifacts/smart-cp/src/lib/terminology.ts) | 9 |
| [artifacts/smart-cp/src/lib/theme-provider.tsx](../artifacts/smart-cp/src/lib/theme-provider.tsx) | 73 |
| [artifacts/smart-cp/src/lib/utils.ts](../artifacts/smart-cp/src/lib/utils.ts) | 6 |
| [artifacts/smart-cp/src/main.tsx](../artifacts/smart-cp/src/main.tsx) | 5 |
| [artifacts/smart-cp/src/pages/AdminDashboard.tsx](../artifacts/smart-cp/src/pages/AdminDashboard.tsx) | 753 |
| [artifacts/smart-cp/src/pages/AdminManagement.tsx](../artifacts/smart-cp/src/pages/AdminManagement.tsx) | 314 |
| [artifacts/smart-cp/src/pages/ApplyLeave.tsx](../artifacts/smart-cp/src/pages/ApplyLeave.tsx) | 498 |
| [artifacts/smart-cp/src/pages/Calendar.tsx](../artifacts/smart-cp/src/pages/Calendar.tsx) | 1086 |
| [artifacts/smart-cp/src/pages/Commands.tsx](../artifacts/smart-cp/src/pages/Commands.tsx) | 1471 |
| [artifacts/smart-cp/src/pages/CredentialManagement.tsx](../artifacts/smart-cp/src/pages/CredentialManagement.tsx) | 48 |
| [artifacts/smart-cp/src/pages/HelpCenter.tsx](../artifacts/smart-cp/src/pages/HelpCenter.tsx) | 763 |
| [artifacts/smart-cp/src/pages/LeaveManagement.tsx](../artifacts/smart-cp/src/pages/LeaveManagement.tsx) | 480 |
| [artifacts/smart-cp/src/pages/Login.tsx](../artifacts/smart-cp/src/pages/Login.tsx) | 298 |
| [artifacts/smart-cp/src/pages/not-found.tsx](../artifacts/smart-cp/src/pages/not-found.tsx) | 21 |
| [artifacts/smart-cp/src/pages/Notifications.tsx](../artifacts/smart-cp/src/pages/Notifications.tsx) | 404 |
| [artifacts/smart-cp/src/pages/PerformanceManagement.tsx](../artifacts/smart-cp/src/pages/PerformanceManagement.tsx) | 277 |
| [artifacts/smart-cp/src/pages/PlanWay.tsx](../artifacts/smart-cp/src/pages/PlanWay.tsx) | 2189 |
| [artifacts/smart-cp/src/pages/ProjectDetail.tsx](../artifacts/smart-cp/src/pages/ProjectDetail.tsx) | 599 |
| [artifacts/smart-cp/src/pages/Projects.tsx](../artifacts/smart-cp/src/pages/Projects.tsx) | 657 |
| [artifacts/smart-cp/src/pages/Reports.tsx](../artifacts/smart-cp/src/pages/Reports.tsx) | 305 |
| [artifacts/smart-cp/src/pages/SalaryManagement.tsx](../artifacts/smart-cp/src/pages/SalaryManagement.tsx) | 615 |
| [artifacts/smart-cp/src/pages/Settings.tsx](../artifacts/smart-cp/src/pages/Settings.tsx) | 603 |
| [artifacts/smart-cp/src/pages/ShiftManagement.tsx](../artifacts/smart-cp/src/pages/ShiftManagement.tsx) | 219 |
| [artifacts/smart-cp/src/pages/StaffDashboard.tsx](../artifacts/smart-cp/src/pages/StaffDashboard.tsx) | 806 |
| [artifacts/smart-cp/src/pages/StaffManagement.tsx](../artifacts/smart-cp/src/pages/StaffManagement.tsx) | 1092 |
| [artifacts/smart-cp/src/pages/StaffProfile.tsx](../artifacts/smart-cp/src/pages/StaffProfile.tsx) | 224 |
| [artifacts/smart-cp/src/pages/StudentDashboard.tsx](../artifacts/smart-cp/src/pages/StudentDashboard.tsx) | 170 |
| [artifacts/smart-cp/src/pages/StudentManagement.tsx](../artifacts/smart-cp/src/pages/StudentManagement.tsx) | 907 |
| [artifacts/smart-cp/src/pages/StudentProfile.tsx](../artifacts/smart-cp/src/pages/StudentProfile.tsx) | 459 |
| [artifacts/smart-cp/src/pages/SuperAdminDashboard.tsx](../artifacts/smart-cp/src/pages/SuperAdminDashboard.tsx) | 98 |
| [artifacts/smart-cp/src/pages/TaskManagement.tsx](../artifacts/smart-cp/src/pages/TaskManagement.tsx) | 1852 |
| [artifacts/smart-cp/tsconfig.json](../artifacts/smart-cp/tsconfig.json) | 24 |
| [artifacts/smart-cp/vite.config.ts](../artifacts/smart-cp/vite.config.ts) | 78 |
| [lib/api-client-react/package.json](../lib/api-client-react/package.json) | 15 |
| [lib/api-client-react/src/custom-fetch.ts](../lib/api-client-react/src/custom-fetch.ts) | 371 |
| [lib/api-client-react/src/generated/api.schemas.ts](../lib/api-client-react/src/generated/api.schemas.ts) | 169 |
| [lib/api-client-react/src/generated/api.ts](../lib/api-client-react/src/generated/api.ts) | 1487 |
| [lib/api-client-react/src/index.ts](../lib/api-client-react/src/index.ts) | 4 |
| [lib/api-client-react/tsconfig.json](../lib/api-client-react/tsconfig.json) | 13 |
| [lib/api-spec/openapi.yaml](../lib/api-spec/openapi.yaml) | 644 |
| [lib/api-spec/orval.config.ts](../lib/api-spec/orval.config.ts) | 72 |
| [lib/api-spec/package.json](../lib/api-spec/package.json) | 11 |
| [lib/api-zod/package.json](../lib/api-zod/package.json) | 12 |
| [lib/api-zod/src/auth.ts](../lib/api-zod/src/auth.ts) | 28 |
| [lib/api-zod/src/generated/api.ts](../lib/api-zod/src/generated/api.ts) | 325 |
| [lib/api-zod/src/generated/types/apiError.ts](../lib/api-zod/src/generated/types/apiError.ts) | 11 |
| [lib/api-zod/src/generated/types/authResult.ts](../lib/api-zod/src/generated/types/authResult.ts) | 13 |
| [lib/api-zod/src/generated/types/dashboardStats.ts](../lib/api-zod/src/generated/types/dashboardStats.ts) | 17 |
| [lib/api-zod/src/generated/types/dmsListDocumentsParams.ts](../lib/api-zod/src/generated/types/dmsListDocumentsParams.ts) | 12 |
| [lib/api-zod/src/generated/types/dmsListProjectsParams.ts](../lib/api-zod/src/generated/types/dmsListProjectsParams.ts) | 14 |
| [lib/api-zod/src/generated/types/dmsSearchParams.ts](../lib/api-zod/src/generated/types/dmsSearchParams.ts) | 11 |
| [lib/api-zod/src/generated/types/dmsUser.ts](../lib/api-zod/src/generated/types/dmsUser.ts) | 16 |
| [lib/api-zod/src/generated/types/dmsUserInput.ts](../lib/api-zod/src/generated/types/dmsUserInput.ts) | 15 |
| [lib/api-zod/src/generated/types/dmsUserInputRole.ts](../lib/api-zod/src/generated/types/dmsUserInputRole.ts) | 15 |
| [lib/api-zod/src/generated/types/dmsUserRole.ts](../lib/api-zod/src/generated/types/dmsUserRole.ts) | 15 |
| [lib/api-zod/src/generated/types/dmsUserUpdate.ts](../lib/api-zod/src/generated/types/dmsUserUpdate.ts) | 14 |
| [lib/api-zod/src/generated/types/dmsUserUpdateRole.ts](../lib/api-zod/src/generated/types/dmsUserUpdateRole.ts) | 15 |
| [lib/api-zod/src/generated/types/document.ts](../lib/api-zod/src/generated/types/document.ts) | 21 |
| [lib/api-zod/src/generated/types/documentUploadInput.ts](../lib/api-zod/src/generated/types/documentUploadInput.ts) | 12 |
| [lib/api-zod/src/generated/types/downloadInfo.ts](../lib/api-zod/src/generated/types/downloadInfo.ts) | 12 |
| [lib/api-zod/src/generated/types/healthStatus.ts](../lib/api-zod/src/generated/types/healthStatus.ts) | 11 |
| [lib/api-zod/src/generated/types/index.ts](../lib/api-zod/src/generated/types/index.ts) | 32 |
| [lib/api-zod/src/generated/types/loginInput.ts](../lib/api-zod/src/generated/types/loginInput.ts) | 12 |
| [lib/api-zod/src/generated/types/project.ts](../lib/api-zod/src/generated/types/project.ts) | 16 |
| [lib/api-zod/src/generated/types/projectInput.ts](../lib/api-zod/src/generated/types/projectInput.ts) | 13 |
| [lib/api-zod/src/generated/types/projectTypeStat.ts](../lib/api-zod/src/generated/types/projectTypeStat.ts) | 12 |
| [lib/api-zod/src/generated/types/projectUpdate.ts](../lib/api-zod/src/generated/types/projectUpdate.ts) | 13 |
| [lib/api-zod/src/generated/types/projectWithDocuments.ts](../lib/api-zod/src/generated/types/projectWithDocuments.ts) | 18 |
| [lib/api-zod/src/generated/types/projectWithStats.ts](../lib/api-zod/src/generated/types/projectWithStats.ts) | 17 |
| [lib/api-zod/src/generated/types/searchResults.ts](../lib/api-zod/src/generated/types/searchResults.ts) | 14 |
| [lib/api-zod/src/index.ts](../lib/api-zod/src/index.ts) | 3 |
| [lib/api-zod/tsconfig.json](../lib/api-zod/tsconfig.json) | 11 |
| [lib/db/drizzle.config.ts](../lib/db/drizzle.config.ts) | 11 |
| [lib/db/package.json](../lib/db/package.json) | 25 |
| [lib/db/src/connection-string.ts](../lib/db/src/connection-string.ts) | 44 |
| [lib/db/src/index.ts](../lib/db/src/index.ts) | 13 |
| [lib/db/src/init.ts](../lib/db/src/init.ts) | 609 |
| [lib/db/src/schema/dms.ts](../lib/db/src/schema/dms.ts) | 71 |
| [lib/db/src/schema/index.ts](../lib/db/src/schema/index.ts) | 1 |
| [lib/db/tsconfig.json](../lib/db/tsconfig.json) | 12 |
| [scripts/package.json](../scripts/package.json) | 22 |
| [scripts/post-merge.sh](../scripts/post-merge.sh) | 4 |
| [scripts/src/db-init.ts](../scripts/src/db-init.ts) | 11 |
| [scripts/src/hello.ts](../scripts/src/hello.ts) | 1 |
| [scripts/src/migrate-auth-from-cc1-app.ts](../scripts/src/migrate-auth-from-cc1-app.ts) | 702 |
| [scripts/tsconfig.json](../scripts/tsconfig.json) | 9 |
| [scripts/windows/Build-Installer.ps1](../scripts/windows/Build-Installer.ps1) | 111 |
| [scripts/windows/Configure-SmartCP.ps1](../scripts/windows/Configure-SmartCP.ps1) | 489 |
| [scripts/windows/Install-PostgreSQL.ps1](../scripts/windows/Install-PostgreSQL.ps1) | 110 |
| [scripts/windows/Install-SmartCPService.ps1](../scripts/windows/Install-SmartCPService.ps1) | 110 |
| [scripts/windows/Open-SmartCP.ps1](../scripts/windows/Open-SmartCP.ps1) | 20 |
| [scripts/windows/ServiceHost/Dpapi.cs](../scripts/windows/ServiceHost/Dpapi.cs) | 95 |
| [scripts/windows/ServiceHost/Program.cs](../scripts/windows/ServiceHost/Program.cs) | 212 |
| [scripts/windows/ServiceHost/ServiceHost.csproj](../scripts/windows/ServiceHost/ServiceHost.csproj) | 15 |

## Declared dependency register

Versions below are manifest requests, not claims about the latest release. `catalog:` resolves through `pnpm-workspace.yaml`; `workspace:*` points to an internal package. A dependency declaration does not prove that a feature uses it. The main analysis distinguishes active integrations from scaffolding.

### workspace

| Dependency | Requested version | Manifest section |
| --- | --- | --- |
| `prettier` | `^3.8.3` | devDependencies |
| `typescript` | `~5.9.3` | devDependencies |

### @workspace/api-server

| Dependency | Requested version | Manifest section |
| --- | --- | --- |
| `@types/bcryptjs` | `^3.0.0` | dependencies |
| `@types/jsonwebtoken` | `^9.0.10` | dependencies |
| `@types/multer` | `^2.1.0` | dependencies |
| `@workspace/api-zod` | `workspace:*` | dependencies |
| `@workspace/db` | `workspace:*` | dependencies |
| `bcryptjs` | `^3.0.3` | dependencies |
| `cookie-parser` | `^1.4.7` | dependencies |
| `cors` | `^2.8.6` | dependencies |
| `drizzle-orm` | `catalog:` | dependencies |
| `express` | `^5.2.1` | dependencies |
| `jsonwebtoken` | `^9.0.3` | dependencies |
| `multer` | `^2.1.1` | dependencies |
| `pino` | `^9.14.0` | dependencies |
| `pino-http` | `^10.5.0` | dependencies |
| `@types/cookie-parser` | `^1.4.10` | devDependencies |
| `@types/cors` | `^2.8.19` | devDependencies |
| `@types/express` | `^5.0.6` | devDependencies |
| `@types/node` | `catalog:` | devDependencies |
| `esbuild` | `0.27.3` | devDependencies |
| `esbuild-plugin-pino` | `^2.3.3` | devDependencies |
| `pino-pretty` | `^13.1.3` | devDependencies |
| `thread-stream` | `3.1.0` | devDependencies |
| `tsx` | `catalog:` | devDependencies |

### @workspace/dms

| Dependency | Requested version | Manifest section |
| --- | --- | --- |
| `@hookform/resolvers` | `^3.10.0` | devDependencies |
| `@radix-ui/react-accordion` | `^1.2.4` | devDependencies |
| `@radix-ui/react-alert-dialog` | `^1.1.7` | devDependencies |
| `@radix-ui/react-aspect-ratio` | `^1.1.3` | devDependencies |
| `@radix-ui/react-avatar` | `^1.1.4` | devDependencies |
| `@radix-ui/react-checkbox` | `^1.1.5` | devDependencies |
| `@radix-ui/react-collapsible` | `^1.1.4` | devDependencies |
| `@radix-ui/react-context-menu` | `^2.2.7` | devDependencies |
| `@radix-ui/react-dialog` | `^1.1.7` | devDependencies |
| `@radix-ui/react-dropdown-menu` | `^2.1.7` | devDependencies |
| `@radix-ui/react-hover-card` | `^1.1.7` | devDependencies |
| `@radix-ui/react-label` | `^2.1.3` | devDependencies |
| `@radix-ui/react-menubar` | `^1.1.7` | devDependencies |
| `@radix-ui/react-navigation-menu` | `^1.2.6` | devDependencies |
| `@radix-ui/react-popover` | `^1.1.7` | devDependencies |
| `@radix-ui/react-progress` | `^1.1.3` | devDependencies |
| `@radix-ui/react-radio-group` | `^1.2.4` | devDependencies |
| `@radix-ui/react-scroll-area` | `^1.2.4` | devDependencies |
| `@radix-ui/react-select` | `^2.1.7` | devDependencies |
| `@radix-ui/react-separator` | `^1.1.3` | devDependencies |
| `@radix-ui/react-slider` | `^1.2.4` | devDependencies |
| `@radix-ui/react-slot` | `^1.2.0` | devDependencies |
| `@radix-ui/react-switch` | `^1.1.4` | devDependencies |
| `@radix-ui/react-tabs` | `^1.1.4` | devDependencies |
| `@radix-ui/react-toast` | `^1.2.7` | devDependencies |
| `@radix-ui/react-toggle` | `^1.1.3` | devDependencies |
| `@radix-ui/react-toggle-group` | `^1.1.3` | devDependencies |
| `@radix-ui/react-tooltip` | `^1.2.0` | devDependencies |
| `@replit/vite-plugin-cartographer` | `catalog:` | devDependencies |
| `@replit/vite-plugin-dev-banner` | `catalog:` | devDependencies |
| `@replit/vite-plugin-runtime-error-modal` | `catalog:` | devDependencies |
| `@tailwindcss/typography` | `^0.5.15` | devDependencies |
| `@tailwindcss/vite` | `catalog:` | devDependencies |
| `@tanstack/react-query` | `catalog:` | devDependencies |
| `@types/node` | `catalog:` | devDependencies |
| `@types/react` | `catalog:` | devDependencies |
| `@types/react-dom` | `catalog:` | devDependencies |
| `@vitejs/plugin-react` | `catalog:` | devDependencies |
| `@workspace/api-client-react` | `workspace:*` | devDependencies |
| `class-variance-authority` | `catalog:` | devDependencies |
| `clsx` | `catalog:` | devDependencies |
| `cmdk` | `^1.1.1` | devDependencies |
| `date-fns` | `^3.6.0` | devDependencies |
| `embla-carousel-react` | `^8.6.0` | devDependencies |
| `framer-motion` | `catalog:` | devDependencies |
| `input-otp` | `^1.4.2` | devDependencies |
| `lucide-react` | `catalog:` | devDependencies |
| `next-themes` | `^0.4.6` | devDependencies |
| `react` | `catalog:` | devDependencies |
| `react-day-picker` | `^9.11.1` | devDependencies |
| `react-dom` | `catalog:` | devDependencies |
| `react-hook-form` | `^7.55.0` | devDependencies |
| `react-icons` | `^5.4.0` | devDependencies |
| `react-resizable-panels` | `^2.1.7` | devDependencies |
| `recharts` | `^2.15.2` | devDependencies |
| `sonner` | `^2.0.7` | devDependencies |
| `tailwind-merge` | `catalog:` | devDependencies |
| `tailwindcss` | `catalog:` | devDependencies |
| `tw-animate-css` | `^1.4.0` | devDependencies |
| `vaul` | `^1.1.2` | devDependencies |
| `vite` | `catalog:` | devDependencies |
| `wouter` | `^3.3.5` | devDependencies |
| `zod` | `catalog:` | devDependencies |

### @workspace/mockup-sandbox

| Dependency | Requested version | Manifest section |
| --- | --- | --- |
| `@hookform/resolvers` | `^3.10.0` | devDependencies |
| `@radix-ui/react-accordion` | `^1.2.12` | devDependencies |
| `@radix-ui/react-alert-dialog` | `^1.1.15` | devDependencies |
| `@radix-ui/react-aspect-ratio` | `^1.1.8` | devDependencies |
| `@radix-ui/react-avatar` | `^1.1.11` | devDependencies |
| `@radix-ui/react-checkbox` | `^1.3.3` | devDependencies |
| `@radix-ui/react-collapsible` | `^1.1.12` | devDependencies |
| `@radix-ui/react-context-menu` | `^2.2.16` | devDependencies |
| `@radix-ui/react-dialog` | `^1.1.15` | devDependencies |
| `@radix-ui/react-dropdown-menu` | `^2.1.16` | devDependencies |
| `@radix-ui/react-hover-card` | `^1.1.15` | devDependencies |
| `@radix-ui/react-label` | `^2.1.8` | devDependencies |
| `@radix-ui/react-menubar` | `^1.1.16` | devDependencies |
| `@radix-ui/react-navigation-menu` | `^1.2.14` | devDependencies |
| `@radix-ui/react-popover` | `^1.1.15` | devDependencies |
| `@radix-ui/react-progress` | `^1.1.8` | devDependencies |
| `@radix-ui/react-radio-group` | `^1.3.8` | devDependencies |
| `@radix-ui/react-scroll-area` | `^1.2.10` | devDependencies |
| `@radix-ui/react-select` | `^2.2.6` | devDependencies |
| `@radix-ui/react-separator` | `^1.1.8` | devDependencies |
| `@radix-ui/react-slider` | `^1.3.6` | devDependencies |
| `@radix-ui/react-slot` | `^1.2.4` | devDependencies |
| `@radix-ui/react-switch` | `^1.2.6` | devDependencies |
| `@radix-ui/react-tabs` | `^1.1.13` | devDependencies |
| `@radix-ui/react-toast` | `^1.2.15` | devDependencies |
| `@radix-ui/react-toggle` | `^1.1.10` | devDependencies |
| `@radix-ui/react-toggle-group` | `^1.1.11` | devDependencies |
| `@radix-ui/react-tooltip` | `^1.2.8` | devDependencies |
| `@replit/vite-plugin-cartographer` | `catalog:` | devDependencies |
| `@replit/vite-plugin-runtime-error-modal` | `catalog:` | devDependencies |
| `@tailwindcss/vite` | `catalog:` | devDependencies |
| `@types/node` | `catalog:` | devDependencies |
| `@types/react` | `catalog:` | devDependencies |
| `@types/react-dom` | `catalog:` | devDependencies |
| `@vitejs/plugin-react` | `catalog:` | devDependencies |
| `chokidar` | `^4.0.3` | devDependencies |
| `class-variance-authority` | `catalog:` | devDependencies |
| `clsx` | `catalog:` | devDependencies |
| `cmdk` | `^1.1.1` | devDependencies |
| `date-fns` | `^3.6.0` | devDependencies |
| `embla-carousel-react` | `^8.6.0` | devDependencies |
| `fast-glob` | `^3.3.3` | devDependencies |
| `framer-motion` | `catalog:` | devDependencies |
| `input-otp` | `^1.4.2` | devDependencies |
| `lucide-react` | `catalog:` | devDependencies |
| `next-themes` | `^0.4.6` | devDependencies |
| `react` | `catalog:` | devDependencies |
| `react-day-picker` | `^9.14.0` | devDependencies |
| `react-dom` | `catalog:` | devDependencies |
| `react-hook-form` | `^7.75.0` | devDependencies |
| `react-resizable-panels` | `^2.1.9` | devDependencies |
| `recharts` | `^2.15.4` | devDependencies |
| `sonner` | `^2.0.7` | devDependencies |
| `tailwind-merge` | `catalog:` | devDependencies |
| `tailwindcss` | `catalog:` | devDependencies |
| `tailwindcss-animate` | `^1.0.7` | devDependencies |
| `tw-animate-css` | `^1.4.0` | devDependencies |
| `vaul` | `^1.1.2` | devDependencies |
| `vite` | `catalog:` | devDependencies |
| `zod` | `catalog:` | devDependencies |

### @workspace/smart-cp

| Dependency | Requested version | Manifest section |
| --- | --- | --- |
| `@hookform/resolvers` | `^3.10.0` | devDependencies |
| `@radix-ui/react-accordion` | `^1.2.4` | devDependencies |
| `@radix-ui/react-alert-dialog` | `^1.1.7` | devDependencies |
| `@radix-ui/react-aspect-ratio` | `^1.1.3` | devDependencies |
| `@radix-ui/react-avatar` | `^1.1.4` | devDependencies |
| `@radix-ui/react-checkbox` | `^1.1.5` | devDependencies |
| `@radix-ui/react-collapsible` | `^1.1.4` | devDependencies |
| `@radix-ui/react-context-menu` | `^2.2.7` | devDependencies |
| `@radix-ui/react-dialog` | `^1.1.7` | devDependencies |
| `@radix-ui/react-dropdown-menu` | `^2.1.7` | devDependencies |
| `@radix-ui/react-hover-card` | `^1.1.7` | devDependencies |
| `@radix-ui/react-label` | `^2.1.3` | devDependencies |
| `@radix-ui/react-menubar` | `^1.1.7` | devDependencies |
| `@radix-ui/react-navigation-menu` | `^1.2.6` | devDependencies |
| `@radix-ui/react-popover` | `^1.1.7` | devDependencies |
| `@radix-ui/react-progress` | `^1.1.3` | devDependencies |
| `@radix-ui/react-radio-group` | `^1.2.4` | devDependencies |
| `@radix-ui/react-scroll-area` | `^1.2.4` | devDependencies |
| `@radix-ui/react-select` | `^2.1.7` | devDependencies |
| `@radix-ui/react-separator` | `^1.1.3` | devDependencies |
| `@radix-ui/react-slider` | `^1.2.4` | devDependencies |
| `@radix-ui/react-slot` | `^1.2.0` | devDependencies |
| `@radix-ui/react-switch` | `^1.1.4` | devDependencies |
| `@radix-ui/react-tabs` | `^1.1.4` | devDependencies |
| `@radix-ui/react-toast` | `^1.2.7` | devDependencies |
| `@radix-ui/react-toggle` | `^1.1.3` | devDependencies |
| `@radix-ui/react-toggle-group` | `^1.1.3` | devDependencies |
| `@radix-ui/react-tooltip` | `^1.2.0` | devDependencies |
| `@replit/vite-plugin-cartographer` | `catalog:` | devDependencies |
| `@replit/vite-plugin-dev-banner` | `catalog:` | devDependencies |
| `@replit/vite-plugin-runtime-error-modal` | `catalog:` | devDependencies |
| `@tailwindcss/typography` | `^0.5.15` | devDependencies |
| `@tailwindcss/vite` | `catalog:` | devDependencies |
| `@tanstack/react-query` | `catalog:` | devDependencies |
| `@types/node` | `catalog:` | devDependencies |
| `@types/react` | `catalog:` | devDependencies |
| `@types/react-dom` | `catalog:` | devDependencies |
| `@vitejs/plugin-react` | `catalog:` | devDependencies |
| `class-variance-authority` | `catalog:` | devDependencies |
| `clsx` | `catalog:` | devDependencies |
| `cmdk` | `^1.1.1` | devDependencies |
| `date-fns` | `^3.6.0` | devDependencies |
| `embla-carousel-react` | `^8.6.0` | devDependencies |
| `framer-motion` | `catalog:` | devDependencies |
| `input-otp` | `^1.4.2` | devDependencies |
| `lucide-react` | `catalog:` | devDependencies |
| `next-themes` | `^0.4.6` | devDependencies |
| `react` | `catalog:` | devDependencies |
| `react-day-picker` | `^9.11.1` | devDependencies |
| `react-dom` | `catalog:` | devDependencies |
| `react-hook-form` | `^7.55.0` | devDependencies |
| `react-icons` | `^5.4.0` | devDependencies |
| `react-resizable-panels` | `^2.1.7` | devDependencies |
| `recharts` | `^2.15.2` | devDependencies |
| `sonner` | `^2.0.7` | devDependencies |
| `tailwind-merge` | `catalog:` | devDependencies |
| `tailwindcss` | `catalog:` | devDependencies |
| `tw-animate-css` | `^1.4.0` | devDependencies |
| `vaul` | `^1.1.2` | devDependencies |
| `vite` | `catalog:` | devDependencies |
| `wouter` | `^3.3.5` | devDependencies |
| `zod` | `catalog:` | devDependencies |

### @workspace/api-client-react

| Dependency | Requested version | Manifest section |
| --- | --- | --- |
| `@tanstack/react-query` | `catalog:` | dependencies |

### @workspace/api-spec

| Dependency | Requested version | Manifest section |
| --- | --- | --- |
| `orval` | `^8.9.1` | devDependencies |

### @workspace/api-zod

| Dependency | Requested version | Manifest section |
| --- | --- | --- |
| `zod` | `catalog:` | dependencies |

### @workspace/db

| Dependency | Requested version | Manifest section |
| --- | --- | --- |
| `drizzle-orm` | `catalog:` | dependencies |
| `drizzle-zod` | `^0.8.3` | dependencies |
| `pg` | `^8.20.0` | dependencies |
| `zod` | `catalog:` | dependencies |
| `@types/node` | `catalog:` | devDependencies |
| `@types/pg` | `^8.20.0` | devDependencies |
| `drizzle-kit` | `^0.31.10` | devDependencies |

### @workspace/scripts

| Dependency | Requested version | Manifest section |
| --- | --- | --- |
| `@workspace/db` | `workspace:*` | dependencies |
| `bcryptjs` | `^3.0.3` | dependencies |
| `@types/node` | `catalog:` | devDependencies |
| `tsx` | `catalog:` | devDependencies |

