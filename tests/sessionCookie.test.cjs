const test = require('node:test');
const assert = require('node:assert/strict');
const {
  SESSION_TTL_MS,
  clearSessionCookieOptions,
  getSessionCookieName,
  parseSessionIdFromCookieHeader,
  sessionCookieOptions,
} = require('../config/sessionCookieConfig.cjs');

test('session cookie naming and flags enforce secure defaults in production and dev', () => {
  assert.equal(getSessionCookieName('production'), '__Host-campuscare.sid');
  assert.equal(getSessionCookieName('development'), 'campuscare.sid');

  const prodOptions = sessionCookieOptions('production');
  assert.deepEqual(prodOptions, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_MS,
  });

  const devOptions = sessionCookieOptions('development');
  assert.deepEqual(devOptions, {
    httpOnly: true,
    secure: false,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_MS,
  });

  const clearOptions = clearSessionCookieOptions('production');
  assert.equal('maxAge' in clearOptions, false);
  assert.equal(clearOptions.httpOnly, true);
  assert.equal(clearOptions.secure, true);
});

test('parseSessionIdFromCookieHeader validates 43-char base64url session tokens', () => {
  const validToken = 'A'.repeat(42) + '_';
  assert.equal(
    parseSessionIdFromCookieHeader(`theme=light; campuscare.sid=${validToken}; foo=bar`, 'campuscare.sid'),
    validToken,
  );
  assert.equal(
    parseSessionIdFromCookieHeader('campuscare.sid=too-short', 'campuscare.sid'),
    null,
  );
  assert.equal(
    parseSessionIdFromCookieHeader(`campuscare.sid=${validToken}`, '__Host-campuscare.sid'),
    null,
  );
  assert.equal(parseSessionIdFromCookieHeader(undefined, 'campuscare.sid'), null);
});
