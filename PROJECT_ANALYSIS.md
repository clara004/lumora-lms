# Project analysis — current status

# Current implementation status — 10 December 2026

> This status update supersedes older progress counts and implementation notes elsewhere in this document. Historical analysis and the broader LMS roadmap below are retained for context.

## Completed in the current development pass

- Student registration now captures full name, university email, applicant institutional/student ID, fixed student role, password confirmation/strength feedback, and policy acknowledgement.
- Registration data is saved as a restricted draft before email verification and transferred into a pending student profile after verification. Applicant institutional ID remains separate from the system-assigned `studentNumber`.
- Email verification, account recovery, pending-account behavior, and shared authentication/dashboard shell flows were updated and covered by tests.
- Admin student review displays the submitted institutional ID. Approval requires explicit review confirmation in the UI and is independently enforced by the Cloud Functions backend.
- Firestore rules restrict registration-draft access and prevent applicants from setting privileged profile fields.
- Selected Angular routes use lazy loading to reduce the initial bundle.
- Angular, Cloud Functions, and Firestore security-rules tests were expanded.

## Latest verification results

| Check | Result |
|---|---:|
| Angular unit tests | 92 passed |
| Angular production build | Passed |
| Cloud Functions tests | 17 passed |
| Cloud Functions build | Passed |
| Cloud Functions lint | Passed |
| Firestore Emulator rules tests | 101 passed, 0 failed |
| `git diff --check` | Passed; line-ending warnings only |

The Angular build reports non-blocking budget warnings: initial bundle 858.26 kB against a 500 kB warning budget, and registration SCSS 4.63 kB against a 4 kB warning budget. These warnings were not hidden by increasing budgets. Cloud Functions declare Node 22; the local environment used Node 24.13.1. Firestore test dependency installation reported 4 high-severity npm audit findings; review these separately and do not apply automatic fixes without assessing dependency changes.

## Verification boundaries

- Firestore rules were tested against the local emulator, not deployed production rules.
- Live Firebase email delivery, production deployment, and a complete browser end-to-end journey have not been confirmed.
- Admin confirmation records the administrator's attestation that the ID was checked against university records; it does not independently verify the ID with the university.
- The current source changes must be reviewed in Git before committing.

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
| Screen 2: Student Registration (`3:162`) | Student | LMS-S1 | Existing registration flow; Figma field/control alignment and identity data handling remain unresolved |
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

## Student registration design and data-model review

- Figma Screen 2 visibly includes full name, university email, student ID, a fixed student/degrees-seeking role, password and confirmation, password-strength feedback, and an honor-code/acceptable-use/identity attestation checkbox. The role is descriptive, not a user-selectable role.
- Current Auth flow creates a Firebase account and sends verification email; it intentionally delays the Firestore student profile until email is verified. The profile schema and `/users/{uid}` create rule require `role: student`, `status: pending`, and `studentNumber: null`. The trusted admin approval function assigns `studentNumber` later.
- Conflict: the Figma student ID is applicant-supplied, while `studentNumber` is reserved for a backend-assigned number after approval. There is no separate institutional ID field, policy for its format/uniqueness, or unverified registration-draft collection. Adding the ID to the current profile would require a schema and rules change and cannot be done safely by treating it as `studentNumber`.
- Recommended resolution before implementation: keep `studentNumber` administrator-assigned; treat the Figma ID as a separate applicant-claimed institutional ID, clearly marked for registrar review (not automatically verified); persist it in an owner-restricted registration draft until email verification, then copy it into the pending profile. Add no campus-domain or ID-format validation beyond required/non-empty and a conservative maximum until an official rule is provided. This needs explicit agreement because it adds a field and a new protected Firestore write path.
- The Figma MCP could not return frame metadata or a fresh screenshot because this file has reached its Starter-plan call limit. The supplied Screen 2 screenshot is available and was used for the visual inventory. The referenced local requirements PDF is not present at its supplied path in this workspace, so the handover, project docs, rules, and screenshot are the available evidence for this conflict review.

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
