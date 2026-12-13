const test = require('node:test');
const assert = require('node:assert/strict');
const { getResendConfig } = require('../config/resend.cjs');
const { getBrevoConfig, sendBrevoEmail } = require('../config/brevo.cjs');
const { sendOtpEmail } = require('../config/passwordResetEmail.cjs');
const { sessionCookieOptions } = require('../config/sessionCookieConfig.cjs');
const { createCorsProtection, parseAllowedOrigins } = require('../middleware/corsProtection.cjs');

test('getResendConfig rejects the your-verified-domain placeholder sender', () => {
  assert.equal(getResendConfig({
    RESEND_API_KEY: 're_test_key',
    RESEND_FROM: 'CampusCare <sender@your-verified-domain.com>',
  }), null);
});

test('getBrevoConfig accepts a verified sender identity and rejects placeholders', () => {
  assert.equal(getBrevoConfig({}), null);
  assert.equal(getBrevoConfig({
    BREVO_API_KEY: 'xkeysib-test',
    BREVO_FROM: 'sender@your-verified-domain.com',
  }), null);
  assert.deepEqual(getBrevoConfig({
    BREVO_API_KEY: 'xkeysib-test',
    BREVO_FROM: 'CampusCare@Gmail.com',
  }), { apiKey: 'xkeysib-test', from: 'campuscare@gmail.com' });
});

test('sendBrevoEmail posts the expected authenticated email request', async () => {
  let request;
  const result = await sendBrevoEmail({
    apiKey: 'xkeysib-test',
    from: 'sender@gmail.com',
    to: 'student@wmsu.edu.ph',
    subject: 'Verification code',
    text: 'Code: 123456',
  }, async (url, options) => {
    request = { url, options };
    return { ok: true, async json() { return { messageId: 'brevo-test-id' }; } };
  });

  assert.equal(request.url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(request.options.headers['api-key'], 'xkeysib-test');
  assert.deepEqual(JSON.parse(request.options.body), {
    sender: { email: 'sender@gmail.com', name: 'CampusCare' },
    to: [{ email: 'student@wmsu.edu.ph' }],
    subject: 'Verification code',
    textContent: 'Code: 123456',
  });
  assert.deepEqual(result, { messageId: 'brevo-test-id' });
});

test('OTP email prefers Brevo when configured (Render free tier, no domain)', async () => {
  const brevoMessage = await sendOtpEmail({
    gmailConfig: { user: 'sender@gmail.com', appPassword: 'abcdefghijklmnop' },
    resendConfig: null,
    brevoConfig: { apiKey: 'xkeysib-test', from: 'sender@gmail.com' },
    to: 'student@wmsu.edu.ph',
    subject: 'CampusCare verification code',
    text: 'Code: 123456',
  }, {
    async sendBrevoEmail(payload) {
      return { brevoPayload: payload };
    },
    async sendGmailEmail() {
      throw new Error('Gmail must not be attempted first');
    },
  }, { preferredProvider: 'brevo' });

  assert.equal(brevoMessage.brevoPayload.from, 'sender@gmail.com');
  assert.equal(brevoMessage.brevoPayload.to, 'student@wmsu.edu.ph');
});

test('session cookie defaults to Lax and opts into None+Secure cross-site', () => {
  assert.equal(sessionCookieOptions('production', {}).sameSite, 'lax');
  const crossSite = sessionCookieOptions('production', { SESSION_COOKIE_SAMESITE: 'none' });
  assert.equal(crossSite.sameSite, 'none');
  assert.equal(crossSite.secure, true);
  // Invalid values fall back to the stricter default.
  assert.equal(sessionCookieOptions('production', { SESSION_COOKIE_SAMESITE: 'bogus' }).sameSite, 'lax');
});

const mockReqRes = (method, origin) => {
  const req = {
    method,
    get(name) {
      return name.toLowerCase() === 'origin' ? origin : undefined;
    },
  };
  const res = {
    headers: {},
    statusCode: null,
    ended: false,
    set(name, value) {
      this.headers[name] = value;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    end() {
      this.ended = true;
      return this;
    },
  };
  return { req, res };
};

test('CORS reflects only allowlisted origins and answers preflight', () => {
  const cors = createCorsProtection({ allowedOrigins: ['https://campuscare.vercel.app'] });
  let nextCalled = false;

  const allowed = mockReqRes('GET', 'https://campuscare.vercel.app');
  cors(allowed.req, allowed.res, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.equal(allowed.res.headers['Access-Control-Allow-Origin'], 'https://campuscare.vercel.app');
  assert.equal(allowed.res.headers['Access-Control-Allow-Credentials'], 'true');
  assert.equal(allowed.res.ended, false);

  const preflight = mockReqRes('OPTIONS', 'https://campuscare.vercel.app');
  cors(preflight.req, preflight.res, () => { nextCalled = false; });
  assert.equal(preflight.res.statusCode, 204);
  assert.equal(preflight.res.ended, true);

  const disallowed = mockReqRes('GET', 'https://evil.example.com');
  nextCalled = false;
  cors(disallowed.req, disallowed.res, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.equal(disallowed.res.headers['Access-Control-Allow-Origin'], undefined);

  const { req, res } = mockReqRes('GET', undefined);
  nextCalled = false;
  cors(req, res, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
});

test('parseAllowedOrigins trims whitespace and trailing slashes', () => {
  assert.deepEqual(
    parseAllowedOrigins(' https://a.vercel.app/, https://b.example.com '),
    ['https://a.vercel.app', 'https://b.example.com'],
  );
  assert.deepEqual(parseAllowedOrigins(undefined), []);
});
