const { Pool } = require('pg');
const logDatabaseError = require('./dbError.cjs');

const connectionString = process.env.DATABASE_URL;
const missingSettings = ['DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD']
  .filter((name) => !process.env[name]);

if (!connectionString && missingSettings.length > 0) {
  throw new Error(`Database configuration is incomplete. Set DATABASE_URL or ${missingSettings.join(', ')}.`);
}

// External free PostgreSQL providers (e.g. Neon, Supabase) require TLS;
// local and same-network (Render internal) connections do not. Opt in
// via ?sslmode=require on DATABASE_URL, or DB_SSL=require with the
// discrete DB_* settings.
const getSslConfig = () => {
  if (connectionString) {
    try {
      const mode = new URL(connectionString).searchParams.get('sslmode');
      if (mode === 'require') return { rejectUnauthorized: false };
      if (mode === 'verify-ca' || mode === 'verify-full') return { rejectUnauthorized: true };
    } catch {
      // Not a parseable URL; fall through to no-SSL default below.
    }
    return undefined;
  }
  return process.env.DB_SSL === 'require' ? { rejectUnauthorized: false } : undefined;
};

const ssl = getSslConfig();

const pool = new Pool(connectionString
  ? { connectionString, ...(ssl ? { ssl } : {}) }
  : {
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT),
      database: process.env.DB_NAME,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      connectionTimeoutMillis: 5000,
      ...(ssl ? { ssl } : {}),
    });

pool.on('error', (error) => {
  logDatabaseError('Unexpected PostgreSQL pool error', error);
});

module.exports = pool;