const { sendGmailEmail } = require('./gmailSmtp.cjs');
const { sendResendEmail } = require('./resend.cjs');
const { sendBrevoEmail } = require('./brevo.cjs');
const { getGmailApiConfig, sendGmailApiEmail } = require('./gmailApi.cjs');
const { getGmailSmtpConfig } = require('./gmailSmtp.cjs');
const { getResendConfig } = require('./resend.cjs');
const { getBrevoConfig } = require('./brevo.cjs');

// OTP email is sent to the account's WMSU email address on file.
// Provider order is configurable because hosting matters:
// - 'gmail' (default): Gmail API first when OAuth is configured; otherwise
//   Gmail SMTP, then the HTTPS APIs as fallbacks.
// - 'resend': Resend (HTTPS) first — needs a verified sending domain.
// - 'brevo': Brevo (HTTPS) first — single verified sender identity,
//   no custom domain needed; the practical choice on Render's free
//   tier, which blocks outbound SMTP ports 25/465/587 entirely.
const PROVIDER_ORDER = ['gmail', 'resend', 'brevo'];

const getEmailProviderConfig = (env = process.env) => ({
  gmailApiConfig: getGmailApiConfig(env),
  gmailConfig: getGmailSmtpConfig(env),
  resendConfig: getResendConfig(env),
  brevoConfig: getBrevoConfig(env),
});

const sendOtpEmail = async (
  {
    gmailApiConfig,
    gmailConfig,
    resendConfig,
    brevoConfig,
    to,
    subject,
    text,
  },
  senders = {},
  options = {},
) => {
  const preferredRaw = options.preferredProvider ?? process.env.OTP_EMAIL_PROVIDER;
  const preferred = typeof preferredRaw === 'string'
    ? preferredRaw.trim().toLowerCase()
    : '';
  const order = PROVIDER_ORDER.includes(preferred)
    ? [preferred, ...PROVIDER_ORDER.filter((name) => name !== preferred)]
    : [...PROVIDER_ORDER];

  const attemptsByName = {
    gmail: gmailApiConfig
      ? {
        name: 'Gmail API',
        send: () => (senders.sendGmailApiEmail || sendGmailApiEmail)({
          ...gmailApiConfig,
          to,
          subject,
          text,
        }),
      }
      : gmailConfig
      ? {
        name: 'Gmail',
        send: () => (senders.sendGmailEmail || sendGmailEmail)({
          user: gmailConfig.user,
          appPassword: gmailConfig.appPassword,
          to,
          subject,
          text,
        }),
      }
      : null,
    resend: resendConfig
      ? {
        name: 'Resend',
        send: () => (senders.sendResendEmail || sendResendEmail)({
          apiKey: resendConfig.apiKey,
          from: resendConfig.from,
          to,
          subject,
          text,
        }),
      }
      : null,
    brevo: brevoConfig
      ? {
        name: 'Brevo',
        send: () => (senders.sendBrevoEmail || sendBrevoEmail)({
          apiKey: brevoConfig.apiKey,
          from: brevoConfig.from,
          to,
          subject,
          text,
        }),
      }
      : null,
  };

  const attempts = order.map((name) => attemptsByName[name]).filter(Boolean);

  let lastError;
  for (const attempt of attempts) {
    try {
      return await attempt.send();
    } catch (error) {
      lastError = error;
      console.error(`OTP delivery via ${attempt.name} failed:`, error.message);
    }
  }

  if (lastError) throw lastError;
  throw new Error('No email provider configured for OTP delivery. Configure RESEND_API_KEY and RESEND_FROM, BREVO_API_KEY and BREVO_FROM, or GMAIL_USER and GMAIL_APP_PASSWORD.');
};

const sendPasswordResetEmail = sendOtpEmail;

module.exports = {
  getEmailProviderConfig,
  sendOtpEmail,
  sendPasswordResetEmail,
};
