const nodemailer = require('nodemailer');
const { isGmailAddress } = require('./passwordReset.cjs');
const GMAIL_APP_PASSWORD_PATTERN = /^[a-z\d]{16}$/i;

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
  const transporter = createTransport({
    service: 'gmail',
    auth: { user, pass: appPassword },
  });

  return transporter.sendMail({
    from: `CampusCare <${user}>`,
    to,
    subject,
    text,
  });
};

module.exports = { getGmailSmtpConfig, sendGmailEmail };
