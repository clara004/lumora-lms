# Lumora LMS — Development Handover Prompt

You are continuing development of the existing Lumora LMS repository. Work in the current repository and current branch only.

## Mandatory safeguards

- Inspect `git status`, current branch, recent commits, and existing documentation before changing anything.
- Preserve all existing uncommitted changes. Do not reset, clean, stash, discard, overwrite, or recreate the repository/database.
- Do not create a new repository or branch.
- Do not commit or push unless the user explicitly asks.
- Do not duplicate work already implemented. Compare current source and tests before making changes.
- Use the college-approved scope and acceptance criteria. If they are unavailable, review `COLLEGE_PROGRESS_REPORT.md` and ask for missing decisions before implementing uncertain requirements.

## Current completed work

- Student registration with name, university email, applicant institutional ID, fixed student role, password confirmation/strength feedback, and policy acceptance.
- Registration drafts before email verification and transfer to a pending profile after verification.
- Separation of applicant institutional ID from system-assigned `studentNumber`.
- Account verification/recovery and related authentication/shell flows.
- Admin institutional-ID review confirmation enforced in UI and Cloud Functions backend.
- Firestore security rules for registration drafts and protected profile fields.
- Lazy loading for selected Angular routes.
- Expanded frontend, Functions, and Firestore rules tests.

Admin confirmation records the administrator's attestation; it does not automatically verify an ID with university records.

## Latest known verification

- Angular tests: 92 passed.
- Angular production build: passed, with non-blocking bundle/style budget warnings.
- Cloud Functions tests: 17 passed.
- Cloud Functions build: passed.
- Cloud Functions lint: passed.
- Firestore Emulator rules tests: 101 passed, 0 failed.
- `git diff --check`: no whitespace errors; line-ending warnings only.
- Functions declare Node 22; the prior local environment used Node 24.13.1.
- Firestore test dependency installation reported 4 high-severity npm audit findings; review before changing dependencies.

Do not describe local emulator tests as production deployment verification.

## Read these files first

- `PROJECT_ANALYSIS.md`
- `REMAINING_TASKS.md`
- `COLLEGE_PROGRESS_REPORT.md`
- `firestore.rules`
- `firebase.json`
- Current registration/auth/admin-user components, services, tests, and Cloud Functions user-admin service/handlers.

## Likely remaining LMS areas — verify against college scope

- Student course discovery, enrollment, learning materials, assignments, submissions, progress, and grades.
- Instructor course/material/assignment management, submission review, grading, and progress.
- Admin course/enrollment/user management and reporting.
- Storage-provider decision and integration.
- Live email delivery, staging/production configuration, production rules deployment, manual and browser end-to-end acceptance tests.

Start with a concise gap analysis mapped to college-approved requirements. Implement only confirmed priorities, with focused tests, and preserve the current work.
