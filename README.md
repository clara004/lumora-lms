# Lumora LMS

Lumora is a role-based learning management system for students, instructors, and administrators. It brings course access, learning materials, assignments, assessments, grading, and course administration into one Angular application backed by Firebase.

## What the app supports

- **Students:** register and verify email, browse published courses, request or access enrollment, view course materials, submit assignments and assessment answers, and review published grades and progress.
- **Instructors:** manage assigned courses, publish materials and learning activities, review submissions, grade student work, and monitor course progress.
- **Administrators:** approve student accounts, manage courses, assign instructors and students, and review enrollment rosters.

Access is controlled by user role, account approval, email verification, and course enrollment. Firestore and Storage rules enforce data and file access.

## Technology

- Angular 21, TypeScript, and SCSS
- Angular Material and Angular CDK
- Firebase Authentication
- Cloud Firestore
- Firebase Storage
- Firebase Cloud Functions
- Firebase Emulator Suite

## Repository layout

- `frontend/` — Angular application, pages, shared components, and Firebase client services
- `functions/` — trusted Firebase Cloud Functions
- `firestore.rules` — Firestore access rules
- `storage.rules` — Storage access rules
- `firestore.indexes.json` — Firestore index configuration
- `firebase.json` — Firebase Hosting, Functions, and emulator configuration
- `docs/` — project documentation, design resources, and API notes
- `firestore-tests/` — Firestore and Storage emulator tests

## Requirements

- Node.js compatible with the project's Angular and Functions versions
- npm
- Firebase CLI for running emulators or deploying Firebase resources

## Run the frontend

```bash
cd frontend
npm ci
npm start
```

Open `http://localhost:4200`.

To create a production build:

```bash
npm run build
```

To run the frontend unit tests:

```bash
npm test
```

## Run with Firebase emulators

From the repository root, start the configured Firebase emulators:

```bash
firebase emulators:start
```

In a second terminal, start the frontend with its emulator configuration:

```bash
cd frontend
npm run start:emulators
```

The emulator ports are Auth `9099`, Functions `5001`, Firestore `8080`, Storage `9199`, and Emulator UI `4000`.

## Cloud Functions

Install and build the Functions package:

```bash
cd functions
npm ci
npm run build
```

The package also provides `npm test` and `npm run lint` scripts.

## Application structure

The Angular app is organized around:

- `frontend/src/app/features/` — authentication, student, instructor, and administrator pages
- `frontend/src/app/core/` — models, Firebase services, route guards, and navigation
- `frontend/src/app/shared/` — reusable UI components, directives, and pipes

Pages use standalone Angular components and lazy-loaded routes. Angular Material components can be imported individually where needed, alongside the existing Lumora styles.

## Firebase configuration and security

Firebase client configuration is in `frontend/src/environments/`. The emulator environment connects the app to local services; the production environment connects to the configured Firebase project.

Review the Firebase project and environment configuration before using production services. Deploy Firestore rules, Storage rules, indexes, and Functions through the Firebase CLI only to the intended project. Never put Admin SDK credentials or other server secrets in the frontend.

## Project notes

Firebase Hosting is configured to serve the Angular production build from `frontend/dist/frontend/browser`. A configured Hosting target does not by itself confirm that the app or backend has been deployed.
