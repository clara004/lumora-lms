# Lumora LMS — College Project Handover Report

**Prepared:** 15 December 2026

**Repository:** `C:\Users\maros\.antigravity\lumora-lms`

**Branch inspected:** `main`

**Firebase project configured in the repository:** `lumora-lms-c60f8`

> **Requirements source:** No original HCI assignment PDF was found in the repository inventory. The requirement mapping below is provisional and uses the official requirements transcribed in the project handover requests. The project team should check it against the college-supplied assignment PDF before final submission.

## 1. Project Overview

Lumora LMS is a role-based learning management system for students, instructors, and administrators. It provides course discovery and access, learning materials, assignments and assessments, grading, and progress views. It addresses the need to manage course delivery and student work through one authenticated application with role-specific permissions.

The target users are:

- **Students**, who discover courses, view courses assigned or enrolled, access published materials, submit assignment work and assessment answers, and review published grades and progress.
- **Instructors**, who create and manage their courses, course materials, assignments and assessments, review submissions, publish grades, and review course progress.
- **Administrators**, who review student registrations, manage courses, assign instructors, assign students to published courses, and review enrollment rosters.

The application is an Angular single-page application using Firebase Authentication and Firestore. Firebase Storage integration and rules are configured in source and verified against local emulators. Production Storage enablement, deployment, and a real bucket upload/download remain unverified.

## 2. Technology Stack and Architecture

### Stack found in project files

| Area | Technology and version evidence |
|---|---|
| Frontend | Angular; `frontend/package-lock.json` resolves `@angular/core` to **21.2.26** and Angular CLI to **21.2.32**. The generated `frontend/README.md` still says CLI **21.2.30**. |
| Language and styling | TypeScript **5.9.3** (lockfile), HTML templates, and SCSS. |
| Angular Firebase bindings | AngularFire **21.0.0** (`@angular/fire` lockfile resolution). |
| Firebase JavaScript SDK | Firebase **12.19.0** (frontend lockfile). |
| Reactive application primitives | RxJS **7.8.2** (frontend lockfile). |
| Frontend test runner | Vitest **4.1.12** (frontend lockfile and test output). |
| Data and identity | Firebase Authentication and Cloud Firestore, accessed through AngularFire/Firebase client SDK services. |
| Binary files | Firebase Storage SDK integration and Storage Rules; the local Storage Emulator uses port **9199**. Production bucket status is unverified. |
| Optional server code | Firebase Admin SDK **14.5.1** and Firebase Functions SDK **7.4.0** are resolved in `functions/package-lock.json`. The client still uses callable Functions for selected admin account actions. Function deployment was not verified. |
| Hosting configuration | `firebase.json` points Hosting at `frontend/dist/frontend/browser` and rewrites application routes to `index.html`. No deployed URL was found or verified. |

### Application organization

- `frontend/src/app/features/` contains role-specific page components for authentication, student, instructor, and administrator workflows.
- `frontend/src/app/core/services/` contains Firebase-facing services for authentication, user profiles, student learning, instructor workspaces, admin user management, courses, and Storage.
- `frontend/src/app/core/guards/` protects authenticated, verified, approved, and role-specific routes.
- `frontend/src/app/shared/` contains the dashboard shell and reusable interface components.
- `firestore.rules` protects Firestore records. `storage.rules` protects binary objects. `firebase.json` declares emulator and deployment configuration.

Routes lazy-load the dashboard pages. Angular components call injected services; those services use the Firebase SDK to query or mutate Firebase data. There is no evidence of a separate deployed REST API serving the main LMS workflows.

### Main data paths

- User profiles: `/users/{uid}`; registration drafts are stored separately and are not equivalent to approved accounts.
- Courses: `/courses/{courseId}`, with nested `enrollments/{studentUid}`, `enrollmentRequests/{studentUid}`, `materials/{materialId}`, `assignments/{assignmentId}`, `assessments/{assessmentId}`, and course-specific records such as announcements and student progress notes.
- Assignment submissions and grades: `/courses/{courseId}/assignments/{assignmentId}/submissions/{studentUid}` and `/grades/{studentUid}`. Revision/history subcollections are separately rule-protected.
- Assessment answer keys: `/courses/{courseId}/assessments/{assessmentId}/answerKeys/current`; published question data is stored separately from correct answers.
- Material binaries: `courses/{courseId}/materials/{materialId}/{instructorUid}/{fileId}`.
- Student assignment binaries: `courses/{courseId}/assignments/{assignmentId}/submissions/{studentUid}/{fileId}`.

