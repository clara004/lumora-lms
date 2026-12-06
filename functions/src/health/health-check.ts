import { onCall } from 'firebase-functions/v2/https';

import { FUNCTIONS_REGION } from '../config/firebase-admin';

export interface HealthCheckResponse {
  status: 'ok';
  service: 'lumora-functions';
  region: typeof FUNCTIONS_REGION;
  timestamp: string;
}

export function buildHealthCheckResponse(
  now: Date = new Date()
): HealthCheckResponse {
  return {
    status: 'ok',
    service: 'lumora-functions',
    region: FUNCTIONS_REGION,
    timestamp: now.toISOString(),
  };
}

/**
 * Harmless callable health-check endpoint returning basic service status
 * without exposing credentials, environment variables, or private data.
 */
export const healthCheck = onCall(
  {
    region: FUNCTIONS_REGION,
  },
  async (): Promise<HealthCheckResponse> => {
    return buildHealthCheckResponse();
  }
);
