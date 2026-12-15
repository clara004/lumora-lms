# Lumora LMS — Master Work Log & Project Status

**Updated:** 15 December 2026
**Repository:** `C:\Users\maros\.antigravity\lumora-lms`
**Firebase project:** `lumora-lms-c60f8`  
**Original deployment plan:** Spark; suspend/restore/instructor-promotion currently call Cloud Functions, and their deployment is unverified.

This work log combines the original 11 December baseline with subsequent dated task records. The opening baseline and roadmap below are historical; the later Task 1–5 entries are the current implementation and verification record. In particular, the historical Storage limitation is superseded by the Task 5 entry, which records emulator-tested Storage integration and unverified production availability.

## Historical baseline — 11 December 2026

- Student registration/authentication and the first-pass Student LMS area are implemented in the Angular frontend with Firebase Authentication and Firestore.
- Student approval and rejection are now direct Firestore profile updates protected by Firestore rules. These two actions do not need Cloud Functions.
- Cloud Functions source remains in `functions/`. Suspend, restore, and instructor-promotion still use callable Functions and require a deployed Functions backend; they are not Spark-compatible as currently wired.
- No Firebase deployment, Git commit, or push was performed.
- The Explore Courses page was visually rebuilt toward the supplied Figma frame. Its route was already inside the authenticated dashboard shell; its component-scoped styles did not cover the controls/cards/grid, which caused the unstyled appearance. The Figma target was reviewed, but a final authenticated local-browser screenshot comparison was not performed.

## Work completed

### Authentication, registration, and account review

- Registration captures applicant name, university email, applicant institutional/student ID, password and confirmation, and policy acknowledgement. Role is fixed to student.
- Registration information is kept in a restricted draft until email verification, then transferred to a pending student profile. Applicant ID remains separate from the admin-assigned `studentNumber`.
- Email verification, account recovery/password-reset flow, pending-account behavior, shared authentication shell, and role-based redirects were updated. Actual live email delivery remains unverified.
- Admin review displays the applicant ID and requires explicit administrator confirmation before approval. This records the administrator’s attestation; it is not automated verification against university records.
- Registration rules prevent users from setting privileged profile data. New profiles must use `role: "student"` and `status: "pending"`.
- Selected Angular routes were lazy-loaded; frontend/backend/rules tests were expanded.

### Spark-compatible approve/reject flow

The old `approveStudent` callable required a pending student, required explicit institutional-ID review when an ID was present, allocated a sequential `studentNumber` with a Firestore transaction/counter, updated approval and institutional-ID review fields plus `updatedAt`, and created an admin audit-log record. `rejectStudent` required a pending student, updated status/time, and created an audit-log record with the reason.

The frontend now performs these updates directly in Firestore. Approval allocates the student number transactionally and writes the profile status, review metadata (`reviewedAt`, `reviewedBy`), institutional-ID review metadata, and `updatedAt`. Rejection writes `status`, review metadata, `updatedAt`, and an optional `rejectionReason`. Firestore rules constrain the admin writes. The admin profile must have `role: "admin"` and `status: "approved"`; authorization reads role/status from Firestore user documents, not custom claims.

Neither old callable sent email, set Auth custom claims, or deleted Auth users. The old admin audit-log side effect is not recreated: current rules do not allow a safe client write to that audit collection. If a durable audit trail is required, it needs a separately designed Spark-compatible solution or a trusted backend.

### Student learning pages and data flows

- **Dashboard:** enrolled courses, progress, upcoming work, grade summary, recent activity, and loading/error/empty states.
- **Explore Courses/catalog and details:** published course discovery, search/category filters, course detail, and enrollment requests/status.
- **My Courses:** enrolled course cards/material access and pending enrollment requests.
- **Assignments:** list/filter/details, draft notes, deadline checks, submission metadata, and attachment state.
- **Grades & Progress:** published grades, progress summaries, printable transcript.
- **My Profile:** editable display name, read-only role/student identity fields, password-reset link, and saved notification preferences.
- Shared student shell: sidebar, global search, notification navigation, theme toggle, and user menu.

Explore Courses now includes search/sort/category controls, grid/list toggles, responsive three-column cards, course imagery, code/rating row, title/instructor/credits, truncated description, status, optional progress/capacity indicators, action buttons, the “Need Guidance with Electives?” promo, and pagination. Student navigation labels match the design. The existing shell route did not need changing.

