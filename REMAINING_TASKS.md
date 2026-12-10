# Remaining tasks — current status

# Current task status — 10 December 2026

> This update supersedes older status labels and test counts below. The existing roadmap is intentionally retained; items not explicitly marked complete remain open and should be confirmed against college requirements.

## Completed in the current pass

- [x] Inspect the existing workspace and preserve existing changes.
- [x] Update student registration, authentication shell, email verification, and account recovery flows.
- [x] Enforce administrator institutional-ID review in both the UI and backend approval handler.
- [x] Expand Angular, Cloud Functions, and Firestore security-rules tests.
- [x] Run frontend/backend tests, builds, lint, Firestore Emulator rules tests, and diff checks.
- [ ] Finish documentation review, college handover, and Git publication.

## Latest test results

- Angular: 92 tests passed; production build passed.
- Cloud Functions: 17 tests passed; build and lint passed.
- Firestore rules: 101 tests passed, 0 failed, using the local emulator.
- Angular build warnings remain: initial bundle 858.26 kB versus 500 kB warning budget; registration SCSS 4.63 kB versus 4 kB warning budget.
- Functions declare Node 22; the local environment used Node 24.13.1.
- Firestore test dependency installation reported 4 high-severity npm audit findings. Review separately; do not apply automatic fixes without assessment.

## Important implementation notes

- Applicant institutional ID is distinct from the system-assigned `studentNumber`.
- Admin confirmation records the administrator's attestation; it is not automated university verification.
- Firestore rules were tested locally, not deployed to production.
- Live Firebase email delivery and full browser end-to-end testing have not been confirmed.

## Remaining work — confirm priorities with the college

The broader LMS roadmap remains open unless already implemented elsewhere in the repository. Confirm scope and priority with the college before starting:

- [ ] Student course discovery/details, enrollment, learning materials, assignments, submissions, progress, and grades.
- [ ] Instructor assigned-course management, materials, assignment creation, submission review, grading, and progress tracking.
- [ ] Admin course and enrollment management, user lifecycle/roles, and reporting beyond the current student approval flow.
- [ ] Confirm the storage provider and reconcile any Supabase references with the current Firebase implementation.
- [ ] Validate environment configuration, deployment setup, and production security rules.
- [ ] Perform manual browser acceptance testing with Student, Instructor, and Admin accounts.
- [ ] Verify real email verification and password-reset delivery using approved test accounts.
- [ ] Run end-to-end tests against the agreed staging environment.

Do not treat this list as final college-approved scope. Obtain confirmation of required roles, screens, workflows, integrations, and acceptance criteria.

# Lumora LMS Remaining Tasks

Updated: 2026-12-10

Work is delivered in Figma-first vertical slices. A feature is complete only when its UI, validation, data flow, security, loading/error handling, and tests are complete. See [PROJECT_ANALYSIS.md](PROJECT_ANALYSIS.md) for the requirements and screen map.

## First slice status

- [x] **Student sign-in UI and behavior (Figma Screen 1, `3:76`)** — Figma-aligned layout; Firebase email/password; local persistence when remembered and session persistence otherwise; password reset action with generic account-safe response; existing verified-email, profile recovery, role/status, and redirect behavior retained. Passwords are not stored. SSO remains disabled because no institutional provider is configured.
- [x] **Sign-in verification** — `npm ci --no-audit --no-fund` succeeded after retrying with network access; no dependency manifests changed. Full Angular suite: 14 files and 72 tests passed. Production build succeeded with a 979.24 kB initial bundle against a 500 kB budget (479.24 kB warning).
- [ ] Verify actual password reset email delivery using a configured Firebase Auth emulator or approved test project; current tests verify SDK call wiring and response handling only.

## Student Registration (Figma Screen 2, `3:162`) — in progress, implementation pending data decision

