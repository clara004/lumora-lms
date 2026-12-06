import { setGlobalOptions } from 'firebase-functions/v2';

import { FUNCTIONS_REGION } from './config/firebase-admin';

setGlobalOptions({
  region: FUNCTIONS_REGION,
});

export { healthCheck } from './health/health-check';
export {
  approveStudent,
  promoteToInstructor,
  rejectStudent,
  restoreUser,
  suspendUser,
} from './users/user-admin.handlers';
