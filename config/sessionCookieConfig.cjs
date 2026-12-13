const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const SESSION_ID_PATTERN = /^[A-Za-z0-9_-]{43}$/;

const getSessionCookieName = (nodeEnv = process.env.NODE_ENV) => (
  nodeEnv === 'production'
    ? '__Host-campuscare.sid'
    : 'campuscare.sid'
);

// Cross-origin deployments (frontend on Vercel, API on Render) need
// SameSite=None; browsers only send cookies cross-site with credentials
// when SameSite=None and Secure. Same-origin deployments keep the
// stricter default of Lax. Opt in with SESSION_COOKIE_SAMESITE=none.
const getSessionSameSite = (env = process.env) => {
  const value = typeof env.SESSION_COOKIE_SAMESITE === 'string'
    ? env.SESSION_COOKIE_SAMESITE.trim().toLowerCase()
    : '';
  return ['lax', 'strict', 'none'].includes(value) ? value : 'lax';
};

const sessionCookieOptions = (nodeEnv = process.env.NODE_ENV, env = process.env) => {
  const sameSite = getSessionSameSite(env);
  return {
    httpOnly: true,
    // SameSite=None is rejected by browsers without Secure, and the
    // __Host- prefix in production also requires it.
    secure: nodeEnv === 'production' || sameSite === 'none',
    sameSite,
    path: '/',
    maxAge: SESSION_TTL_MS,
  };
};

const clearSessionCookieOptions = (nodeEnv = process.env.NODE_ENV, env = process.env) => {
  const options = sessionCookieOptions(nodeEnv, env);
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
  getSessionSameSite,
  parseSessionIdFromCookieHeader,
  sessionCookieOptions,
};
