const { sendGmailEmail } = require('./gmailSmtp.cjs');
const { sendResendEmail } = require('./resend.cjs');
const { getGmailApiConfig, sendGmailApiEmail } = require('./gmailApi.cjs');
const { getGmailSmtpConfig } = require('./gmailSmtp.cjs');
const { getResendConfig } = require('./resend.cjs');

const getEmailProviderConfig = (env = process.env) => ({
  gmailApiConfig: getGmailApiConfig(env),
  gmailConfig: getGmailSmtpConfig(env),
  resendConfig: getResendConfig(env),
});

const sendCampusCareEmail = async (
  { gmailApiConfig, gmailConfig, resendConfig, to, subject, text },
  senders = {},
) => {
  if (gmailApiConfig) {
    const send = senders.sendGmailApiEmail || sendGmailApiEmail;
    return send({ ...gmailApiConfig, to, subject, text });
  }

  if (gmailConfig) {
    const send = senders.sendGmailEmail || sendGmailEmail;
    return send({
      user: gmailConfig.user,
      appPassword: gmailConfig.appPassword,
      to,
      subject,
      text,
    });
  }

  if (resendConfig) {
    const send = senders.sendResendEmail || sendResendEmail;
    return send({
      apiKey: resendConfig.apiKey,
      from: resendConfig.from,
      to,
      subject,
      text,
    });
  }

  throw new Error('No email provider configured for password recovery.');
};

module.exports = {
  getEmailProviderConfig,
  sendCampusCareEmail,
  sendPasswordResetEmail: sendCampusCareEmail,
};
