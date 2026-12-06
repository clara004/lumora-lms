import { Auth } from 'firebase-admin/auth';
import { Firestore } from 'firebase-admin/firestore';
import { CallableRequest, HttpsError } from 'firebase-functions/v2/https';

import { adminAuth, adminFirestore } from '../config/firebase-admin';

export interface AuthenticatedAdminContext {
  uid: string;
  email: string;
  displayName: string;
}

export interface AssertAdminDeps {
  auth: Pick<Auth, 'getUser'>;
  firestore: Pick<Firestore, 'doc'>;
}

const DEFAULT_ASSERT_ADMIN_DEPS: AssertAdminDeps = {
  auth: adminAuth,
  firestore: adminFirestore,
};

/**
 * Verifies that the callable request is invoked by an authenticated,
 * email-verified, non-disabled user whose authoritative Firestore /users/{uid}
 * document has role === 'admin' and status === 'approved'.
 *
 * Never trusts role or status values supplied by the client.
 */
export async function assertApprovedAdmin(
  request: Pick<CallableRequest<unknown>, 'auth'>,
  deps: AssertAdminDeps = DEFAULT_ASSERT_ADMIN_DEPS
): Promise<AuthenticatedAdminContext> {
  if (!request.auth || !request.auth.uid) {
    throw new HttpsError(
      'unauthenticated',
      'Authentication is required to perform administrative actions.'
    );
  }

  if (request.auth.token?.email_verified !== true) {
    throw new HttpsError(
      'permission-denied',
      'A verified email address is required to perform administrative actions.'
    );
  }

  const uid = request.auth.uid;

  let authUser;
  try {
    authUser = await deps.auth.getUser(uid);
  } catch {
    throw new HttpsError(
      'permission-denied',
      'Unable to verify administrator authentication record.'
    );
  }

  if (authUser.disabled) {
    throw new HttpsError(
      'permission-denied',
      'This administrator account is disabled in authentication.'
    );
  }

  if (!authUser.emailVerified) {
    throw new HttpsError(
      'permission-denied',
      'A verified email address is required to perform administrative actions.'
    );
  }

  const profileSnap = await deps.firestore.doc(`users/${uid}`).get();
  if (!profileSnap.exists) {
    throw new HttpsError(
      'permission-denied',
      'Administrator profile does not exist.'
    );
  }

  const profile = profileSnap.data() ?? {};
  if (profile['role'] !== 'admin') {
    throw new HttpsError(
      'permission-denied',
      'Administrator role is required for this operation.'
    );
  }

  if (profile['status'] !== 'approved') {
    throw new HttpsError(
      'permission-denied',
      'Administrator account must be approved to perform this operation.'
    );
  }

  const profileEmail =
    typeof profile['email'] === 'string' && profile['email']
      ? profile['email']
      : authUser.email ?? '';
  const displayName =
    typeof profile['displayName'] === 'string' && profile['displayName']
      ? profile['displayName']
      : authUser.displayName ?? '';

  return {
    uid,
    email: profileEmail,
    displayName,
  };
}
