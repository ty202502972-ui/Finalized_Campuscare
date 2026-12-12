const test = require('node:test');
const assert = require('node:assert/strict');
const createRequestRateLimiter = require('../middleware/requestRateLimit.cjs');

const createResponse = () => ({
  headers: {},
  statusCode: 200,
  body: null,
  set(name, value) {
    this.headers[name] = value;
    return this;
  },
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

test('rate limiter continues while the request count is within the limit', async () => {
  const calls = [];
  const limiter = createRequestRateLimiter({
    database: {
      async query(...args) {
        calls.push(args);
        return { rows: [{ request_count: 2, retry_after_seconds: 60 }] };
      },
    },
    action: 'login',
    limit: 3,
    windowMs: 90000,
    getIdentity: (req) => req.body.identifier,
  });
  const req = { ip: '192.0.2.1', body: { identifier: 'student@wmsu.edu.ph' } };
  const res = createResponse();
  let nextCalled = false;

  await limiter(req, res, () => { nextCalled = true; });

  assert.equal(nextCalled, true);
  assert.equal(res.statusCode, 200);
  assert.match(calls[0][1][0], /^[a-f0-9]{64}$/);
  assert.equal(calls[0][1][0].includes('student'), false);
  assert.equal(calls[0][1][1], 'login');
});

test('rate limiter returns 429 with a retry interval after the limit is exceeded', async () => {
  const limiter = createRequestRateLimiter({
    database: {
      async query() {
        return { rows: [{ request_count: 4, retry_after_seconds: 37 }] };
      },
    },
    action: 'register',
    limit: 3,
    windowMs: 3600000,
  });
  const res = createResponse();
  let nextCalled = false;

  await limiter({ ip: '192.0.2.2', body: {} }, res, () => { nextCalled = true; });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 429);
  assert.equal(res.headers['Retry-After'], '37');
  assert.match(res.body.message, /wait/i);
});

test('rate limiter fails closed with an explicit service error when storage fails', async (t) => {
  t.mock.method(console, 'error', () => {});
  const limiter = createRequestRateLimiter({
    database: {
      async query() {
        throw new Error('database unavailable');
      },
    },
    action: 'login',
    limit: 3,
    windowMs: 60000,
  });
  const res = createResponse();
  let nextCalled = false;

  await limiter({ ip: '192.0.2.3', body: {} }, res, () => { nextCalled = true; });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 503);
});
