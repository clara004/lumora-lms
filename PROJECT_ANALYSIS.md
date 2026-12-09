# Lumora LMS Project Analysis

Updated: 2026-12-10

## Scope and sources

- Official HCI assignment brief: `HCI Projects.docx.pdf` (LMS requirements and general Angular requirements).
- Figma file: `E-Learning-LMS`, key `39VofpSN5NWP2tQcpSXZzH`.
- Repository baseline: `main`, commit `99d72bb`; the working tree contains the current student sign-in slice and its verification updates.
- Member 1 handover: core/auth/admin work report dated 2026-12-09.
- Supplied screenshots: student login, registration, pending approval, dashboard, catalog, courses, assignments, grades, profile; admin dashboard, user management, enrollment management.

Figma is a development input. Each feature will be implemented from its frame, mapped to the requirements, and completed as a UI/data/security/error-handling/test vertical slice. The Figma Starter plan rate limit prevented further asset exports after the first screen contexts; the remaining screen inventory and supplied screenshots are still used for planning. Request fresh Figma context/assets before implementing screens whose required visual assets were not returned.

## Architecture at baseline

- Angular 21 standalone components, TypeScript, SCSS, Angular Router and Reactive Forms.
- Firebase Authentication, Cloud Firestore, callable Cloud Functions v2, Hosting, and emulator configuration.
- Shared shell, navigation, page header, cards, empty state, and brand logo under `frontend/src/app/shared`.
- Auth/profile/admin services, guards, and role navigation under `frontend/src/app/core`.
- Routes exist for student, instructor, and admin workspaces. Most learning routes render an explicit `Coming Soon` component.
- Cloud Functions currently export health check and admin user mutations. No course, enrollment, submission, or grading callable exists.
- Firestore rules define partial course/material/assignment structures, but course creation, enrollment writes, submission writes, and grade writes are denied.

## Official requirements and implementation map

| ID | Requirement | Roles | Figma screens | Baseline |
|---|---|---|---|---|
| LMS-S1 | Student registration | Student | Login, Registration, Pending Approval | Implemented; form is less detailed than Figma |
| LMS-S2 | Access lectures, readings, multimedia course materials | Student | Dashboard, Catalog, My Courses, Course overview | Not implemented in UI/data flow |
| LMS-S3 | Submit assignments and assessments | Student | Assignments & Submission | Not implemented; submission writes denied |
| LMS-S4 | Track grades and course completion | Student | Dashboard, Grades & Progress | Not implemented |
| LMS-I1 | Instructor registration | Instructor | Instructor login/profile implied; dashboard screens | Not implemented; instructors are promoted by admin |
| LMS-I2 | Create/manage courses and materials | Instructor | My Courses, Course Overview | Not implemented; course creation denied |
| LMS-I3 | Create/administer assessments and grade submissions | Instructor | Assignment Management, Submissions & Grading | Partial rule scaffolding only; no UI or grade writes |
| LMS-I4 | Monitor student progress and engagement | Instructor | Student Progress & Performance | Not implemented |
| LMS-A1 | Manage accounts; approve and deactivate users | Admin | User Management & Approvals | Implemented via admin UI and callable functions |
| LMS-A2 | Add, edit, archive courses | Admin | Admin Course Management | Not implemented |
| LMS-A3 | Assign students to courses | Admin | Admin Enrollment Management | Not implemented; enrollment writes denied |
| HCI-G1 | UI prototype in Figma or Axure | All | All supplied frames | Figma prototype supplied |
| HCI-G2 | Reactive Forms and input validation | All | Login, Registration, Assignments, Profile, course forms | Partial; auth forms only |
| HCI-G3 | HTTP requests or Firebase | All | Data-backed screens | Firebase used for auth/profile/admin |
| HCI-G4 | At least five functional pages, acceptable UI/UX | All | All role screens | Partial; routes exist, most are placeholders |
| HCI-G5 | Organized component structure | All | Shared layouts/components | Foundation present |
| HCI-G6 | Data binding, directives, and pipes | All | All dynamic screens | Angular patterns present |
| HCI-G7 | Centralized services and dependency injection | All | All data-backed screens | Auth/profile/admin services present |
| HCI-G8 | App runs successfully for all required functionality | All | All | Needs full verification after features are implemented |
| HCI-G9 | Component library bonus | All | Shared UI | Not present (no Angular Material/PrimeNG dependency) |

## Figma screen inventory

