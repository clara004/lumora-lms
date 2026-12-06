
import {
  applicationDefault,
  deleteApp,
  initializeApp,
} from "firebase-admin/app";

import type { App } from "firebase-admin/app";

import { getAuth } from "firebase-admin/auth";

import {
  FieldValue,
  getFirestore,
} from "firebase-admin/firestore";

const EXPECTED_PROJECT_ID = "lumora-lms-c60f8";

interface BootstrapArguments {
  projectId: string;
  uid: string;
}

function parseArguments(): BootstrapArguments {
  const args = process.argv.slice(2);

  let projectId = "";
  let uid = "";
  let confirmed = false;

  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case "--project":
        projectId = args[++i] ?? "";
        break;

      case "--uid":
        uid = args[++i] ?? "";
        break;

      case "--confirm":
        confirmed = true;
        break;

      default:
        throw new Error(`Unknown argument: ${args[i]}`);
    }
  }

  if (!projectId || !uid || !confirmed) {
    throw new Error(
      [
        "Invalid arguments.",
        "",
        "Usage:",
        "npm run bootstrap-admin -- --project lumora-lms-c60f8 --uid FIREBASE_AUTH_UID --confirm",
      ].join("\n"),
    );
  }

  if (projectId !== EXPECTED_PROJECT_ID) {
    throw new Error(
      `Unexpected Firebase project. Expected ${EXPECTED_PROJECT_ID}.`,
    );
  }

  if (uid.length > 128 || uid.includes("/")) {
    throw new Error("Invalid Firebase Authentication UID.");
  }

  return { projectId, uid };
}

async function bootstrapAdmin(): Promise<void> {
  const args = parseArguments();

  const authEmulator = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const firestoreEmulator = process.env.FIRESTORE_EMULATOR_HOST;

  if (Boolean(authEmulator) !== Boolean(firestoreEmulator)) {
    throw new Error(
      "Both Auth and Firestore emulator environment variables must be set together.",
    );
  }

  const usingEmulators = Boolean(authEmulator && firestoreEmulator);

  let app: App | undefined;

  try {
    app = initializeApp(
      usingEmulators
        ? { projectId: args.projectId }
        : {
            projectId: args.projectId,
            credential: applicationDefault(),
          },
      `lumora-admin-bootstrap-${Date.now()}`,
    );

    const auth = getAuth(app);
    const db = getFirestore(app);

    console.log("Checking Firebase Authentication account...");

    const authUser = await auth.getUser(args.uid);

    if (!authUser.email) {
      throw new Error("The target account does not have an email address.");
    }

    if (!authUser.emailVerified) {
      throw new Error(
        "The target account must have a verified email address.",
      );
    }

    if (authUser.disabled) {
      throw new Error("The target Authentication account is disabled.");
    }

    if (!authUser.displayName?.trim()) {
      throw new Error(
        "The target account must have a display name before bootstrap.",
      );
    }

    const userRef = db.collection("users").doc(authUser.uid);

    const bootstrapRef = db
      .collection("systemCounters")
      .doc("adminBootstrap");

    const approvedAdminsQuery = db
      .collection("users")
      .where("role", "==", "admin")
      .where("status", "==", "approved")
      .limit(1);

    console.log("Checking existing administrator accounts...");

    await db.runTransaction(async (transaction) => {
      const [bootstrapSnapshot, userSnapshot, adminsSnapshot] =
        await Promise.all([
          transaction.get(bootstrapRef),
          transaction.get(userRef),
          transaction.get(approvedAdminsQuery),
        ]);

      if (bootstrapSnapshot.exists) {
        throw new Error(
          "Initial admin bootstrap has already been completed.",
        );
      }

      if (!adminsSnapshot.empty) {
        throw new Error(
          "An approved administrator already exists. Bootstrap refused.",
        );
      }

      if (userSnapshot.exists) {
        throw new Error(
          "The target user already has a Firestore profile. Existing profiles will never be overwritten.",
        );
      }

      transaction.create(userRef, {
        uid: authUser.uid,
        email: authUser.email,
        displayName: authUser.displayName,
        role: "admin",
        status: "approved",
        studentNumber: null,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      transaction.create(bootstrapRef, {
        bootstrapCompleted: true,
        projectId: args.projectId,
        targetUid: authUser.uid,
        createdAt: FieldValue.serverTimestamp(),
      });
    });

    console.log("");
    console.log("Initial administrator successfully created.");
    console.log(`Project: ${args.projectId}`);
    console.log(`UID: ${authUser.uid}`);
    console.log(`Email: ${authUser.email}`);
    console.log("Role: admin");
    console.log("Status: approved");
    console.log("");
    console.log("The bootstrap lock prevents another initial bootstrap.");
  } finally {
    if (app) {
      await deleteApp(app);
    }
  }
}

bootstrapAdmin().catch((error: unknown) => {
  const message =
    error instanceof Error ? error.message : "Unknown bootstrap error.";

  console.error("");
  console.error("Admin bootstrap failed:");
  console.error(message);

  process.exitCode = 1;
});
