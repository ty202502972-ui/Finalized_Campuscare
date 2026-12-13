const { sendGmailEmail } = require('./gmailSmtp.cjs');
const { sendResendEmail } = require('./resend.cjs');

const sendPasswordResetEmail = async (
  { gmailConfig, resendConfig, to, subject, text },
  senders = {},
) => {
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

module.exports = { sendPasswordResetEmail };
