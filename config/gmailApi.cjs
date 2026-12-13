const { google } = require('googleapis');
const { isGmailAddress } = require('./passwordReset.cjs');

const GMAIL_SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send';

const getGmailApiConfig = (env = process.env) => {
  const user = typeof env.GMAIL_USER === 'string' ? env.GMAIL_USER.trim().toLowerCase() : '';
  const clientId = typeof env.GMAIL_OAUTH_CLIENT_ID === 'string'
    ? env.GMAIL_OAUTH_CLIENT_ID.trim()
    : '';
  const clientSecret = typeof env.GMAIL_OAUTH_CLIENT_SECRET === 'string'
    ? env.GMAIL_OAUTH_CLIENT_SECRET.trim()
    : '';
  const refreshToken = typeof env.GMAIL_OAUTH_REFRESH_TOKEN === 'string'
    ? env.GMAIL_OAUTH_REFRESH_TOKEN.trim()
    : '';

  if (!isGmailAddress(user) || !clientId || !clientSecret || !refreshToken) return null;
  return { user, clientId, clientSecret, refreshToken };
};

const safeHeaderValue = (value) => String(value || '').replace(/[\r\n]+/g, ' ').trim();

const encodeSubject = (subject) => {
  const value = safeHeaderValue(subject);
  if (/[^\x20-\x7E]/.test(value)) {
    return `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`;
  }
  return value;
};

const sendGmailApiEmail = async ({ user, clientId, clientSecret, refreshToken, to, subject, text }) => {
  const recipient = typeof to === 'string' ? to.trim() : '';
  if (!/^\S+@\S+\.\S+$/.test(recipient) || /[\r\n]/.test(recipient)) {
    throw new Error('Gmail API email recipient is invalid.');
  }

  const oauthClient = new google.auth.OAuth2(clientId, clientSecret);
  oauthClient.setCredentials({ refresh_token: refreshToken });
  const gmail = google.gmail({ version: 'v1', auth: oauthClient });
  const body = Buffer.from(String(text || ''), 'utf8').toString('base64');
  const mimeMessage = [
    `From: CampusCare <${user}>`,
    `To: ${recipient}`,
    `Subject: ${encodeSubject(subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    body,
  ].join('\r\n');
  const raw = Buffer.from(mimeMessage, 'utf8').toString('base64url');

  try {
    return await gmail.users.messages.send({
      userId: 'me',
      requestBody: { raw },
    });
  } catch (error) {
    const status = Number(error?.response?.status || error?.code);
    const statusText = Number.isInteger(status) ? ` (HTTP ${status})` : '';
    throw new Error(`Gmail API could not send the email${statusText}. Check OAuth access and sender settings.`);
  }
};

module.exports = {
  GMAIL_SEND_SCOPE,
  getGmailApiConfig,
  sendGmailApiEmail,
};
