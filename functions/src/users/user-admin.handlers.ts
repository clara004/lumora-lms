import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { assertApprovedAdmin } from '../auth/assert-admin';
import { FUNCTIONS_REGION } from '../config/firebase-admin';
import { UserAdminService } from './user-admin.service';
import {
  AdminUserMutationResult,
  ApproveStudentInput,
  TargetWithOptionalReasonInput,
  TargetWithRequiredReasonInput,
} from './user-admin.types';

const userAdminService = new UserAdminService();

function requireObjectPayload(data: unknown): Record<string, unknown> {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new HttpsError('invalid-argument', 'Request payload must be an object.');
  }
  return data as Record<string, unknown>;
}

export const approveStudent = onCall<ApproveStudentInput>(
  { region: FUNCTIONS_REGION },
  async (request): Promise<AdminUserMutationResult> => {
    const actor = await assertApprovedAdmin(request);
    const payload = requireObjectPayload(request.data);
    return userAdminService.approveStudent(
      actor,
      payload['targetUid'],
      payload['institutionalIdReviewed']
    );
  }
);

export const rejectStudent = onCall<TargetWithOptionalReasonInput>(
  { region: FUNCTIONS_REGION },
  async (request): Promise<AdminUserMutationResult> => {
    const actor = await assertApprovedAdmin(request);
    const payload = requireObjectPayload(request.data);
    return userAdminService.rejectStudent(
      actor,
      payload['targetUid'],
      payload['reason']
    );
  }
);

export const suspendUser = onCall<TargetWithRequiredReasonInput>(
  { region: FUNCTIONS_REGION },
  async (request): Promise<AdminUserMutationResult> => {
    const actor = await assertApprovedAdmin(request);
    const payload = requireObjectPayload(request.data);
    return userAdminService.suspendUser(
      actor,
      payload['targetUid'],
      payload['reason']
    );
  }
);

export const restoreUser = onCall<TargetWithOptionalReasonInput>(
  { region: FUNCTIONS_REGION },
  async (request): Promise<AdminUserMutationResult> => {
    const actor = await assertApprovedAdmin(request);
    const payload = requireObjectPayload(request.data);
    return userAdminService.restoreUser(
      actor,
      payload['targetUid'],
      payload['reason']
    );
  }
);

export const promoteToInstructor = onCall<TargetWithOptionalReasonInput>(
  { region: FUNCTIONS_REGION },
  async (request): Promise<AdminUserMutationResult> => {
    const actor = await assertApprovedAdmin(request);
    const payload = requireObjectPayload(request.data);
    return userAdminService.promoteToInstructor(
      actor,
      payload['targetUid'],
      payload['reason']
    );
  }
);
