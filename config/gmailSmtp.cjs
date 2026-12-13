const fs = require('node:fs');
const nodemailer = require('nodemailer');
const { isGmailAddress } = require('./passwordReset.cjs');
const GMAIL_APP_PASSWORD_PATTERN = /^[a-z\d]{16}$/i;

// Test/dummy-trial hook: when explicitly enabled outside production,
// outgoing OTP mail is captured to a local JSON-lines file instead of
// being sent via Gmail, so dummy-account trials can read the delivered
// code without touching Gmail or a real mailbox. NEVER enable this in
// production: the capture file would contain live OTP codes.
const getCaptureFilePath = () => {
  if (process.env.NODE_ENV === 'production') return '';
  if (process.env.CAMPUSCARE_CAPTURE_OTP_EMAILS !== '1') return '';
  return typeof process.env.CAMPUSCARE_OTP_CAPTURE_FILE === 'string'
    ? process.env.CAMPUSCARE_OTP_CAPTURE_FILE.trim()
    : '';
};

const getGmailSmtpConfig = (env = process.env) => {
  const user = typeof env.GMAIL_USER === 'string' ? env.GMAIL_USER.trim().toLowerCase() : '';
  const appPassword = typeof env.GMAIL_APP_PASSWORD === 'string'
    ? env.GMAIL_APP_PASSWORD.replace(/\s/g, '')
    : '';

  if (!isGmailAddress(user) || !GMAIL_APP_PASSWORD_PATTERN.test(appPassword)) {
    return null;
  }

  return { user, appPassword };
};

const sendGmailEmail = async (
  { user, appPassword, to, subject, text },
  createTransport = nodemailer.createTransport,
) => {
  const mail = {
    from: `CampusCare <${user}>`,
    to,
    subject,
    text,
  };

  const captureFilePath = createTransport === nodemailer.createTransport
    ? getCaptureFilePath()
    : '';
  if (captureFilePath) {
    const result = await createTransport({ jsonTransport: true }).sendMail(mail);
    fs.appendFileSync(captureFilePath, `${JSON.stringify(mail)}\n`, 'utf8');
    return result;
  }

  // Short timeouts so a blocked/unreachable SMTP port (e.g. Render's
  // free tier, which blocks 465/587) fails fast and the caller can fall
  // back to another provider instead of hanging the OTP request.
  const transporter = createTransport({
    service: 'gmail',
    auth: { user, pass: appPassword },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });

  return transporter.sendMail(mail);
};

module.exports = { getGmailSmtpConfig, sendGmailEmail };
