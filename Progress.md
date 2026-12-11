# Lumora LMS — Master Work Log & Project Status

**Updated:** 11 December 2026  
**Repository:** `E:\hci\lumora-lms`  
**Firebase project:** `lumora-lms-c60f8`  
**Plan:** Spark (no Cloud Functions deployment)

This is the consolidated project status and work log assembled from `TODAY_WORK_SUMMARY_2026-12-11.md`, `REMAINING_TASKS.md`, `PROJECT_ANALYSIS.md`, `HANDOVER_PROMPT.md`, and `COLLEGE_PROGRESS_REPORT.md`. This document is the current summary; the source documents remain in the repository as historical detail.

## Current state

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

## Verification completed

The latest verification in the work summary occurred after the Explore Courses visual changes:

- `npm --prefix frontend run build` — passed. Initial bundle 881.38 kB versus the 500 kB warning budget; existing registration (4.63 kB) and dashboard (4.10 kB) style budget warnings remain.
- Focused Angular specs — 6 files, 20 tests passed. The full Angular suite was not rerun after the final visual repair.
- Earlier broader pass: Angular 95 tests passed; Functions lint/build passed and 17 Functions tests passed; Firestore Emulator rules suite passed 111 tests, 0 failures.
- `git diff --check` passed in the broader pass. No Firestore rules tests were rerun after the final visual-only change because rules were not changed in that repair.
- Functions declare Node 22; the local environment used Node 24.13.1. Firestore test dependency installation reported four high-severity npm audit findings for separate review.

These are local checks, not proof of production deployment, live email delivery, or complete browser end-to-end acceptance.

## Known limitations and remaining work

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