Firestore stores document fields and file metadata/path references. Binary content is uploaded to Storage, not embedded in Firestore documents.

## 3. User Roles and Permissions

| Role | Implemented capabilities | Main restrictions and gaps |
|---|---|---|
| **Administrator** | Review and approve/reject student registrations; list users; create, edit, publish/draft, and archive courses; assign approved instructors to courses; assign approved students to published courses; view enrollment rosters. | Cannot hard-delete courses (by design). User suspension/restoration and instructor promotion call Cloud Functions and require a deployed backend; deployment is unverified. A user deletion workflow was not found. |
| **Instructor** | Create and edit owned/assigned courses; publish or return courses to draft; manage modules, HTTPS resources, Storage-backed materials, assignments and assessments; read enrolled rosters; review submissions; draft and publish grades; review stored-record progress and add course notes. | Cannot archive courses. Course and enrollment access is scoped to assigned courses. Instructor self-registration was not found; accounts use the admin approval/promotion route. Progress is based on submissions/grades and completion, not a dedicated engagement-event or attendance tracking system. |
| **Student** | Register as a student; verify email; await administrator approval; browse published courses; submit enrollment requests; view active assigned/enrolled courses; access published materials; save assignment drafts; submit assignment files and assessment answers; view own published grades and progress. | Cannot self-create active enrollment, edit grades, access answer keys, view private/unpublished materials, or access another student’s submission files. Pending/rejected requests do not grant course access. |

The security model uses Firebase Authentication identity together with approved role/status fields in Firestore. Client route guards provide navigation control; Firestore and Storage Rules enforce data/file access independently.

## 4. Implemented Functional Requirements

The status labels below distinguish source implementation from the scope of actual verification. Emulator tests exercise rules and SDK behavior locally; they do not prove production configuration or a complete browser-based acceptance run.

### Account registration, approval, and authentication

Student registration collects identity and credential fields, validates them with Reactive Forms, sends email verification, and creates a pending student profile after the verification flow. Login, password recovery, account recovery, and routes for pending, rejected, and suspended accounts exist. Admin approval/rejection is implemented through Firestore transactions/updates and protected rules. Approval assigns a student number. Actual email delivery and production authentication configuration were not verified.

### Courses, instructors, and enrollment

- Administrators have a course page to list, filter, create, edit, publish/draft, and archive courses. Course lifecycle updates preserve the course and nested historical records.
- Administrators can assign approved instructors in the admin course form. Assigned instructors can create and edit courses they manage, with archive reserved to administrators.
- Administrators can assign an approved student to a published course. Assignments use `/courses/{courseId}/enrollments/{studentUid}`; duplicate active assignments are prevented and inactive records can be reactivated.
- Students can browse published course catalog records and create/cancel their own enrollment requests. Those requests are distinct from active enrollment and do not grant materials or assignment access.
- Students’ My Courses and material access depend on an active enrollment record. The Firestore Emulator suite covers admin assignment and access outcomes.
- An admin/instructor workflow for reviewing student requests and accepting/rejecting them with capacity and prerequisite enforcement was not confirmed. The student request path exists; it is not a substitute for administrator assignment.

### Course materials and Storage

Instructors can create and update course material metadata, publish/unpublish materials, retain HTTPS resource URLs, and attach files. The Storage adapter uploads to course/material-scoped paths and writes file metadata and paths to the Firestore material record. Instructors can download and remove their own attached files. Students are allowed to download only listed files attached to published materials in actively enrolled courses.

The Storage rules and emulator tests verify local upload and authorized reads. Firebase CLI access was unauthenticated, so project bucket availability could not be inspected. No deployed Firebase upload/download was performed. Therefore, production binary material upload/download is **implemented in source and emulator-tested, but production-unverified**.

### Assignments, assessments, grading, and progress

