require('../config/loadEnv.cjs');

const bcrypt = require('bcryptjs');
const db = require('../config/db.cjs');

const [id, fullName, email, role = 'student', departmentArg] = process.argv.slice(2);
const departmentId = departmentArg === undefined ? null : Number(departmentArg);
const password = process.env.CAMPUSCARE_PROVISION_PASSWORD;
const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

const validInput = (
  typeof id === 'string' &&
  /^[a-zA-Z0-9-]{1,20}$/.test(id) &&
  typeof fullName === 'string' &&
  fullName.trim().length > 0 &&
  fullName.trim().length <= 100 &&
  /^[^\s@]+@wmsu\.edu\.ph$/i.test(normalizedEmail) &&
  ['student', 'admin', 'superadmin'].includes(role) &&
  (role === 'superadmin'
    ? normalizedEmail === 'superadmin@wmsu.edu.ph'
    : normalizedEmail !== 'superadmin@wmsu.edu.ph') &&
  typeof password === 'string' &&
  password.length >= 8 &&
  Buffer.byteLength(password, 'utf8') <= 72 &&
  (departmentArg === undefined
    ? true
    : Number.isInteger(departmentId) && departmentId >= 1)
);

const provisionAccount = async () => {
  if (!validInput) {
    throw new Error(
      'Usage: npm run account:add -- <id> "<full name>" <wmsu-email> [student|admin|superadmin] [department-id]. Superadmin must use superadmin@wmsu.edu.ph. Set CAMPUSCARE_PROVISION_PASSWORD to an 8-72 byte password first.'
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const client = await db.connect();
  let transactionStarted = false;
  try {
    await client.query('BEGIN');
    transactionStarted = true;
    await client.query(
      `INSERT INTO users
         (id, full_name, email, password_hash, role, department_id, is_active, must_change_password)
       VALUES ($1, $2, $3, $4, $5, $7, TRUE, $6)`,
      [id.trim(), fullName.trim(), normalizedEmail, passwordHash, role, role !== 'student', departmentId]
    );
    if (role === 'admin' || role === 'superadmin') {
      await client.query(
        `INSERT INTO admin_audit_log
           (actor_user_id, actor_role, action, target_type, target_id)
         VALUES (NULL, 'system', $1, $2, $3)`,
        [
          role === 'superadmin' ? 'superadmin_account_bootstrapped' : 'admin_account_created',
          role === 'superadmin' ? 'superadmin_account' : 'admin_account',
          id.trim(),
        ],
      );
    }
    await client.query('COMMIT');
    transactionStarted = false;
  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Account provisioning rollback error:', rollbackError);
      }
    }
    throw error;
  } finally {
    client.release();
  }
  console.log(`Provisioned ${role} account ${id.trim()}.`);
};

provisionAccount()
  .catch((error) => {
    const message = error.constraint === 'users_single_active_superadmin_idx'
      ? 'An active Super Admin account already exists.'
      : error.code === '23505'
        ? 'That ID or email is already in use.'
        : error.code === '23503'
          ? 'That department does not exist.'
          : error.message;
    console.error('Account provisioning failed:', message);
    process.exitCode = 1;
  })
  .finally(() => db.end());