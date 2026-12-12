const { createHash, randomBytes } = require('node:crypto');
const db = require('../config/db.cjs');
const {
  SESSION_TTL_MS,
  clearSessionCookieOptions,
  getSessionCookieName,
  parseSessionIdFromCookieHeader,
  sessionCookieOptions,
} = require('../config/sessionCookieConfig.cjs');

const SESSION_COOKIE_NAME = getSessionCookieName();

const hashSessionId = (sessionId) => createHash('sha256').update(sessionId).digest('hex');

const getSessionId = (req) => parseSessionIdFromCookieHeader(req.headers.cookie, SESSION_COOKIE_NAME);

const setSessionCookie = (res, sessionId) => {
  res.cookie(SESSION_COOKIE_NAME, sessionId, sessionCookieOptions());
};

const clearSessionCookie = (res) => {
  res.clearCookie(SESSION_COOKIE_NAME, clearSessionCookieOptions());
};

const createSession = async (userId) => {
  const sessionId = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.query('DELETE FROM user_sessions WHERE expires_at <= CURRENT_TIMESTAMP');
  await db.query(
    `INSERT INTO user_sessions (token_hash, user_id, expires_at)
     VALUES ($1, $2, $3)`,
    [hashSessionId(sessionId), userId, expiresAt]
  );

  return sessionId;
};

const rotateUserSessions = async (userId, queryClient = db) => {
  const sessionId = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await queryClient.query('DELETE FROM user_sessions WHERE user_id = $1', [userId]);
  await queryClient.query(
    `INSERT INTO user_sessions (token_hash, user_id, expires_at)
     VALUES ($1, $2, $3)`,
    [hashSessionId(sessionId), userId, expiresAt],
  );

  return sessionId;
};

const destroySession = async (req) => {
  const sessionId = getSessionId(req);
  if (!sessionId) return;

  await db.query('DELETE FROM user_sessions WHERE token_hash = $1', [hashSessionId(sessionId)]);
};

const authenticateSession = async (req, res, next) => {
  const sessionId = getSessionId(req);
  if (!sessionId) {
    clearSessionCookie(res);
    return res.status(401).json({ message: 'A valid session is required.' });
  }

  try {
    const result = await db.query(
      `SELECT u.id, u.full_name, u.email, u.role, u.department_id,
              u.is_active, u.must_change_password,
              u.email_verified_at, u.cor_status, u.cor_submitted_at,
              u.cor_document->>'name' AS cor_file_name, d.name AS department
       FROM user_sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN departments d ON d.id = u.department_id
       WHERE s.token_hash = $1 AND s.expires_at > CURRENT_TIMESTAMP AND u.is_active = TRUE
       LIMIT 1`,
      [hashSessionId(sessionId)]
    );
    const user = result.rows[0];

    if (!user) {
      clearSessionCookie(res);
      return res.status(401).json({ message: 'Your session has expired. Please log in again.' });
    }

    req.user = {
      id: user.id,
      role: user.role,
      department_id: user.department_id,
      must_change_password: user.must_change_password,
    };
    req.sessionUser = user;
    const requestPath = req.originalUrl.split('?')[0];
    if (
      user.must_change_password
      && !['/api/auth/session', '/api/auth/logout', '/api/auth/password/change'].includes(requestPath)
    ) {
      return res.status(403).json({
        code: 'PASSWORD_CHANGE_REQUIRED',
        message: 'Change your temporary password before continuing.',
      });
    }
    return next();
  } catch (error) {
    console.error('Session authentication error:', error);
    return res.status(500).json({ message: 'Unable to verify your session.' });
  }
};

module.exports = {
  authenticateSession,
  clearSessionCookie,
  createSession,
  destroySession,
  getSessionId,
  rotateUserSessions,
  setSessionCookie,
};
