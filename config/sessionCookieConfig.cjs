const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const SESSION_ID_PATTERN = /^[A-Za-z0-9_-]{43}$/;

const getSessionCookieName = (nodeEnv = process.env.NODE_ENV) => (
  nodeEnv === 'production'
    ? '__Host-campuscare.sid'
    : 'campuscare.sid'
);

const sessionCookieOptions = (nodeEnv = process.env.NODE_ENV) => ({
  httpOnly: true,
  secure: nodeEnv === 'production',
  sameSite: 'lax',
  path: '/',
  maxAge: SESSION_TTL_MS,
});

const clearSessionCookieOptions = (nodeEnv = process.env.NODE_ENV) => {
  const options = sessionCookieOptions(nodeEnv);
  delete options.maxAge;
  return options;
};

const parseSessionIdFromCookieHeader = (
  cookieHeader,
  cookieName = getSessionCookieName(),
) => {
  if (typeof cookieHeader !== 'string' || !cookieHeader) {
    return null;
  }

  const cookies = cookieHeader.split(';');
  const sessionCookie = cookies
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${cookieName}=`));

  if (!sessionCookie) return null;

  const sessionId = sessionCookie.slice(cookieName.length + 1);
  return SESSION_ID_PATTERN.test(sessionId) ? sessionId : null;
};

module.exports = {
  SESSION_ID_PATTERN,
  SESSION_TTL_MS,
  clearSessionCookieOptions,
  getSessionCookieName,
  parseSessionIdFromCookieHeader,
  sessionCookieOptions,
};
