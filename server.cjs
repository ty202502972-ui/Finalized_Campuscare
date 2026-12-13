require('./config/loadEnv.cjs');

const express = require('express');
const path = require('node:path');
const db = require('./config/db.cjs');
const logDatabaseError = require('./config/dbError.cjs');
const authRoutes = require('./routes/authRoutes.cjs');
const complaintRoutes = require('./routes/complaintRoutes.cjs');
const noticeRoutes = require('./routes/noticeRoutes.cjs');
const settingsRoutes = require('./routes/settingsRoutes.cjs');
const csrfProtection = require('./middleware/csrfProtection.cjs');
const { authenticateSession, authorizeRoles } = require('./middleware/authMiddleware.cjs');
const { ADMIN_ROLES } = require('./middleware/rolePermissions.cjs');
const {
  apiErrorHandler,
  apiNotFoundHandler,
  configureAppSecurity,
  createReadinessHandler,
  verifyDatabaseSchema,
} = require('./config/schemaReadiness.cjs');

const app = express();
const distDirectory = path.join(__dirname, 'dist');
const requireAdmin = [authenticateSession, authorizeRoles(...ADMIN_ROLES)];
configureAppSecurity(app);
app.use('/api', csrfProtection);
app.use(express.json({ limit: '3mb' }));

app.use('/api/auth', authRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/notices', noticeRoutes);
app.use('/api/settings', settingsRoutes);

const readinessHandler = createReadinessHandler({ database: db, logError: logDatabaseError });
app.get('/api/health/live', (_req, res) => res.json({ status: 'ok' }));
app.get('/api/health/ready', readinessHandler);
app.get('/api/health', readinessHandler);

require('./routes/AnalyticsRoutes.cjs')({ app, pool: db, requireAdmin });

app.use('/api', apiNotFoundHandler);
// Baseline hardening for the SPA shell and static assets. The API carries its
// own stricter headers in configureAppSecurity(); these directives are safe
// for static content and close clickjacking/framing exposure on the portal UI.
app.use((_req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'DENY');
  res.set('Referrer-Policy', 'no-referrer');
  res.set('Content-Security-Policy', "frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  next();
});
app.use(express.static(distDirectory));
app.use((req, res, next) => {
  if (req.method !== 'GET' || req.path.startsWith('/api/')) {
    return next();
  }

  return res.sendFile(path.join(distDirectory, 'index.html'), (error) => {
    if (error) next(error);
  });
});

app.use(apiErrorHandler);

const port = Number(process.env.PORT || 5000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.');
}

const cleanupExpiredRecords = async () => {
  await db.query('DELETE FROM user_sessions WHERE expires_at <= CURRENT_TIMESTAMP');
  await db.query('DELETE FROM email_verification_codes WHERE expires_at <= CURRENT_TIMESTAMP');
  await db.query('DELETE FROM password_reset_codes WHERE expires_at <= CURRENT_TIMESTAMP');
  await db.query(
    `DELETE FROM request_rate_limits
     WHERE updated_at <= CURRENT_TIMESTAMP - INTERVAL '1 day'`,
  );
};

db.query('SELECT 1')
  .then(async () => {
    const schema = await verifyDatabaseSchema(db).catch((error) => {
      logDatabaseError('Startup schema verification failed', error);
      return { ok: false, missingTables: ['unknown'] };
    });
    if (!schema.ok) {
      console.error(
        `Warning: database schema is incomplete (missing: ${schema.missingTables.join(', ')}). Run npm run db:init.`,
      );
    }
    cleanupExpiredRecords().catch((error) => {
      logDatabaseError('Expired authentication record cleanup failed', error);
    });
    const cleanupInterval = setInterval(() => {
      cleanupExpiredRecords().catch((error) => {
        logDatabaseError('Expired authentication record cleanup failed', error);
      });
    }, 60 * 60 * 1000);
    cleanupInterval.unref();
    app.listen(port, () => {
      console.log(`CampusCare API listening on port ${port}; PostgreSQL connected.`);
    });
  })
  .catch(async (error) => {
    logDatabaseError('Unable to start CampusCare API because PostgreSQL is unavailable', error);
    await db.end();
    process.exitCode = 1;
  });