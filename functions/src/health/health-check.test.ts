import assert from 'node:assert/strict';
import test from 'node:test';

import { FUNCTIONS_REGION } from '../config/firebase-admin';
import { buildHealthCheckResponse, healthCheck } from './health-check';

test('buildHealthCheckResponse returns harmless service metadata only', () => {
  const fixedDate = new Date('2026-12-06T12:00:00.000Z');
  const result = buildHealthCheckResponse(fixedDate);

  assert.deepEqual(Object.keys(result).sort(), [
    'region',
    'service',
    'status',
    'timestamp',
  ]);
  assert.equal(result.status, 'ok');
  assert.equal(result.service, 'lumora-functions');
  assert.equal(result.region, FUNCTIONS_REGION);
  assert.equal(result.timestamp, '2026-12-06T12:00:00.000Z');
});

test('healthCheck exports a Cloud Functions v2 callable handler', () => {
  assert.equal(typeof healthCheck, 'function');
  assert.ok(healthCheck.__endpoint);
});
