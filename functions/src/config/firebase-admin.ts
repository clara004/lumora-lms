import { App, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { Auth, getAuth } from 'firebase-admin/auth';
import { Firestore, getFirestore } from 'firebase-admin/firestore';

export const FUNCTIONS_REGION = 'africa-south1' as const;

/**
 * Initializes the Firebase Admin SDK once using Application Default Credentials
 * in deployed Cloud Functions or standard emulator environment variables locally.
 */
export function getOrInitializeAdminApp(): App {
  if (getApps().length > 0) {
    return getApp();
  }
  return initializeApp();
}

export const adminApp: App = getOrInitializeAdminApp();
export const adminAuth: Auth = getAuth(adminApp);
export const adminFirestore: Firestore = getFirestore(adminApp);
