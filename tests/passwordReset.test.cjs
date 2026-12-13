const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createPasswordResetCode,
  hashPasswordResetCode,
  isGmailAddress,
  verifyPasswordResetCode,
} = require('../config/passwordReset.cjs');
const { getGmailSmtpConfig, sendGmailEmail } = require('../config/gmailSmtp.cjs');
const { sendPasswordResetEmail } = require('../config/passwordResetEmail.cjs');

test('password recovery accepts Gmail addresses but not other email domains', () => {
  assert.equal(isGmailAddress('student.name+reset@gmail.com'), true);
  assert.equal(isGmailAddress('Student@GMAIL.COM'), true);
  assert.equal(isGmailAddress('student@wmsu.edu.ph'), false);
  assert.equal(isGmailAddress('student@example.com'), false);
  assert.equal(isGmailAddress('not-an-email'), false);
  assert.equal(isGmailAddress(null), false);
});

test('getGmailSmtpConfig rejects missing or placeholder credentials', () => {
  assert.equal(getGmailSmtpConfig({}), null);
  assert.equal(getGmailSmtpConfig({
    GMAIL_USER: 'campuscare@gmail.com',
    GMAIL_APP_PASSWORD: 'replace-with-app-password',
  }), null);
  assert.equal(getGmailSmtpConfig({
    GMAIL_USER: 'sender@example.com',
    GMAIL_APP_PASSWORD: 'abcdefghijklmnop',
  }), null);
});

test('getGmailSmtpConfig normalizes Gmail credentials and app-password spaces', () => {
  assert.deepEqual(getGmailSmtpConfig({
    GMAIL_USER: 'CampusCare@GMAIL.COM',
    GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop',
  }), {
    user: 'campuscare@gmail.com',
    appPassword: 'abcdefghijklmnop',
  });
});

test('sendGmailEmail uses Gmail SMTP and sends with the configured account', async () => {
  let transportOptions;
  let message;
  const result = await sendGmailEmail({
    user: 'campuscare@gmail.com',
    appPassword: 'abcdefghijklmnop',
    to: 'student@gmail.com',
    subject: 'Password reset code',
    text: 'Code: 123456',
  }, (options) => {
    transportOptions = options;
    return {
      async sendMail(mail) {
        message = mail;
        return { messageId: 'test-message-id' };
      },
    };
  });

  assert.deepEqual(transportOptions, {
    service: 'gmail',
    auth: { user: 'campuscare@gmail.com', pass: 'abcdefghijklmnop' },
  });
  assert.deepEqual(message, {
    from: 'CampusCare <campuscare@gmail.com>',
    to: 'student@gmail.com',
    subject: 'Password reset code',
    text: 'Code: 123456',
  });
  assert.deepEqual(result, { messageId: 'test-message-id' });
});

test('password reset email uses Resend when Gmail SMTP is not configured', async () => {
  let message;
  const result = await sendPasswordResetEmail({
    gmailConfig: null,
    resendConfig: { apiKey: 're_test_key', from: 'CampusCare <care@example.org>' },
    to: 'student@gmail.com',
    subject: 'Password reset code',
    text: 'Code: 123456',
  }, {
    async sendResendEmail(payload) {
      message = payload;
      return { id: 'test-message-id' };
    },
  });

  assert.deepEqual(message, {
    apiKey: 're_test_key',
    from: 'CampusCare <care@example.org>',
    to: 'student@gmail.com',
    subject: 'Password reset code',
    text: 'Code: 123456',
  });
  assert.deepEqual(result, { id: 'test-message-id' });
});

test('password reset email prefers Gmail SMTP when both providers are configured', async () => {
  let gmailUsed = false;
  let resendUsed = false;
  await sendPasswordResetEmail({
    gmailConfig: { user: 'sender@gmail.com', appPassword: 'abcdefghijklmnop' },
    resendConfig: { apiKey: 're_test_key', from: 'CampusCare <care@example.org>' },
    to: 'student@gmail.com',
    subject: 'Password reset code',
    text: 'Code: 123456',
  }, {
    async sendGmailEmail() {
      gmailUsed = true;
    },
    async sendResendEmail() {
      resendUsed = true;
    },
  });

  assert.equal(gmailUsed, true);
  assert.equal(resendUsed, false);
});

test('password reset email rejects when no provider is configured', async () => {
  await assert.rejects(
    sendPasswordResetEmail({
      gmailConfig: null,
      resendConfig: null,
      to: 'student@gmail.com',
      subject: 'Password reset code',
      text: 'Code: 123456',
    }),
    /No email provider configured/,
  );
});

test('password reset codes are zero-padded and stored as a SHA-256 digest', () => {
  const reset = createPasswordResetCode(() => 42);

  assert.equal(reset.code, '000042');
  assert.equal(reset.hash, hashPasswordResetCode(reset.code));
  assert.equal(reset.hash.includes(reset.code), false);
});

test('password reset code verification rejects mismatches and malformed input', () => {
  const hash = hashPasswordResetCode('123456');

  assert.equal(verifyPasswordResetCode('123456', hash), true);
  assert.equal(verifyPasswordResetCode('123457', hash), false);
  assert.equal(verifyPasswordResetCode('12345', hash), false);
  assert.equal(verifyPasswordResetCode('123456', 'invalid'), false);
});
