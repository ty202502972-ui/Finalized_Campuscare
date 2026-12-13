// Brevo (formerly Sendinblue) HTTPS email API as an alternative OTP
// provider. Unlike Resend's free tier, Brevo accepts a single verified
// sender identity (any mailbox you own, e.g. a Gmail address verified
// from its inbox) with no custom domain required, which makes it the
// practical choice for a school project hosted on Render's free tier
// (SMTP ports blocked, so Gmail SMTP cannot be used there either).
// Free plan: 300 emails/day over the HTTP API.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isPlaceholder = (value) => (
  /example\.(?:com|org|net)|replace-with|your[-_]?verified[-_]?domain|your[-_]?domain|placeholder/i.test(value)
);

const getBrevoConfig = (env = process.env) => {
  const apiKey = typeof env.BREVO_API_KEY === 'string' ? env.BREVO_API_KEY.trim() : '';
  const from = typeof env.BREVO_FROM === 'string' ? env.BREVO_FROM.trim().toLowerCase() : '';

  if (!apiKey || !from || !EMAIL_PATTERN.test(from) || isPlaceholder(apiKey) || isPlaceholder(from)) {
    return null;
  }

  return { apiKey, from };
};

const sendBrevoEmail = async ({ apiKey, from, to, subject, text }, fetchImpl = fetch) => {
  const response = await fetchImpl('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender: { email: from, name: 'CampusCare' },
      to: [{ email: to }],
      subject,
      textContent: text,
    }),
  });

  if (!response.ok) {
    let details = '';
    try {
      const body = await response.json();
      if (typeof body.message === 'string') details = ` ${body.message}`;
    } catch {
      // The provider may return a non-JSON error body.
    }
    throw new Error(`Brevo API request failed with status ${response.status}.${details}`);
  }

  return response.json();
};

module.exports = { getBrevoConfig, sendBrevoEmail };
