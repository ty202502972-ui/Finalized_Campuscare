const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const {
  REQUIRED_TABLES,
  configureAppSecurity,
  createReadinessHandler,
  verifyDatabaseSchema,
} = require('../config/schemaReadiness.cjs');

const createMockResponse = () => ({
  statusCode: 200,
  headers: {},
  body: null,
  set(name, value) {
    this.headers[name] = value;
    return this;
  },
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.body = payload;
    return this;
  },
});

test('verifyDatabaseSchema passes when every required table is present', async () => {
  const result = await verifyDatabaseSchema({
    async query() {
      return { rows: REQUIRED_TABLES.map((table_name) => ({ table_name })) };
    },
  });

  assert.deepEqual(result, { ok: true, missingTables: [] });
});

test('verifyDatabaseSchema reports missing tables such as request_rate_limits', async () => {
  const presentTables = REQUIRED_TABLES.filter((name) => name !== 'request_rate_limits');
  const result = await verifyDatabaseSchema({
    async query() {
      return { rows: presentTables.map((table_name) => ({ table_name })) };
    },
  });

  assert.equal(result.ok, false);
  assert.deepEqual(result.missingTables, ['request_rate_limits']);
});

test('verifyDatabaseSchema reports a missing password reset codes table', async () => {
  const presentTables = REQUIRED_TABLES.filter((name) => name !== 'password_reset_codes');
  const result = await verifyDatabaseSchema({
    async query() {
      return { rows: presentTables.map((table_name) => ({ table_name })) };
    },
  });

  assert.deepEqual(result.missingTables, ['password_reset_codes']);
});

test('readiness handler returns 200 when schema is complete and 503 when tables are missing or DB fails', async () => {
  const completeRes = createMockResponse();
  await createReadinessHandler({
    database: {
      async query() {
        return { rows: REQUIRED_TABLES.map((table_name) => ({ table_name })) };
      },
    },
  })({}, completeRes);

  assert.equal(completeRes.statusCode, 200);
  assert.deepEqual(completeRes.body, { status: 'ok', database: 'connected' });

  const incompleteRes = createMockResponse();
  await createReadinessHandler({
    database: {
      async query() {
        return { rows: [] };
      },
    },
  })({}, incompleteRes);

  assert.equal(incompleteRes.statusCode, 503);
  assert.equal(incompleteRes.body.database, 'schema_incomplete');
  assert.deepEqual(incompleteRes.body.missingTables, [...REQUIRED_TABLES]);

  const unavailableRes = createMockResponse();
  await createReadinessHandler({
    database: {
      async query() {
        throw new Error('connection refused');
      },
    },
    logError: () => {},
  })({}, unavailableRes);

  assert.equal(unavailableRes.statusCode, 503);
  assert.deepEqual(unavailableRes.body, { status: 'error', database: 'unavailable' });
});

test('configureAppSecurity disables x-powered-by and enforces no-store cache header on /api', () => {
  const app = express();
  configureAppSecurity(app);

  assert.equal(app.get('x-powered-by'), false);

  // Express 5 does not expose the mount path reliably on middleware layers,
  // so locate the /api layer behaviorally: it is the one setting no-store.
  let apiLayer = null;
  let res = null;
  let nextCalled = false;
  for (const layer of app.router.stack) {
    if (layer.route !== undefined || layer.handle?.length !== 3) continue;
    const candidateRes = createMockResponse();
    let candidateNext = false;
    layer.handle({}, candidateRes, () => { candidateNext = true; });
    if (candidateRes.headers['Cache-Control'] === 'no-store') {
      apiLayer = layer;
      res = candidateRes;
      nextCalled = candidateNext;
      break;
    }
  }
  assert.ok(apiLayer, 'expected /api security middleware layer');
  assert.equal(nextCalled, true);
  assert.equal(res.headers['Cache-Control'], 'no-store');
});