- [ ] Resolve the Figma student ID versus the admin-assigned `studentNumber` conflict. Recommended: preserve `studentNumber` assignment at approval and add a separate applicant-claimed institutional ID, stored in an owner-restricted draft until email verification and shown as unverified for registrar review. Confirm this schema/rules extension before implementation.
- [ ] Implement Figma registration fields and controls, validation, Firebase account creation, safe persistence through email verification, pending profile creation, error handling, and tests once the data decision is confirmed.
- [ ] Verify whether the university domain and student-ID format/uniqueness rules exist in an authoritative requirement; do not invent these checks.
- Figma context and screenshot tools are over the file's Starter-plan call limit. The supplied Screen 2 screenshot is available for implementation; no code changes have been made for registration in this task yet.

## In progress

- Registration is the active feature. Pending Approval has not been started.

## P0 — Learning data and permissions

- [ ] Agree on course, enrollment request, enrollment, material, assignment, submission, and grade document schemas.
- [ ] Implement admin/instructor course create, edit, archive backend operations; replace `allow create: if false` only with validated authorized writes.
- [ ] Implement student enrollment requests and admin assignment/approval workflow; secure enrollment writes and capacity/prerequisite checks.
- [ ] Select and integrate a private file-storage provider; resolve the handover's Supabase claim versus current Firebase-only configuration.
- [ ] Implement secure submission and grade write paths; replace current deny-only submission/grade write rules with tested authorization.

## P1 — Student vertical slices

- [ ] Registration (Screen 2, `3:162`): add Figma-aligned institutional identity fields and policy acknowledgment; validate against an agreed campus domain/ID rule.
- [ ] Pending approval (Screen 3, `3:2`): align registration summary and next steps with available profile data.
- [ ] Student dashboard (Screen 4, `3:550`): courses, milestones, due tasks, activity, and academic standing backed by real data.
- [ ] Course catalog (Screen 5, `3:1049`): search/filter/sort/pagination, course cards, enrollment status/request, prerequisite/capacity behavior, and empty/loading/error states.
- [ ] My Courses (Screen 6, `23:10341`): enrolled course progress, term filters, enrollment request status, course navigation.
- [ ] Assignments (Screen 7, `23:10820`): list/filter/detail, file upload, draft/save/submit, deadline enforcement, receipt/status.
- [ ] Grades & Progress (Screen 8, `26:12543`): grade breakdown, published feedback, course progress, transcript export if in scope.
- [ ] Student Profile (Screen 9, `23:9302`): account data, password update, notification preferences, and persistence.

## P1 — Instructor vertical slices

- [ ] Instructor dashboard (Screen 1, `11:1619`): assigned courses, due grading queue, upcoming schedule and recent activity.
- [ ] Instructor My Courses (Screen 2, `14:2182`): course listing/search/status and create/manage actions allowed by authorization.
- [ ] Course overview (Screen 3, `15:3209`): syllabus/materials/modules/assignments/students/grades tabs.
- [ ] Submissions & Grading (Screen 4, `18:3900`): submission queue, filters, rubric grading, feedback and publish flow.
- [ ] Assignment Management (Screen 5, `18:4510`): reactive create/edit form, attachments, due date, points, publish state.
- [ ] Student Progress (Screen 6, `18:5007`): course cohort metrics, student lookup, risk/progress metrics, export.
- [ ] Decide whether instructors register directly or are provisioned by admin promotion; current code supports promotion only.

## P1 — Admin vertical slices

- [ ] Admin dashboard (Screen 1, `20:6222`): platform/course/enrollment metrics and actionable queues.
- [ ] Course Management (Screen 2, `20:6800`): create/edit/archive, instructor assignment, status, capacity and syllabus.
- [ ] User Management (Screen 3, `20:7490`): retain existing admin functionality and align review/detail flow to Figma.
- [ ] Enrollment Management (Screen 4, `21:8403`): direct assignment, pending requests, capacity, roster and export.

## P2 — Shared polish and verification

- [ ] Responsive implementation for every supplied desktop/mobile design; test keyboard navigation and accessible status/error announcements.
- [ ] Verify local emulator wiring before account/data tests.
- [ ] Run focused component/service/rules tests for each subsequent slice, then all suites and production build.
- [ ] Run browser end-to-end checks across student, instructor, and admin roles.
- [ ] Review bundle warning, production config, secrets, hosting/rules/index deployment, and bootstrap procedure.
- [ ] Reconcile tests, live deployment, and storage claims in the Member 1 handover with actual evidence.