- Instructors can author/publish/close assignment records with due dates, rubrics, points, and submission policy metadata.
- Students can save assignment drafts and submit notes and file attachments before the deadline. File uploads use a student-specific Storage path; the submission record stores its attachment metadata.
- Instructors can author assessments with prompts/options and publish them. The current rule schema caps an assessment at three questions and caps multiple-choice options at four.
- Correct answers are stored under the assessment `answerKeys/current` subcollection rather than in student-readable question records. Student reads are restricted to published/closed assessments for active enrollments; rules reject public question objects that expose `correctAnswer`.
- Students can save assessment answer drafts and submit answers. Rules validate the activity, enrollment, question/answer relationships, status, and deadline.
- Instructors review assignment and assessment submissions, save draft grades or publish grades and feedback. Students read only published grades. Grade and submission access is scoped to the student and authorized course.
- Student dashboards and Grades & Progress derive completion and grade summaries from stored assignments, submissions, assessments, and published grades. Instructor dashboards/course views summarize enrolled rosters, submissions, grading, completion, and grade distributions; instructor notes are course-scoped.

Assessment answer-key protection, grading access, and progress calculations have relevant code and emulator/unit coverage. Legacy assessment documents embedding `correctAnswer` in public question objects are denied to students and must be migrated to the separate answer-key shape.

### Admin management

The admin overview, user approvals page, and course management page are present. Approval/rejection and course/student/instructor assignments have client workflows and Firestore rules. Suspension, restoration, and promotion are callable Functions; their production behavior depends on backend deployment and was not checked. User deletion and a complete reports/export workflow were not located.

## 5. Security Implementation

### Authentication and approval

Routes require authentication and verified email where appropriate, then check that the user profile is approved and has the expected role. Firestore and Storage rules independently check authentication, email verification, approved profile status, and role, so hiding a page is not the only access control.

### Firestore

`firestore.rules` covers users/registration, courses, enrollments and requests, materials, assignments, submissions, assessments, answer keys, grades, revisions, progress notes, and related records. Relevant protections include:

- Only approved administrators can create or reactivate canonical active enrollment records for approved students in published courses.
- Students cannot create or update active enrollment records. Pending/rejected enrollment requests do not satisfy active-enrollment checks.
- Students can access course materials and published assignments/assessments only when active enrollment is present.
- Instructor reads and writes are scoped to courses that list that instructor in `instructorIds`.
- Submission identity and course/activity relationships are validated; students cannot write grades or grade revisions.
- Student-readable assessment records omit answer keys; answer-key documents are instructor/admin protected.
- Grade reads are limited to the student’s published grade and authorized instructor/admin access.
- Attachment metadata is validated for fields, file type, file size, and path relationship. Historical assignment-level attachment paths remain separately supported.

### Storage

`storage.rules` limits uploads to approved, verified users with the required role and relationship to the course. Materials require an assigned instructor and a material created by that instructor. Student submission files require the requesting student’s own path, an active enrollment, a published assignment, and a future due time. Overwrite is denied. Student submission reads are owner-only; instructor reads require course assignment. Students can read a course material file only if its metadata is listed on a published material and they have active enrollment. Storage reads validate object metadata against the Firestore attachment metadata.

Uploads are limited to **25 MiB** and configured PDF, ZIP, Office document/presentation/spreadsheet, plain text/CSV, PNG, and JPEG MIME types. These checks were exercised against the local Storage Emulator. Production rule deployment, bucket enablement, and browser-origin/CORS behavior remain unverified.

## 6. Testing and Verification

### Latest observed results

| Check | Latest result | Interpretation |
|---|---|---|
| Firestore + Storage Emulator suite | **137 passed, 0 failed; exit code 0.** | Local emulator verification. Covers existing enrollment/course/assessment/grading rules and Storage uploads/downloads, ownership, publication, MIME/size checks, and attachment paths. No deployed Firebase service was tested. |
| Full Angular suite | **Latest rerun: 120 passed, 4 failed; exit code 1** after the process was interrupted for remaining open handles. | Four failures were dependency-injection errors in `AdminCoursesService` tests during the full suite. The failure is recorded; the full suite is not green. An earlier post-Storage run printed 124 passed but did not terminate and was interrupted. |
| `AdminCoursesService` spec in isolation | **4 passed; exit code 0.** | Isolated run completed successfully. This does not clear the full-suite failure. |
| Focused student assignment/course specs | **4 passed in runner output; exit code 1** after the process remained open and was interrupted. | Test cases passed in output, but the command did not exit cleanly. |
| Production Angular build | Angular printed “Application bundle generation complete,” emitted `frontend/dist/frontend`, then remained open and was interrupted; **captured exit code 1**. | Generated output was observed, but the build command exit is not cleanly verified. Initial bundle was 914.16 kB (414.16 kB over the 500 kB warning budget). Student dashboard component styles were 98 B over budget; registration styles were 627 B over budget. |
| `git diff --check` | **Exit code 0.** | No whitespace errors reported. A Git line-ending normalization warning for the Storage service was informational. |

