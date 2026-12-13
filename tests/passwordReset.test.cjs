const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createPasswordResetCode,
  hashPasswordResetCode,
  isGmailAddress,
  isWmsuEmailAddress,
  verifyPasswordResetCode,
} = require('../config/passwordReset.cjs');
const { getGmailSmtpConfig, sendGmailEmail } = require('../config/gmailSmtp.cjs');
const { sendOtpEmail, sendPasswordResetEmail } = require('../config/passwordResetEmail.cjs');

test('Gmail sender validation accepts only gmail.com addresses', () => {
  assert.equal(isGmailAddress('campuscare-sender@gmail.com'), true);
  assert.equal(isGmailAddress('Sender@GMAIL.COM'), true);
  assert.equal(isGmailAddress('student@wmsu.edu.ph'), false);
  assert.equal(isGmailAddress('student@example.com'), false);
  assert.equal(isGmailAddress('not-an-email'), false);
  assert.equal(isGmailAddress(null), false);
});

test('OTP recipients are WMSU addresses', () => {
  assert.equal(isWmsuEmailAddress('student.name@wmsu.edu.ph'), true);
  assert.equal(isWmsuEmailAddress('Student@WMSU.EDU.PH'), true);
  assert.equal(isWmsuEmailAddress('student@gmail.com'), false);
  assert.equal(isWmsuEmailAddress('student@example.com'), false);
  assert.equal(isWmsuEmailAddress('not-an-email'), false);
  assert.equal(isWmsuEmailAddress(null), false);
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
    to: 'student@wmsu.edu.ph',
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
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
  assert.deepEqual(message, {
    from: 'CampusCare <campuscare@gmail.com>',
    to: 'student@wmsu.edu.ph',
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
    to: 'student@wmsu.edu.ph',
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
    to: 'student@wmsu.edu.ph',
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
    to: 'student@wmsu.edu.ph',
    subject: 'Password reset code',
    text: 'Code: 123456',
  }, {
    async sendGmailEmail() {
      gmailUsed = true;
    },
    async sendResendEmail() {
      resendUsed = true;
    },
  }, { preferredProvider: 'gmail' });

  assert.equal(gmailUsed, true);
  assert.equal(resendUsed, false);
});

test('password reset email rejects when no provider is configured', async () => {
  await assert.rejects(
    sendPasswordResetEmail({
      gmailConfig: null,
      resendConfig: null,
      to: 'student@wmsu.edu.ph',
      subject: 'Password reset code',
      text: 'Code: 123456',
    }),
    /No email provider configured/,
  );
});

test('OTP email falls back to Resend when Gmail delivery fails', async () => {
  let gmailAttempted = false;
  let resendMessage;
  const result = await sendOtpEmail({
    gmailConfig: { user: 'sender@gmail.com', appPassword: 'abcdefghijklmnop' },
    resendConfig: { apiKey: 're_test_key', from: 'CampusCare <care@example.org>' },
    to: 'student@wmsu.edu.ph',
    subject: 'CampusCare password reset code',
    text: 'Code: 123456',
  }, {
    async sendGmailEmail() {
      gmailAttempted = true;
      throw new Error('Gmail SMTP unavailable');
    },
    async sendResendEmail(payload) {
      resendMessage = payload;
      return { id: 'resend-message-id' };
    },
  });

  assert.equal(gmailAttempted, true);
  assert.equal(resendMessage.to, 'student@wmsu.edu.ph');
  assert.deepEqual(result, { id: 'resend-message-id' });
});

test('OTP email propagates the Gmail failure when no fallback is configured', async () => {
  await assert.rejects(
    sendOtpEmail({
      gmailConfig: { user: 'sender@gmail.com', appPassword: 'abcdefghijklmnop' },
      resendConfig: null,
      to: 'student@wmsu.edu.ph',
      subject: 'CampusCare password reset code',
      text: 'Code: 123456',
    }, {
      async sendGmailEmail() {
        throw new Error('Gmail SMTP unavailable');
      },
    }),
    /Gmail SMTP unavailable/,
  );
});

test('OTP email prefers Resend when configured (Render free tier blocks SMTP)', async () => {
  let resendAttempted = false;
  let gmailMessage;
  const result = await sendOtpEmail({
    gmailConfig: { user: 'sender@gmail.com', appPassword: 'abcdefghijklmnop' },
    resendConfig: { apiKey: 're_test_key', from: 'CampusCare <care@example.org>' },
    to: 'student@wmsu.edu.ph',
    subject: 'CampusCare password reset code',
    text: 'Code: 123456',
  }, {
    async sendResendEmail() {
      resendAttempted = true;
      throw new Error('Resend unavailable');
    },
    async sendGmailEmail(payload) {
      gmailMessage = payload;
      return { messageId: 'gmail-fallback-id' };
    },
  }, { preferredProvider: 'resend' });

  assert.equal(resendAttempted, true);
  assert.equal(gmailMessage.to, 'student@wmsu.edu.ph');
  assert.deepEqual(result, { messageId: 'gmail-fallback-id' });
});

test('OTP code hashes are peppered when a hash secret is configured', () => {
  const secret = 'test-otp-hash-secret';
  const pepperedHash = hashPasswordResetCode('123456', secret);

  assert.notEqual(pepperedHash, hashPasswordResetCode('123456', ''));
  assert.equal(verifyPasswordResetCode('123456', pepperedHash, secret), true);
  assert.equal(verifyPasswordResetCode('123456', pepperedHash, 'other-secret'), false);
  assert.equal(verifyPasswordResetCode('123456', pepperedHash, ''), false);
});

test('password reset codes are zero-padded and stored as a digest, not the code', () => {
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
