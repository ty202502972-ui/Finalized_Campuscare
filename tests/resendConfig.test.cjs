const test = require('node:test');
const assert = require('node:assert/strict');
const { getResendConfig, sendResendEmail } = require('../config/resend.cjs');

test('getResendConfig rejects missing and example credentials', () => {
  assert.equal(getResendConfig({}), null);
  assert.equal(getResendConfig({
    RESEND_API_KEY: 're_replace-with-your-resend-api-key',
    RESEND_FROM: 'CampusCare <no-reply@example.com>',
  }), null);
});

test('getResendConfig accepts a key and verified sender', () => {
  assert.deepEqual(getResendConfig({
    RESEND_API_KEY: 're_test_key',
    RESEND_FROM: 'CampusCare <no-reply@campuscare.edu.ph>',
  }), {
    apiKey: 're_test_key',
    from: 'CampusCare <no-reply@campuscare.edu.ph>',
  });
});

test('sendResendEmail posts the expected authenticated email request', async () => {
  let request;
  const result = await sendResendEmail({
    apiKey: 're_test_key',
    from: 'CampusCare <no-reply@campuscare.edu.ph>',
    to: 'student@wmsu.edu.ph',
    subject: 'Verification code',
    text: 'Code: 123456',
  }, async (url, options) => {
    request = { url, options };
    return { ok: true, async json() { return { id: 'email_test_id' }; } };
  });

  assert.equal(request.url, 'https://api.resend.com/emails');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.headers.Authorization, 'Bearer re_test_key');
  assert.deepEqual(JSON.parse(request.options.body), {
    from: 'CampusCare <no-reply@campuscare.edu.ph>',
    to: 'student@wmsu.edu.ph',
    subject: 'Verification code',
    text: 'Code: 123456',
  });
  assert.deepEqual(result, { id: 'email_test_id' });
});

test('sendResendEmail reports unsuccessful provider responses', async () => {
  await assert.rejects(
    sendResendEmail({
      apiKey: 're_test_key',
      from: 'CampusCare <no-reply@campuscare.edu.ph>',
      to: 'student@wmsu.edu.ph',
      subject: 'Verification code',
      text: 'Code: 123456',
    }, async () => ({
      ok: false,
      status: 422,
      async json() { return { message: 'Sender domain is not verified' }; },
    })),
    /status 422\. Sender domain is not verified/,
  );
});
