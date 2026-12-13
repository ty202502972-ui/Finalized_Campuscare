require('../config/loadEnv.cjs');

const bcrypt = require('bcryptjs');
const db = require('../config/db.cjs');
const { ACCOUNTS, ACCOUNT_IDS } = require('../tests/e2e/accounts.cjs');

/**
 * Seed (or remove) the throwaway Playwright accounts in tests/e2e/accounts.cjs.
 *
 *   Seed:  CAMPUSCARE_E2E_SEED=1 npm run e2e:seed    (PowerShell: $env:CAMPUSCARE_E2E_SEED=1; npm run e2e:seed)
 *   Clean: CAMPUSCARE_E2E_SEED=1 npm run e2e:clean -- --clean   (deletes only the e2e ids + their complaints/sessions)
 *
 * Guards (fail closed):
 *   - CAMPUSCARE_E2E_SEED=1 is always required, so a stray `npm run` can never seed.
 *   - NODE_ENV=production additionally requires CAMPUSCARE_E2E_ALLOW_PRODUCTION=1.
 * Note that a non-production NODE_ENV can still point at a REMOTE database
 * (e.g. the Neon DATABASE_URL in .env): the accounts are real rows there.
 * They are disposable and self-identifying — run `e2e:clean` when done.
 */

const assertAllowed = () => {
  if (process.env.CAMPUSCARE_E2E_SEED !== '1') {
    throw new Error(
      'Refusing to touch the database: set CAMPUSCARE_E2E_SEED=1 first '
      + '(PowerShell: $env:CAMPUSCARE_E2E_SEED=1; npm run e2e:seed).',
    );
  }
  if (process.env.NODE_ENV === 'production' && process.env.CAMPUSCARE_E2E_ALLOW_PRODUCTION !== '1') {
    throw new Error(
      'Refusing to seed throwaway accounts with NODE_ENV=production. '
      + 'Set CAMPUSCARE_E2E_ALLOW_PRODUCTION=1 only for a deliberate, disposable test database.',
    );
  }
};

const seedAccounts = async (client) => {
  for (const account of ACCOUNTS) {
    const passwordHash = await bcrypt.hash(account.password, 12);
    await client.query(
      `INSERT INTO users (
         id, full_name, email, password_hash, role, department_id,
         is_active, must_change_password, is_submission_blocked,
         email_verified_at, cor_status, cor_submitted_at
       ) VALUES ($1, $2, $3, $4, $5, NULL, $6, $7, $8,
                 CASE WHEN $9 THEN CURRENT_TIMESTAMP ELSE NULL END,
                 $10,
                 CASE WHEN $11 THEN CURRENT_TIMESTAMP ELSE NULL END)
       ON CONFLICT (id) DO UPDATE SET
         full_name = EXCLUDED.full_name,
         email = EXCLUDED.email,
         password_hash = EXCLUDED.password_hash,
         role = EXCLUDED.role,
         department_id = NULL,
         is_active = EXCLUDED.is_active,
         must_change_password = EXCLUDED.must_change_password,
         is_submission_blocked = EXCLUDED.is_submission_blocked,
         email_verified_at = EXCLUDED.email_verified_at,
         cor_status = EXCLUDED.cor_status,
         cor_submitted_at = EXCLUDED.cor_submitted_at`,
      [
        account.id,
        account.fullName,
        account.email,
        passwordHash,
        account.role,
        account.isActive,
        account.mustChangePassword,
        account.submissionBlocked,
        account.emailVerified,
        account.corStatus,
        account.corSubmitted,
      ],
    );
    // A re-seed must invalidate cookies from earlier runs (saved
    // storageState files, or a password changed by the must-change test).
    await client.query('DELETE FROM user_sessions WHERE user_id = $1', [account.id]);
    console.log(`  seeded ${account.role.padEnd(11)} ${account.id}  ${account.email}`);
  }
};

const cleanAccounts = async (client) => {
  // complaint_activity cascades from complaints; sessions cascade from
  // users, but delete explicitly so the counts below are honest.
  const complaints = await client.query('DELETE FROM complaints WHERE user_id = ANY($1::varchar[])', [ACCOUNT_IDS]);
  const sessions = await client.query('DELETE FROM user_sessions WHERE user_id = ANY($1::varchar[])', [ACCOUNT_IDS]);
  const users = await client.query('DELETE FROM users WHERE id = ANY($1::varchar[])', [ACCOUNT_IDS]);
  console.log(`  deleted ${complaints.rowCount} complaint(s), ${sessions.rowCount} session(s), ${users.rowCount} user(s)`);
};

const main = async () => {
  assertAllowed();
  const clean = process.argv.includes('--clean');
  const client = await db.connect();
  let transactionOpen = false;
  try {
    await client.query('BEGIN');
    transactionOpen = true;
    if (clean) {
      await cleanAccounts(client);
    } else {
      await seedAccounts(client);
    }
    await client.query('COMMIT');
    transactionOpen = false;
    console.log(clean ? 'E2E accounts removed.' : `Seeded ${ACCOUNTS.length} throwaway E2E accounts.`);
  } catch (error) {
    if (transactionOpen) {
      try { await client.query('ROLLBACK'); } catch { /* keep original error */ }
    }
    throw error;
  } finally {
    client.release();
    await db.end();
  }
};

main().catch((error) => {
  console.error('seedE2eAccounts failed:', error.code === '23505' ? 'an e2e email/id already belongs to a different account.' : error.message);
  process.exitCode = 1;
});
