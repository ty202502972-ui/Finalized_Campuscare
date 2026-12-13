const REQUIRED_TABLES = Object.freeze([
  'departments',
  'users',
  'email_verification_codes',
  'password_reset_codes',
  'user_sessions',
  'request_rate_limits',
  'admin_audit_log',
  'complaints',
  'complaint_activity',
  'student_messages',
  'system_settings',
]);

/**
 * Verify all tables required by the CampusCare API exist in the public schema.
 */
const verifyDatabaseSchema = async (database) => {
  if (!database || typeof database.query !== 'function') {
    throw new TypeError('A database client with a query method is required.');
  }

  const result = await database.query(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema = 'public'
       AND table_name = ANY($1::text[])`,
    [REQUIRED_TABLES],
  );
  const existingTables = new Set((result.rows || []).map((row) => row.table_name));
  const missingTables = REQUIRED_TABLES.filter((table) => !existingTables.has(table));

  return {
    ok: missingTables.length === 0,
    missingTables,
  };
};

/**
 * Create the /api/health/ready Express handler checking connectivity and schema completeness.
 */
const createReadinessHandler = ({ database, logError = console.error }) => async (_req, res) => {
  try {
    const schema = await verifyDatabaseSchema(database);
    if (!schema.ok) {
      return res.status(503).json({
        status: 'error',
        database: 'schema_incomplete',
        missingTables: schema.missingTables,
      });
    }
    return res.json({ status: 'ok', database: 'connected' });
  } catch (error) {
    logError('Health check database error', error);
    return res.status(503).json({ status: 'error', database: 'unavailable' });
  }
};

/**
 * Apply baseline Express HTTP hardening shared by server startup and tests.
 */
const configureAppSecurity = (app) => {
  app.disable('x-powered-by');
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.set('Content-Security-Policy', "default-src 'none'");
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'no-referrer');
    res.set('X-Frame-Options', 'SAMEORIGIN');
    next();
  });
};

/**
 * Final Express error handler: JSON responses for API errors (including
 * malformed-JSON body-parser failures) without leaking stack traces.
 */
const apiErrorHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  const isParseError = error?.type === 'entity.parse.failed' || error instanceof SyntaxError;
  if (isParseError) {
    return res.status(400).json({ message: 'The request body is not valid JSON.' });
  }
  if (error?.type === 'entity.too.large') {
    return res.status(413).json({ message: 'The request body is too large.' });
  }
  console.error('Unhandled request error:', error);
  return res.status(500).json({ message: 'Something went wrong. Please try again later.' });
};

const apiNotFoundHandler = (_req, res) => {
  return res.status(404).json({ message: 'The requested API endpoint was not found.' });
};

module.exports = {
  REQUIRED_TABLES,
  apiErrorHandler,
  apiNotFoundHandler,
  configureAppSecurity,
  createReadinessHandler,
  verifyDatabaseSchema,
};