### Earlier Task 4 results

Before the Task 5 changes, the Task 4 work log records **132 Firestore Emulator rules tests passed, exit code 0; 124 Angular tests passed across 23 files, exit code 0; and production build exit code 0**. Those are historical results. They do not supersede the newer Task 5 verification state above.

## 7. Remaining Limitations

1. **Production Storage is unverified.** The project ID and bucket name appear in source configuration, but CLI project inspection failed because Firebase CLI login is required. No production upload or authorized download was tested. The local Storage Emulator tests do not prove the bucket is enabled or deployed.
2. **Firebase deployment is outstanding.** Firestore and Storage rules have only been emulator-tested in this work. The Firebase CLI must be authenticated, Storage must be confirmed/enabled, and reviewed rules deployed before production file use.
3. **Angular verification is not clean.** The latest full test run has four DI failures in `AdminCoursesService` tests. The isolated spec passes, but the full suite needs investigation and a clean rerun. Focused student specs and production build also did not terminate with exit code 0.
4. **Legacy assessments may need migration.** Documents with `correctAnswer` embedded in student-readable question data are denied to students until reshaped into public questions plus a protected answer key.
5. **Instructor accounts are not self-registered.** Registration is student-only; instructor accounts rely on admin approval/promotion. Promotion requires callable Functions deployment.
6. **Admin user lifecycle is incomplete/unverified.** Approval/rejection is present. Suspend/restore/promotion depend on Cloud Functions deployment; user deletion was not found.
7. **Enrollment request decision workflow is incomplete.** Students can request/cancel, and administrators can directly assign students. A complete decision queue and capacity/prerequisite enforcement were not confirmed.
8. **Engagement monitoring is limited.** Instructor progress views summarize submissions and grades. No separate attendance, session activity, or engagement-event tracking workflow was found.
9. **No production deployment or URL was verified.** Hosting is configured in `firebase.json`, but no deployed environment or URL was identified.
10. **Design evidence is incomplete in the repository.** `Progress.md` says the Explore Courses design was compared with a supplied Figma frame, but reports no final authenticated browser screenshot comparison. No Figma/Axure project or evaluation evidence was found in the repository inventory.

## 8. Remaining HCI Requirements

The following is a provisional mapping. Validate it against the supplied assignment PDF before final college submission.

