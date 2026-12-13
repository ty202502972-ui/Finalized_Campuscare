// Verify the PostgreSQL connection configured in .env (DATABASE_URL or DB_*).
// This is the PowerShell-friendly equivalent of the guide's `psql -c "\dt"`
// check — no psql install required, and it never prints the connection string.
require('../config/loadEnv.cjs');

const EXPECTED_TABLES = [
  'complaints',
  'complaint_activity',
  'users',
  'departments',
  'user_sessions',
  'student_messages',
  'system_settings',
];

(async () => {
  let db;
  try {
    db = require('../config/db.cjs');
  } catch (error) {
    console.error(`[FAIL] Database is not configured: ${error.message}`);
    console.error('Set DATABASE_URL in .env (see connect-local.ps1), then re-run this check.');
    process.exitCode = 1;
    return;
  }

  try {
    await db.query('SELECT 1');
    const { rows } = await db.query(
      `SELECT table_name
         FROM information_schema.tables
        WHERE table_schema = 'public'
        ORDER BY table_name`,
    );
    const tables = rows.map((row) => row.table_name);
    const missing = EXPECTED_TABLES.filter((name) => !tables.includes(name));

    console.log('[OK] PostgreSQL connection succeeded.');
    console.log(`Tables in public schema (${tables.length}): ${tables.join(', ') || '(none)'}`);
    if (missing.length > 0) {
      console.log(`Missing CampusCare tables: ${missing.join(', ')}`);
      console.log('Run: npm run db:init');
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(`[FAIL] Could not connect to PostgreSQL: ${error.message}`);
    console.error('Check DATABASE_URL (host, password, and ?sslmode=require for Render/Neon/Supabase external URLs).');
    process.exitCode = 1;
  } finally {
    await db.end();
  }
})();