| Figma frame | Role | Requirement coverage | Implementation state |
|---|---|---|---|
| Screen 1: Lumora Login (`3:76`) | Shared | HCI-G2; auth prerequisite | Figma-aligned sign-in UI and Firebase wiring implemented; verified by unit tests and production compilation |
| Screen 2: Student Registration (`3:162`) | Student | LMS-S1 | Existing working registration; missing institutional fields and agreement UI |
| Screen 3: Pending Approval (`3:2`) | Student | LMS-S1 | Existing approval flow; needs visual alignment and richer review details |
| Screen 4: Student Dashboard (`3:550`) | Student | LMS-S2/S4 | Generic account overview only |
| Screen 5: Course Catalog (`3:1049`) | Student | LMS-S2; enrollment discovery | Placeholder route |
| Screen 6: My Courses (`23:10341`) | Student | LMS-S2/S4 | Placeholder route |
| Screen 7: Assignments & Submission (`23:10820`) | Student | LMS-S3 | Placeholder route |
| Screen 8: Grades & Progress (`26:12543`) | Student | LMS-S4 | Placeholder route |
| Screen 9: My Profile & Account Settings (`23:9302`) | Student | Account management | No route/page |
| Screen 1: Instructor Dashboard (`11:1619`) | Instructor | LMS-I3/I4 | Generic overview only |
| Screen 2: Instructor My Courses (`14:2182`) | Instructor | LMS-I2 | Placeholder route |
| Screen 3: Instructor Course Overview (`15:3209`) | Instructor | LMS-I2/I3 | No page |
| Screen 4: Submissions & Grading (`18:3900`) | Instructor | LMS-I3 | Placeholder route |
| Screen 5: Assignment Management (`18:4510`) | Instructor | LMS-I3 | Placeholder route |
| Screen 6: Student Progress (`18:5007`) | Instructor | LMS-I4 | No page |
| Screen 1: Admin Dashboard (`20:6222`) | Admin | LMS-A1/A2/A3 | Generic overview only |
| Screen 2: Admin Course Management (`20:6800`) | Admin | LMS-A2 | Placeholder route |
| Screen 3: User Management & Approvals (`20:7490`) | Admin | LMS-A1 | Existing admin user page; visual/function coverage is partial |
| Screen 4: Enrollment Management (`21:8403`) | Admin | LMS-A3 | No page |

## Reusable visual system

Existing tokens in `frontend/src/styles.scss` already match core Figma colors: navy `#19365B`, secondary blue `#426B9A`, background `#F6F8FB`, text `#172B45`, muted text `#64748B`, border `#E2E8F0`, and Inter. Reuse `BrandLogoComponent`, `AuthShellComponent`, `DashboardShellComponent`, `SidebarNavComponent`, `TopNavbarComponent`, `PageHeaderComponent`, `SurfaceCardComponent`, and `EmptyStateComponent`. Extend shared components only where a Figma pattern is reusable; use feature-scoped SCSS for page-specific layout.

## First vertical slice: student sign-in

- Requirements: authentication prerequisite and HCI-G2 validation.
- Figma: Screen 1 `3:76`.
- Reuse: existing Angular reactive form, `AuthService`, `AuthFlowService`, `AuthShellComponent`, brand component, global color/type tokens, and account recovery route.
- Frontend implemented: centered card, institutional email, password visibility, remembered-session choice, reset-password action, error/loading states, disabled SSO presentation, footer, and mobile layout. Reused the brand logo and expanded the shared auth shell with a login variant.
- Backend/data/security: Firebase email/password sign-in sets local persistence when Remember Credentials is checked and session persistence when unchecked. Passwords are not stored by application code. Existing email verification, profile recovery, safe redirect, role-home, and account-status resolution remain in place. Password reset calls Firebase `sendPasswordResetEmail`; unknown/disabled-account errors return a generic response. SSO remains disabled because no institutional provider is configured.
- Dependency installation: frontend declares `npm@11.8.0`; verification used Node `v24.13.1` and npm `11.8.0`. Initial sandbox `npm ci` failed with an npm internal exit-handler error; offline retry identified uncached locked package `zod-to-json-schema@3.25.2`, while the sandbox network attempt logged `ENOTFOUND registry.npmjs.org`. Retrying `npm ci --no-audit --no-fund` with network access succeeded (`added 567 packages`). `package.json` and `package-lock.json` were not changed.
- Verification: full Angular suite passed: 14 test files, 72 tests. `npm run build` succeeded. The production bundle is 979.24 kB initial raw size and exceeds the configured 500 kB budget by 479.24 kB; this is a warning, not a compilation failure.
- Limits: password reset SDK invocation, response mapping, and UI states are unit-tested, but actual email delivery was not verified against Firebase Auth or an Auth emulator. Firebase CLI/emulator connection is not configured in this checkout. No browser end-to-end sign-in against a live Firebase project was run.

## Known gaps and discrepancies

- The prototype contains student, instructor, and admin screens beyond the previously supplied screenshots; IDs above are from the Figma page metadata.
- The current app's registration form asks for display name, email, password, confirmation only; Figma additionally shows student ID, account role, honor/acceptable-use confirmation, progress indicator, and university identity messaging.
- Handover says private Supabase file storage is used, but no Supabase SDK or storage integration is present in this checkout; the app only configures a Firebase bucket name.
- The Figma prototype includes enrollment requests from students while the official requirement assigns students to courses through administrators. The intended request-to-approval flow must preserve both: student request UI and admin decision/assignment.
- No live deployment or production e2e evidence is available from the repository. Handover test totals are not independently re-run yet.

## Recommended delivery sequence

1. Student registration (Figma Screen 2, `3:162`), followed by Pending Approval (Screen 3, `3:2`) alignment.
2. Shared design tokens/shell refinements driven by all role screens.
3. Student course catalog and enrollment request workflow (course schema, query, callable request, rules, loading/error/empty states).
4. Admin course management and enrollment decisions.
5. Student My Courses and course materials; instructor course management and overview.
6. Assignment authoring, submission upload, instructor grading, and grade publication.
7. Student/instructor progress dashboards and student profile/settings.
8. Full responsive review, security/rules tests, end-to-end flows, production setup and deployment verification.