| Requirement | Status | Evidence | Remaining action |
|---|---|---|---|
| Student can access course materials | **Implemented; emulator-tested; production-unverified for binary files** | Student routes/services and active-enrollment Firestore/Storage rules; emulator tests cover published material reads and denied access. | Enable/deploy Storage and perform a real authorized production download. |
| Student can submit assignments and assessments | **Implemented in source; partial verification** | Student assignments page/service supports drafts, file attachment metadata, assessment answers, deadlines; Firestore rules tests cover submission paths/validation. | Resolve Angular suite failure and verify end-to-end on deployed Firebase after Storage setup. |
| Student tracks progress, grades, completion | **Implemented in source; local unit/rules coverage** | Student dashboard and Grades & Progress derive data from stored submissions and published grades. | Demonstrate with real staging records and confirm grading/progress edge cases. |
| Instructor creates/manages courses | **Implemented in source; rules/unit coverage** | Instructor course workspace and service create/edit owned courses; rules scope ownership. | Confirm with approved instructor account in staging. |
| Instructor creates course materials and assessments | **Implemented in source; local rules coverage** | Instructor Materials and Assignments pages/services; Firestore and Storage rules. | Production Storage enablement and end-to-end demonstration. |
| Instructor grades student submissions | **Implemented in source; emulator/rules coverage** | Instructor grading page/service writes draft/published grade and feedback; students read published grades only. | Verify complete workflow in staging with actual student submission. |
| Instructor monitors progress and engagement | **Partially implemented** | Instructor dashboard/course progress uses enrollment, submission, completion, and grade records. | Add/confirm an engagement measure (such as attendance/activity) if required by the assignment; demonstrate stored-record metrics. |
| Administrator manages user accounts, approves new accounts | **Approval/rejection implemented; partial** | Admin users route/service and constrained Firestore rules. | Verify deployed flow. Confirm institutional ID policy and any audit requirements. |
| Administrator deletes or deactivates existing accounts | **Partial/unverified** | Suspend/restore callable Functions exist in client/backend source; deployment not verified. No user-delete workflow found. | Deploy or replace Functions and decide whether account deletion is required and safe. |
| Administrator adds, edits, archives courses | **Implemented in source; emulator-tested** | Admin courses route/service/page; rules enforce lifecycle and retain historical subcollections. | Demonstrate on staging and confirm final policy. |
| Administrator assigns students and manages enrollment/access | **Direct assignment implemented; request management partial** | Admin enrollment transaction, active enrollment rules, student course access, instructor roster; 137 combined emulator tests pass. | Add request decision/capacity/prerequisite workflow if required by the official assignment. |
| Reactive Forms and validation | **Partially met across the application** | Reactive Forms/Validators in registration, login, and admin course form; instructor pages use FormsModule with service-side checks. | Confirm assignment’s scope; standardize key instructor forms if Reactive Forms are required throughout. |
| At least five functional pages excluding authentication/logout | **Met in source** | Student dashboard, courses/workspace, assignments, grades/progress, profile; instructor dashboard, courses, materials, assignments, grading; admin user and course pages. Routes are in `app.routes.ts`. | Verify the running application and role-based navigation in the final environment. |
| Firebase/HTTP integration | **Firebase integration implemented; deployment partial** | AngularFire Auth, Firestore, Functions, and Storage providers/services; emulator configuration. | Verify production Firebase resources and callable Functions deployment. No live HTTP service was verified. |
| Components/application structure | **Implemented in source** | Feature/core/shared structure and lazy-loaded role routes. | Include architecture diagram/screenshots in final submission if requested. |
| Data binding, directives, and pipes | **Implemented in source** | Angular templates use inputs/events/signals, `@if`/`@for`, and `DatePipe`. | Demonstrate key pages; no additional action unless the PDF names specific constructs. |
| Services and dependency injection | **Implemented in source; test suite issue remains** | Firebase-facing services are injected into standalone Angular components. | Fix full-suite DI failures and rerun. |
| Figma/Axure prototype evidence | **Unverified/partial** | `Progress.md` records a Figma frame review, but no prototype file/link or final browser comparison was found here. | Attach the original prototype and document final design-to-implementation review. |
| Running application and deployment | **Local run instructions/configuration present; deployment unverified** | `frontend/README.md`, Hosting configuration in `firebase.json`. No URL/deployment evidence found. | Produce a clean build, deploy to agreed target, record URL and smoke-test result. |
| Angular Material or PrimeNG bonus | **Not implemented** | Neither appears in frontend dependencies; current UI uses custom SCSS/components. | Optional only; add only if desired and time allows. |

## 9. Remaining Work — Prioritized

### Critical before final submission

1. Obtain the official HCI assignment PDF and confirm every requirement/status in Section 8 against its exact wording and rubric.
2. Resolve the four full Angular-suite dependency-injection failures. Rerun the complete suite and capture a clean exit code.
3. Run the production build to a clean process exit code 0; record bundle/style warnings and either accept them or reduce them.
4. Confirm Firebase project access and whether the configured Storage bucket is enabled. If not, create/enable it and select the approved region.
5. Review and deploy `firestore.rules` and `storage.rules` only after project-owner approval and staging verification. Then test actual instructor upload and enrolled-student download plus student submission upload and instructor download.

### Important functionality