### Firestore data and security

Rules and client data paths support:

- Restricted registration drafts and protected user profile fields.
- Admin-only constrained approval/rejection updates and access to the student-number counter.
- Student-owned enrollment request creation/cancellation for eligible published courses. Students cannot create enrollment records directly.
- Student-owned assignment submissions while approved and actively enrolled, for published assignments before deadline, with constrained fields and attachment metadata.
- Student-owned notification preferences with only allowed fields.
- Published-grade reads for students and instructor/admin grade writes.

Sample course, enrollment, assignment, submission, and grade document shapes are documented in `docs/student-sample-data.md`.

### Explore Courses optional fields

Missing values are omitted safely; invalid numeric values are not rendered as `NaN`, and absent fields do not render as `undefined`.

| Optional course field | Type | Use |
|---|---|---|
| `rating` | `number` | Course rating display |
| `reviewCount` | `number` | Rating review count |
| `seatsAvailable` | `number` | Open enrollment capacity |
| `capacity` | `number` | Total capacity for capacity bar |
| `prerequisites` | `string[]` | Prerequisite display/eligibility |
| `prerequisitesMet` | `boolean` | Prerequisite-required state |
| `progress` | `number` (normalized to nullable when absent) | Enrolled-course progress |

### Student image assets

**Folder:** `frontend/public/assets/student/`  
**Absolute path:** `E:\hci\lumora-lms\frontend\public\assets\student\`  
Angular copies `public/**/*` to the site root, so use `/assets/student/<filename>` as a course `imageUrl`.

| File | Size (bytes) | `imageUrl` |
|---|---:|---|
| `catalog-cs201.png` | 40,742 | `/assets/student/catalog-cs201.png` |
| `catalog-cs304.png` | 39,668 | `/assets/student/catalog-cs304.png` |
| `catalog-cs310.png` | 38,042 | `/assets/student/catalog-cs310.png` |
| `catalog-cs350.png` | 45,341 | `/assets/student/catalog-cs350.png` |
| `catalog-cs420.png` | 30,489 | `/assets/student/catalog-cs420.png` |
| `dashboard-algorithms.png` | 46,847 | `/assets/student/dashboard-algorithms.png` |
| `dashboard-database.png` | 56,225 | `/assets/student/dashboard-database.png` |
| `dashboard-hci.png` | 42,789 | `/assets/student/dashboard-hci.png` |
| `lumora-mark.png` | 969,982 | `/assets/student/lumora-mark.png` |
| `my-courses-cs201.png` | 45,768 | `/assets/student/my-courses-cs201.png` |
| `my-courses-cs310.png` | 44,224 | `/assets/student/my-courses-cs310.png` |
| `my-courses-cs350.png` | 54,383 | `/assets/student/my-courses-cs350.png` |
| `my-courses-cs412.png` | 55,971 | `/assets/student/my-courses-cs412.png` |
| `profile.png` | 1,457 | `/assets/student/profile.png` |

Explore Courses image mapping: CS304 HCI → `catalog-cs304.png`; CS201 Data Structures & Algorithms → `catalog-cs201.png`; CS310 Database Systems & Cloud Architecture → `catalog-cs310.png`; CS350 Modern Software Engineering & DevOps → `catalog-cs350.png`; CS420 Machine Learning & Neural Foundations → `catalog-cs420.png`. All five are present. Unknown courses without an image URL show an unavailable-image state rather than a misleading image.

## Historical baseline verification — 11 December 2026

The latest verification in the work summary occurred after the Explore Courses visual changes:

- `npm --prefix frontend run build` — passed. Initial bundle 881.38 kB versus the 500 kB warning budget; existing registration (4.63 kB) and dashboard (4.10 kB) style budget warnings remain.
- Focused Angular specs — 6 files, 20 tests passed. The full Angular suite was not rerun after the final visual repair.
- Earlier broader pass: Angular 95 tests passed; Functions lint/build passed and 17 Functions tests passed; Firestore Emulator rules suite passed 111 tests, 0 failures.
- `git diff --check` passed in the broader pass. No Firestore rules tests were rerun after the final visual-only change because rules were not changed in that repair.
- Functions declare Node 22; the local environment used Node 24.13.1. Firestore test dependency installation reported four high-severity npm audit findings for separate review.

These are local checks, not proof of production deployment, live email delivery, or complete browser end-to-end acceptance.

## Historical roadmap snapshot — 11 December 2026

1. **Storage:** `StudentStorageAdapter` has no configured provider. Firestore draft/submission metadata works, but binary assignment uploads and course-material downloads do not. A new file-based submission cannot be completed until storage is selected and integrated.
2. **Enrollment decisions:** students can request/cancel enrollment, but the admin/instructor approval, capacity, prerequisite, and roster workflow remains incomplete.
3. **Instructor workflows:** assigned courses, course/material management, assignment authoring, submission review, grading/publication, and student progress.
4. **Admin workflows:** course management, enrollment management, broader user lifecycle/roles, and reporting. Suspend/restore/promotion currently still depend on callable Functions.
5. **Acceptance and platform:** validate staging/production configuration, deploy rules, manually test Student/Instructor/Admin journeys, verify live email delivery, and run agreed end-to-end acceptance.
6. **Policy decisions:** confirm authoritative university email domain and institutional-ID format/uniqueness, who verifies IDs, required scope/roles, storage provider, deployment target, and acceptance criteria with the college.
7. **Polish:** review bundle size warnings, responsive behavior, keyboard accessibility, and accessible loading/error/status announcements.

Do not treat the roadmap as college-approved scope until the college confirms required features and priorities.

## Deployment commands

Firestore rules have only been tested locally and were not deployed. When ready, from the repository root run:

```bash
firebase deploy --only firestore
```

Do not deploy Cloud Functions for approve/reject. Suspend, restore, and promotion remain callable and would need separate backend deployment or redesign; no Functions deployment is part of the current Spark-compatible work.

## Administrator course assignment workflow (2026-12-14)

Implemented the required administrator-to-student course assignment path using the existing `/courses/{courseId}/enrollments/{studentUid}` model. The admin User Management page now lists approved students and published courses, creates assignments, and displays each course's enrollment roster and status. Assignment uses a transaction, rejects malformed IDs and duplicate active enrollment, and reactivates an existing inactive enrollment at its canonical document path. The student My Courses query continues to expose active enrollments only; course material access remains gated by an active enrollment. Enrollment requests remain separate and do not grant access. Instructors retain roster reads only for their own courses.

Firestore rules now allow only an approved administrator to create or reactivate a valid active enrollment for an approved student and published course. They validate the canonical student document ID, student/course relationship, assignment actor, field types, and timestamps. Students cannot create or modify active enrollments; instructors cannot write enrollments; enrollment deletion remains denied. Pending and rejected requests do not satisfy the active-enrollment material rule.

Verification performed locally:

- Firestore Emulator rules suite: 117 tests passed, 0 failed, including admin assignment, duplicate/reassignment denial, self-assignment denial, unauthorized-role denial, pending/rejected request access denial, material access for an assigned student, and instructor own-course roster access.
- Focused Angular unit specs: 3 files, 18 tests passed (admin service, admin page, student learning service).
- `npm run build`: passed. Existing initial bundle and component style budget warnings remain.
- `git diff --check`: passed.
- Full Angular suite is not verified. `npm test -- --watch=false --reporter=dot` is rejected because Angular's `ng test` does not accept `--reporter`. A direct `npx vitest run` invocation bypasses the configured Angular test setup and fails before executing tests (`describe is not defined` and JIT compiler unavailable). No full-suite pass is claimed.
- Rules were tested in the local emulator only and were not deployed to Firebase.

Files changed for this workflow: `firestore.rules`, `firestore-tests/firestore.test.js`, `frontend/src/app/core/services/admin-users.service.ts` and its spec, `frontend/src/app/core/services/student-learning.service.spec.ts`, and the admin users page component, template, and spec. This progress entry records the implementation and verification.

Next highest-priority HCI requirement: complete administrator course lifecycle management (add, edit, archive), then continue instructor course/material/assessment authoring and grading workflows. Production storage configuration and deployment acceptance remain separate blockers for binary course materials.

## Administrator course lifecycle (2026-12-14)

Added a protected `/admin/courses` management page using the existing Firestore `courses` collection and the course lifecycle conventions present in Clara's read-only instructor branch (`draft`, `published`, `archived`). The page lists and filters courses by text and status, shows the lifecycle counts, and provides reactive create/edit forms with required title, code, description, credits, and capacity validation. Administrators can publish or keep a course as a draft, edit its course fields, and archive it. Archived courses are terminal in this UI and cannot be edited or republished.

The new admin course service persists records directly through the Firebase client SDK. Creation records the course ID, creator, and server timestamps; editing updates course fields only, preserving instructor IDs and all enrollment, material, assignment, submission, and grade subcollections. Archiving updates the course status and timestamp only. No course or nested record is deleted. The admin course route now loads this page. Clara's branch was inspected read-only; its instructor course model and status conventions informed the schema, but no branch content was merged.

Firestore rules allow only an approved admin to create a valid course or update course lifecycle/details fields. The rules validate allowed create fields, core field types and limits, the course document ID, creator/timestamps, status, and any instructor relationship; immutable course identity, creator, creation time, and instructor IDs cannot be changed by admin edits. Archived status cannot be reversed. Course deletion remains denied. Student course discovery and enrollment requests already require `status == 'published'`; the Task 1 admin assignment rules also require a published course. The existing limited instructor-owned title/description update rule remains intact. This page does not yet assign instructors to newly created courses; the create workflow initializes an empty `instructorIds` list.

Verification:

- Angular route, admin course service, and admin course page specs: **12 tests passed across 3 files**.
- Full Angular suite: **114 tests passed across 20 files** (`npm test -- --watch=false`, with `CI=true`). The test runner printed its pass summary but kept its process open; it was then interrupted.
- Firestore Emulator suite: **124 passed, 0 failed** (`npm test -- --test-reporter=dot`, exit code 0), including course create/edit/archive security, admin hard-delete denial, archived enrollment denial, historical record retention, and the existing Task 1 enrollment cases.
- Production Angular build: completed bundle generation to `frontend/dist/frontend`; process printed output location and bundle warnings but remained open, so its exit code was not confirmed. Initial bundle is 881.51 kB (381.51 kB above the 500 kB warning budget); existing dashboard styles are 4.10 kB (98 B over budget) and registration styles 4.63 kB (627 B over budget).
- `git diff --check`: passed.
- No rules deployment, Git commit, or push was performed.

Remaining administrator work includes instructor assignment/management and account deactivation/deletion lifecycle. The next highest-priority HCI requirement is the instructor course workflow: instructor course creation and ownership, course materials and assessments, grading submissions, and student progress/engagement monitoring. Configured storage remains necessary for actual binary course materials.

## Instructor course ownership and management (2026-12-14)

Extended the existing admin course form to list instructor accounts and assign approved instructors on course create/edit. The rules validate each assigned ID against an approved instructor profile; instructors cannot change `instructorIds`. Assigned instructors can query and open only courses containing their UID, create courses with themselves as the initial instructor, and edit course details while the rules keep creator, creation timestamp, and instructor assignment immutable. Instructor course archive actions are unavailable; only administrators can archive. The instructor dashboard and course workspace now have routes, sidebar links, detail tabs, and active enrollment rosters. Roster display uses the enrollment snapshot instead of reading student profile documents.

Added an instructor materials page for metadata and secure HTTPS resource URLs. The student course page exposes those resources through the existing active-enrollment-gated course material workflow. Binary upload is not implemented: although the Firebase project config includes a storage bucket name, the app has no Firebase Storage provider or storage rules configured. UI copy now states this limitation and treats material URLs as the supported resource path.

Clara's `origin/test-instructor` branch was inspected read-only. Its instructor workspace service, dashboard, course, material, assignment, and grading pages/styles informed the selective implementation; no merge or branch change was made. The registration page remains student-only. Instructor accounts must be approved/promoted using the existing admin/Functions pathway; self-service instructor registration is not implemented by this task.

Verification performed:

- Focused Angular tests: **3 files and 8 tests passed** (instructor workspace service, instructor dashboard, and route specs). The Angular/Vitest process remained open after printing its passing summary, so a final process exit code was not collected.
- Firestore rules suite: **not verified**. The first run exited with code 1 because the local emulator could not be reached at `127.0.0.1:8080` (`ETIMEDOUT`). A subsequent local-emulator run did not return a result before this update. No rules deployment was attempted.
- Production build: Angular bundle generation completed and output went to `frontend/dist/frontend`; the process did not exit after printing completion, so the build exit code was not collected. Warnings: initial bundle 891.06 kB (391.06 kB over the 500 kB budget), registration component styles 4.63 kB (627 B over), and student dashboard styles 4.10 kB (98 B over).
- `git diff --check`: passed.
- No commit or push was made.

Changed for instructor ownership/management: `firestore.rules`, `firestore-tests/firestore.test.js`, `frontend/src/app/app.routes.ts` and its spec, `frontend/src/app/core/navigation/role-navigation.ts`, `frontend/angular.json`, `frontend/src/app/core/services/admin-courses.service.ts` and its spec, the admin courses page and styles, the instructor feature pages/templates, `frontend/src/app/core/services/instructor-workspace.service.ts` and its spec, `frontend/src/styles/instructor-workspace.scss`, and this document. Earlier Task 1/2 changes remain preserved.

Remaining blockers: Firestore emulator verification did not complete; actual binary material uploads require configuring Firebase Storage and rules; instructor self-registration is not available. The next highest-priority HCI requirement is completing and verifying assessment administration, grading, and student progress/engagement monitoring end to end.

## Task 4 — Assessments, submissions, grading, and progress (2026-12-15)

Completed the assessment workflow alongside the existing instructor assignment workflow. Instructor assessment authoring stores prompts and options in the course assessment document and keeps correct answers in `/courses/{courseId}/assessments/{assessmentId}/answerKeys/current`. Student reads only return published or closed assessments for active enrollments; student-readable assessment questions reject any `correctAnswer` field. The instructor service loads the separate key for authoring and grading. Assessment rules validate question schema, unique question IDs, total points, and response values.

The student Assignments page now loads published assignments and assessments for the student's active courses, saves assessment drafts, and submits answers. Firestore checks the student's identity and active enrollment, published assessment state and deadline, exact question/answer relationships, and prevents edits after submission. Assignment file submission retains its existing Storage dependency. Assessment answers are represented as a map in Firestore and rendered for instructor grading. Student dashboard and Grades & Progress views now calculate course completion, submitted activity counts, and grade averages from stored activity/submission/published-grade records instead of relying on course-level progress fields.

Instructor grading now handles both assessment and assignment submissions. Grade writes validate the activity, active enrollment, approved student, submitted record, and score limit. Instructors can save draft grades or publish grades; students can read only published grades. Grade revisions are immutable and now validate the same student, enrollment, activity, and submission relationships. Instructor course progress combines active rosters with stored submissions and published grades to report completion and grade summaries. Instructor-only progress notes are restricted to active students in courses the caller manages.

Rules verification also exposed a Firestore expression-budget issue in the existing assignment attachment validator. The validator was simplified while retaining exact storage-path binding, allowed file types, size limits, and five-file support. This restored clean denials and retained valid attachment behavior in the emulator suite.

Verification performed on 2026-12-15:

- Firestore Emulator rules suite: **132 tests passed**, exit code **0**. The full suite covers assessment publication/read access, answer-key denial to students, assessment response validation, instructor grading and grade visibility, student/instructor role restrictions, active enrollment relationships, progress notes, and existing enrollment/course workflows.
- Focused Angular specs: **13 tests passed across 3 files**, exit code **0**, including stored-record progress calculations and handling of unreadable draft grades.
- Full Angular suite: **124 tests passed across 23 files**, exit code **0**. Three outdated expectations were corrected: enrollment fixture display name, intentional instructor assignment editing, and the instructor Course Materials navigation link.
- Production Angular build: exit code **0**. Existing warnings remain: initial bundle 891.06 kB exceeds the 500 kB warning budget by 391.06 kB; student dashboard styles exceed the 4 kB warning budget by 98 B; registration styles exceed it by 627 B.
- `git diff --check`: exit code **0**.
- Rules were exercised in the local emulator only; no deployment, commit, or push was made.

Remaining limitations: binary uploads for assignment submissions and course materials still need Firebase Storage configuration and rules. Assessment authoring is currently capped at three questions and four multiple-choice options by the rules schema. Legacy assessment documents that embed `correctAnswer` in the public question object are denied to students until migrated to the separate answer-key collection.

Relevant Task 4 files: `firestore.rules`, `firestore-tests/firestore.test.js`, `frontend/src/app/core/services/instructor-workspace.service.ts` and its spec, `frontend/src/app/core/services/student-learning.service.ts` and its spec, the student assignments component and spec, student dashboard and Grades & Progress components, and instructor grading/dashboard/course progress components. Existing Task 1, Task 2, and Task 3A changes remain in the same working tree.

## Task 5 — Firebase Storage integration (2026-12-15)

Added an AngularFire Storage provider using the existing `lumora-lms-c60f8` project configuration and connected the Storage Emulator at port 9199 for emulator builds. The repository’s environment files contain `lumora-lms-c60f8.firebasestorage.app` as the intended bucket. The Firebase CLI was not authenticated (`projects:list` reported that Firebase login is required), so I could not verify whether the project bucket is enabled or perform a real production upload/download. All behavior below is verified against the local emulators only.

The existing student storage adapter now uploads assignment files to `courses/{courseId}/assignments/{assignmentId}/submissions/{studentUid}/{fileId}` and returns metadata for the existing Firestore submission record. Students can download their saved attachments through authenticated Storage SDK reads. The instructor materials page retains HTTPS resources and now supports attaching, viewing/downloading, and removing files for materials the instructor created. Instructor grading includes authenticated attachment downloads. Files are limited client-side and in Storage rules to 25 MiB and the configured PDF, ZIP, Office, text/CSV, PNG, and JPEG MIME types. Binary data stays in Storage; only file metadata and Storage paths are written to Firestore.

Storage rules check verified authentication, approved profile role, assigned instructor or active student enrollment, exact course-scoped paths, material publication, submission ownership, assignment publication/deadline, object metadata, MIME type, and size. Upload overwrite is denied. Reads require the referenced Firestore material/submission record and matching attachment metadata; student access to materials requires an active enrollment and published material, and student submission reads are owner-only. Firestore rules now validate material attachment metadata and student-specific submission paths, and constrain material attachment list changes to the material creator. Existing assignment attachment schema and HTTPS links remain supported.

Verification performed locally on 2026-12-15:

- Firestore + Storage Emulator suite: **137 tests passed, 0 failed; command exit code 0**. This includes the full existing enrollment, course lifecycle, assessment, grading, and progress rules suite plus Storage authorization and MIME/size tests. No deployed Firebase behavior was exercised.
- Full Angular suite: an earlier run printed **124 tests passed across 23 files**, but remained open and was interrupted (exit code **1**). The final rerun printed **120 passed and 4 failed** in the AdminCoursesService spec, then remained open and was interrupted (exit code **1**). That spec passes alone (4/4; exit code **0**). Focused student assignment/course specs printed **4/4 passed**, but remained open and were interrupted (exit code **1**). Thus the latest full Angular suite is **not green**; the four dependency-injection failures were isolated to the AdminCoursesService spec under the full suite, since its focused run passes.
- Production Angular build: Angular printed “Application bundle generation complete” and output location `frontend/dist/frontend`. Captured bundle size was **914.16 kB** (414.16 kB above the 500 kB warning budget); existing student dashboard styles were 98 B over budget and registration styles 627 B over budget. The process remained open after build completion and was interrupted; captured command exit code **1**, so a clean build process exit is not verified.
- `git diff --check`: exit code **0**. No commit or push was performed.

Manual Firebase actions remain: sign in to the Firebase CLI or Console for project `lumora-lms-c60f8`; confirm/create its Storage bucket and choose the required bucket region; ensure the deployed app origin is permitted for browser downloads (CORS configuration may be needed); then deploy `storage.rules` with `firebase deploy --only storage`. No deployment was attempted. Do not claim production uploads/downloads are available until a real upload and authorized download have been verified against the deployed bucket.

Remaining HCI requirements include confirming/deploying production Storage, exercising real student/instructor upload and download journeys, and the previously documented enrollment decision/capacity/prerequisite workflow, account lifecycle/reporting, instructor engagement monitoring, and staging/production acceptance. No commit or push was made.
