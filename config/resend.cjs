const isPlaceholder = (value) => (
  /example\.(?:com|org|net)|replace-with|your-resend|your[-_]?verified[-_]?domain|your[-_]?domain|placeholder/i.test(value)
);

const getResendConfig = (env = process.env) => {
  const apiKey = typeof env.RESEND_API_KEY === 'string' ? env.RESEND_API_KEY.trim() : '';
  const from = typeof env.RESEND_FROM === 'string' ? env.RESEND_FROM.trim() : '';

  if (!apiKey || !from || isPlaceholder(apiKey) || isPlaceholder(from)) {
    return null;
  }

  return { apiKey, from };
};

const sendResendEmail = async ({ apiKey, from, to, subject, text }, fetchImpl = fetch) => {
  const response = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to, subject, text }),
  });

  if (!response.ok) {
    let details = '';
    try {
      const body = await response.json();
      if (typeof body.message === 'string') details = ` ${body.message}`;
    } catch {
      // The provider may return a non-JSON error body.
    }
    throw new Error(`Resend API request failed with status ${response.status}.${details}`);
  }

  return response.json();
};

module.exports = { getResendConfig, sendResendEmail };