1. Complete the enrollment request review/decision workflow and clarify capacity and prerequisite enforcement.
2. Decide whether administrator user deletion is required; verify callable suspend/restore/promotion functions are deployed and work if those actions are in scope.
3. Confirm the instructor engagement-monitoring interpretation. Add attendance/activity data only if required and supported by the college’s privacy policy.
4. Migrate legacy assessment documents containing exposed answer fields.
5. Review accessibility, responsive layouts, form validation coverage, and large bundle warnings.

### Deployment and acceptance testing

1. Confirm production Auth, Firestore, Storage, Cloud Functions, and Hosting configuration and billing/region requirements with the project owner.
2. Deploy rules and required Functions, then record deployment revisions and URL.
3. Test Admin, Instructor, and Student journeys with distinct approved accounts; include denied-access cases and direct URL access checks.
4. Verify email verification/reset delivery and file CORS/download behavior on the real application origin.

### Documentation and presentation

1. Attach the official requirement PDF reference and Figma/Axure evidence.
2. Replace historical `Progress.md` statements that conflict with its later task entries (for example the older “Storage is unconfigured” limitation) with a concise current summary, while preserving the historical work log if needed.
3. Add final screenshots, deployment URL, and actual acceptance-test evidence.
4. Prepare a short explanation of the Firestore collection model and role-based rule design.

### Optional improvements

- Add Angular Material or PrimeNG only if the bonus is desirable.
- Reduce initial bundle size, improve screen-reader/status announcements, and expand automated browser end-to-end tests.
- Add engagement/attendance tracking if explicitly required.

## 10. Final Demonstration Plan

Use distinct approved accounts against a staging environment. Until Storage has been verified in production, demonstrate binary file flows using the local Firebase Emulator Suite and label them as emulator demonstrations.

1. **Administrator:** sign in; review a pending student and approve or reject; create/publish a course; assign an approved instructor; assign an approved student; show the course roster and active enrollment. Attempting an unauthorized role or duplicate assignment should be denied.
2. **Instructor:** sign in as the assigned instructor; edit the course/module; create and publish a course material and an HTTPS resource; demonstrate a Storage file only if the environment is configured; create and publish an assignment and an assessment; show that answer keys are separate from public assessment questions.
3. **Student:** sign in as the assigned student; open My Courses; access published materials; submit assignment work and assessment answers; show own attachment and published grade/progress. Demonstrate that another/unassigned student cannot access the private file or course material.
4. **Instructor return:** open the grading queue; review the student submission/answers; download the attachment if Storage is active; save a draft grade, publish it, and show course progress summaries.
5. **Administrator close:** show lifecycle status and enrollment records; explain unavailable/unverified actions (production Storage, deployed Functions, or request-decision controls) rather than simulating them.

Before the demonstration, prepare real Firebase/Firestore records or emulator-seeded records through authorized setup. The project documentation notes that there is no automatic production seed script; do not present mock data as completed backend functionality.

## 11. Final Submission Checklist

- [ ] Compare this report with the official HCI assignment PDF and update the requirement mapping.
- [ ] Fix the four full Angular-suite failures and capture a clean full-suite exit code.
- [ ] Capture a production build exit code of 0.
- [x] Firestore + Storage Emulator suite passes (137/137, exit 0).
- [x] `git diff --check` passes (exit 0).
- [ ] Confirm/create the production Firebase Storage bucket and verify its region.
- [ ] Deploy reviewed Firestore and Storage rules to the intended Firebase project.
- [ ] Verify real production upload and authorized student/instructor downloads.
- [ ] Verify required Cloud Functions for suspension/restoration/promotion or document replacement behavior.
- [ ] Complete or explicitly scope enrollment request decisions and capacity/prerequisite rules.
- [ ] Confirm the need for user deletion and instructor engagement tracking against the assignment PDF.
- [ ] Verify student, instructor, and administrator journeys on the deployed application.
- [ ] Record the production/staging URL and actual email verification/reset results.
- [ ] Attach Figma/Axure prototype and final implementation comparison evidence.
- [ ] Include final screenshots and acceptance evidence in the college submission.
- [ ] Review known limitations and ensure the evaluator is told about unverified production behavior.

## Repository state at handover

The worktree is on `main` and contains existing modified and untracked work from prior tasks, including Tasks 1–5. This report is an additional untracked documentation file. No local changes or untracked files were removed. No commit or push was made.
