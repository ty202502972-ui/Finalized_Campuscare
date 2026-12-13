const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('node:crypto');
const db = require('../config/db.cjs');
const { verifyBcryptPassword } = require('../config/passwordAuth.cjs');
const {
  getEmailProviderConfig,
  sendOtpEmail,
} = require('../config/passwordResetEmail.cjs');
const {
  createPasswordResetCode,
  hashPasswordResetCode,
  isWmsuEmailAddress,
  verifyPasswordResetCode,
} = require('../config/passwordReset.cjs');
const createRequestRateLimiter = require('../middleware/requestRateLimit.cjs');
const { requireSuperAdmin } = require('../middleware/authMiddleware.cjs');
const { ADMIN_ROLES, ROLES, canManageAccountRole } = require('../middleware/rolePermissions.cjs');
const {
  authenticateSession,
  clearSessionCookie,
  createSession,
  destroySession,
  setSessionCookie,
} = require('../middleware/sessionStore.cjs');

const router = express.Router();
const STUDENT_ID_PATTERN = /^\d{4}-?\d{4,5}$/;
const WMSU_EMAIL_PATTERN = /^[^\s@]+@wmsu\.edu\.ph$/i;
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_BYTES = 72;
const ACCOUNT_ID_PATTERN = /^[a-zA-Z0-9-]{1,20}$/;
const OTP_EXPIRY_MS = 10 * 60 * 1000;
const OTP_SEND_LIMIT = 5;
const OTP_MAX_ATTEMPTS = 5;
const PASSWORD_RESET_EXPIRY_MS = 15 * 60 * 1000;
const PASSWORD_RESET_MAX_ATTEMPTS = 5;
const SUPERADMIN_EMAIL = 'superadmin@wmsu.edu.ph';
const corAttachmentPattern = /^(data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,)[A-Za-z0-9+/]+={0,2}$/;
const limitLoginRequests = createRequestRateLimiter({
  database: db,
  action: 'login',
  limit: 10,
  windowMs: 15 * 60 * 1000,
  getIdentity: (req) => String(req.body?.identifier || req.body?.email || '')
    .trim()
    .toLowerCase()
    .slice(0, 120),
});
const limitRegistrationRequests = createRequestRateLimiter({
  database: db,
  action: 'registration',
  limit: 20,
  windowMs: 60 * 60 * 1000,
});
const limitPasswordResetRequests = createRequestRateLimiter({
  database: db,
  action: 'password_reset_request',
  limit: 5,
  windowMs: 60 * 60 * 1000,
  getIdentity: (req) => String(req.body?.email || '').trim().toLowerCase().slice(0, 120),
});
const limitPasswordResetAttempts = createRequestRateLimiter({
  database: db,
  action: 'password_reset_attempt',
  limit: 10,
  windowMs: 15 * 60 * 1000,
  getIdentity: (req) => String(req.body?.email || '').trim().toLowerCase().slice(0, 120),
});

const formatUser = (user) => ({
  id: user.id,
  full_name: user.full_name,
  email: user.email,
  role: user.role,
  department_id: user.department_id,
  department: user.department || null,
  email_verified_at: user.email_verified_at || null,
  emailVerified: Boolean(user.email_verified_at),
  cor_status: user.cor_status || 'pending',
  corStatus: user.cor_status || 'pending',
  cor_submitted_at: user.cor_submitted_at || null,
  corSubmitted: Boolean(user.cor_submitted_at),
  cor_file_name: user.cor_file_name || null,
  corFileName: user.cor_file_name || null,
  isActive: user.is_active !== false,
  mustChangePassword: Boolean(user.must_change_password),
});

router.get('/accounts', authenticateSession, requireSuperAdmin, async (_req, res) => {
  try {
    const result = await db.query(
      `SELECT id, full_name, email, role, is_active, created_at
       FROM users
       WHERE role = ANY($1::varchar[])
       ORDER BY full_name, id`,
      [[ROLES.ADMIN, ROLES.SUPERADMIN]],
    );
    return res.json({ accounts: result.rows });
  } catch (error) {
    console.error('Admin account list error:', error);
    return res.status(500).json({ message: 'Unable to load admin accounts.' });
  }
});

router.get('/students', authenticateSession, requireSuperAdmin, async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  if (search.length < 2 || search.length > 100) {
    return res.status(400).json({ message: 'Search with 2 to 100 characters.' });
  }

  try {
    const result = await db.query(
      `SELECT id, full_name, email, is_active
       FROM users
       WHERE role = $1
         AND (
           lower(id) = lower($2)
           OR left(lower(id), length($2)) = lower($2)
           OR strpos(lower(full_name), lower($2)) > 0
           OR strpos(lower(email), lower($2)) > 0
         )
       ORDER BY full_name, id
       LIMIT 25`,
      [ROLES.STUDENT, search],
    );
    return res.json({ students: result.rows });
  } catch (error) {
    console.error('Student account search error:', error);
    return res.status(500).json({ message: 'Unable to search student accounts.' });
  }
});

router.get('/accounts/audit', authenticateSession, requireSuperAdmin, async (_req, res) => {
  try {
    const result = await db.query(
      `SELECT audit.id, audit.action, audit.actor_role, audit.target_type,
              audit.target_id, audit.details, audit.created_at,
              audit.actor_user_id, actor.full_name AS actor_name,
              target.full_name AS target_name
       FROM admin_audit_log audit
       LEFT JOIN users actor ON actor.id = audit.actor_user_id
       LEFT JOIN users target ON target.id = audit.target_id
         AND audit.target_type IN ('admin_account', 'superadmin_account', 'student_account')
       ORDER BY audit.created_at DESC, audit.id DESC
       LIMIT 100`,
    );
    return res.json({ events: result.rows });
  } catch (error) {
    console.error('Account audit list error:', error);
    return res.status(500).json({ message: 'Unable to load the account audit log.' });
  }
});

router.get('/superadmin/overview', authenticateSession, requireSuperAdmin, async (_req, res) => {
  try {
    const result = await db.query(
      `SELECT COUNT(*)::int AS total_complaints,
              COUNT(*) FILTER (
                WHERE status NOT IN ('Resolved', 'Rejected', 'Withdrawn', 'Closed')
              )::int AS open_cases,
              COUNT(*) FILTER (WHERE status IN ('Resolved', 'Closed'))::int AS resolved_cases,
              (
                SELECT COUNT(*)::int
                FROM users
                WHERE role = $1 AND is_active = TRUE
              ) AS active_admins
       FROM complaints`,
      [ROLES.ADMIN],
    );
    const row = result.rows[0];
    return res.json({
      overview: {
        totalComplaints: row.total_complaints,
        openCases: row.open_cases,
        resolvedCases: row.resolved_cases,
        activeAdmins: row.active_admins,
      },
    });
  } catch (error) {
    console.error('Superadmin overview load error:', error);
    return res.status(500).json({ message: 'Unable to load the platform overview.' });
  }
});

router.post('/accounts', authenticateSession, requireSuperAdmin, async (req, res) => {
  const id = typeof req.body?.id === 'string' ? req.body.id.trim() : '';
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (
    !ACCOUNT_ID_PATTERN.test(id)
    || !fullName
    || fullName.length > 100
    || !WMSU_EMAIL_PATTERN.test(email)
    || email.length > 100
  ) {
    return res.status(400).json({
      message: 'Enter a valid account ID, full name, and WMSU email.',
    });
  }
  if (email === SUPERADMIN_EMAIL) {
    return res.status(400).json({ message: 'That email address is reserved for the Superadmin account.' });
  }

  const temporaryPassword = crypto.randomBytes(18).toString('base64url');
  let passwordHash;
  let client;
  let transactionStarted = false;
  try {
    passwordHash = await bcrypt.hash(temporaryPassword, 12);
    client = await db.connect();
    await client.query('BEGIN');
    transactionStarted = true;
    const result = await client.query(
      `INSERT INTO users
         (id, full_name, email, password_hash, role, department_id, is_active, must_change_password)
       VALUES ($1, $2, $3, $4, $5, NULL, TRUE, TRUE)
       RETURNING id, full_name, email, role, is_active, created_at`,
      [id, fullName, email, passwordHash, ROLES.ADMIN],
    );
    await client.query(
      `INSERT INTO admin_audit_log
         (actor_user_id, actor_role, action, target_type, target_id)
       VALUES ($1, $2, 'admin_account_created', 'admin_account', $3)`,
      [req.user.id, req.user.role, id],
    );
    await client.query('COMMIT');
    transactionStarted = false;
    return res.status(201).json({
      account: result.rows[0],
      temporaryPassword,
      message: 'Admin account created. Its password must be changed at first sign-in.',
    });
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Admin account creation rollback error:', rollbackError);
      }
    }
    if (error.code === '23505') {
      return res.status(409).json({ message: 'That account ID or email is already in use.' });
    }
    console.error('Admin account creation error:', error);
    return res.status(500).json({ message: 'Unable to create the admin account.' });
  } finally {
    if (client) client.release();
  }
});

router.patch('/accounts/:accountId/role', authenticateSession, requireSuperAdmin, async (req, res) => {
  const accountId = typeof req.params.accountId === 'string' ? req.params.accountId.trim() : '';
  const role = req.body?.role;
  if (!ACCOUNT_ID_PATTERN.test(accountId) || ![ROLES.ADMIN, ROLES.SUPERADMIN].includes(role)) {
    return res.status(400).json({ message: 'Provide a valid account ID and role.' });
  }
  if (!canManageAccountRole(req.user.role, role)) {
    return res.status(403).json({ message: 'You cannot assign that account role.' });
  }

  let client;
  let transactionStarted = false;
  try {
    client = await db.connect();
    await client.query('BEGIN');
    transactionStarted = true;
    const currentResult = await client.query(
      `SELECT id, full_name, email, role, is_active, created_at
       FROM users WHERE id = $1 AND role = ANY($2::varchar[]) FOR UPDATE`,
      [accountId, [ROLES.ADMIN, ROLES.SUPERADMIN]],
    );
    const account = currentResult.rows[0];
    if (!account) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(404).json({ message: 'Admin account not found.' });
    }
    if (account.role === role) {
      await client.query('COMMIT');
      transactionStarted = false;
      return res.json({ account });
    }
    const result = await client.query(
      `UPDATE users SET role = $1 WHERE id = $2
       RETURNING id, full_name, email, role, is_active, created_at`,
      [role, accountId],
    );
    await client.query('DELETE FROM user_sessions WHERE user_id = $1', [accountId]);
    await client.query(
      `INSERT INTO admin_audit_log
         (actor_user_id, actor_role, action, target_type, target_id, details)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
      [req.user.id, req.user.role, role === ROLES.SUPERADMIN ? 'admin_account_promoted' : 'superadmin_account_demoted',
        'superadmin_account', accountId, JSON.stringify({ previousRole: account.role, role })],
    );
    await client.query('COMMIT');
    transactionStarted = false;
    return res.json({ account: result.rows[0] });
  } catch (error) {
    if (client && transactionStarted) {
      try { await client.query('ROLLBACK'); } catch (rollbackError) {
        console.error('Account role update rollback error:', rollbackError);
      }
    }
    console.error('Account role update error:', error);
    return res.status(500).json({ message: 'Unable to update the account role.' });
  } finally {
    if (client) client.release();
  }
});

router.patch('/accounts/:accountId/active', authenticateSession, requireSuperAdmin, async (req, res) => {
  const accountId = typeof req.params.accountId === 'string' ? req.params.accountId.trim() : '';
  const isActive = req.body?.isActive;
  if (!ACCOUNT_ID_PATTERN.test(accountId) || typeof isActive !== 'boolean') {
    return res.status(400).json({ message: 'Provide a valid account ID and active status.' });
  }

  let client;
  let transactionStarted = false;
  try {
    client = await db.connect();
    await client.query('BEGIN');
    transactionStarted = true;
    const currentResult = await client.query(
      `SELECT id, full_name, email, role, is_active, created_at
       FROM users
       WHERE id = $1 AND role = $2
       FOR UPDATE`,
      [accountId, ROLES.ADMIN],
    );
    const currentAccount = currentResult.rows[0];
    if (!currentAccount) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(404).json({ message: 'Admin account not found.' });
    }

    if (currentAccount.is_active === isActive) {
      await client.query('COMMIT');
      transactionStarted = false;
      return res.json({ account: currentAccount });
    }

    if (!isActive) {
      const assignedCasesResult = await client.query(
        `SELECT COUNT(*)::int AS assigned_cases
         FROM complaints
         WHERE assigned_admin_id = $1
           AND status NOT IN ('Resolved', 'Rejected', 'Withdrawn', 'Closed')`,
        [accountId],
      );
      if (assignedCasesResult.rows[0].assigned_cases > 0) {
        await client.query('ROLLBACK');
        transactionStarted = false;
        return res.status(409).json({
          message: 'Reassign or close this administrator’s active complaints before deactivation.',
        });
      }
    }

    const result = await client.query(
      `UPDATE users
       SET is_active = $1
       WHERE id = $2 AND role = $3
       RETURNING id, full_name, email, role, is_active, created_at`,
      [isActive, accountId, ROLES.ADMIN],
    );
    if (!isActive) {
      await client.query('DELETE FROM user_sessions WHERE user_id = $1', [accountId]);
    }
    await client.query(
      `INSERT INTO admin_audit_log
         (actor_user_id, actor_role, action, target_type, target_id)
       VALUES ($1, $2, $3, 'admin_account', $4)`,
      [
        req.user.id,
        req.user.role,
        isActive ? 'admin_account_reactivated' : 'admin_account_deactivated',
        accountId,
      ],
    );
    await client.query('COMMIT');
    transactionStarted = false;
    return res.json({ account: result.rows[0] });
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Admin account status rollback error:', rollbackError);
      }
    }
    console.error('Admin account status update error:', error);
    return res.status(500).json({ message: 'Unable to update the admin account.' });
  } finally {
    if (client) client.release();
  }
});

router.post('/accounts/:accountId/reset-password', authenticateSession, requireSuperAdmin, async (req, res) => {
  const accountId = typeof req.params.accountId === 'string' ? req.params.accountId.trim() : '';
  if (!ACCOUNT_ID_PATTERN.test(accountId)) {
    return res.status(400).json({ message: 'Provide a valid admin account ID.' });
  }

  const temporaryPassword = crypto.randomBytes(18).toString('base64url');
  let passwordHash;
  let client;
  let transactionStarted = false;
  try {
    passwordHash = await bcrypt.hash(temporaryPassword, 12);
    client = await db.connect();
    await client.query('BEGIN');
    transactionStarted = true;
    const accountResult = await client.query(
      `SELECT id, full_name
       FROM users
       WHERE id = $1 AND role = $2
       FOR UPDATE`,
      [accountId, ROLES.ADMIN],
    );
    const account = accountResult.rows[0];
    if (!account) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(404).json({ message: 'Admin account not found.' });
    }

    await client.query(
      `UPDATE users
       SET password_hash = $1, must_change_password = TRUE
       WHERE id = $2 AND role = $3`,
      [passwordHash, accountId, ROLES.ADMIN],
    );
    await client.query('DELETE FROM user_sessions WHERE user_id = $1', [accountId]);
    await client.query(
      `INSERT INTO admin_audit_log
         (actor_user_id, actor_role, action, target_type, target_id, details)
       VALUES ($1, $2, 'admin_account_password_reset', 'admin_account', $3, $4::jsonb)`,
      [req.user.id, req.user.role, accountId, JSON.stringify({ mustChangePassword: true })],
    );
    await client.query('COMMIT');
    transactionStarted = false;
    return res.json({
      account,
      temporaryPassword,
      message: 'Password reset. The admin must change the temporary password at next sign-in.',
    });
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Admin password reset rollback error:', rollbackError);
      }
    }
    console.error('Admin password reset error:', error);
    return res.status(500).json({ message: 'Unable to reset the admin password.' });
  } finally {
    if (client) client.release();
  }
});

router.post('/students/:studentId/reset-password', authenticateSession, requireSuperAdmin, async (req, res) => {
  const studentId = typeof req.params.studentId === 'string' ? req.params.studentId.trim() : '';
  if (!STUDENT_ID_PATTERN.test(studentId)) {
    return res.status(400).json({ message: 'Provide a valid student ID.' });
  }

  const temporaryPassword = crypto.randomBytes(18).toString('base64url');
  let passwordHash;
  let client;
  let transactionStarted = false;
  try {
    passwordHash = await bcrypt.hash(temporaryPassword, 12);
    client = await db.connect();
    await client.query('BEGIN');
    transactionStarted = true;
    const studentResult = await client.query(
      `SELECT id, full_name
       FROM users
       WHERE id = $1 AND role = $2
       FOR UPDATE`,
      [studentId, ROLES.STUDENT],
    );
    const student = studentResult.rows[0];
    if (!student) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(404).json({ message: 'Student account not found.' });
    }

    await client.query(
      `UPDATE users
       SET password_hash = $1, must_change_password = TRUE
       WHERE id = $2 AND role = $3`,
      [passwordHash, studentId, ROLES.STUDENT],
    );
    await client.query('DELETE FROM user_sessions WHERE user_id = $1', [studentId]);
    await client.query(
      `INSERT INTO admin_audit_log
         (actor_user_id, actor_role, action, target_type, target_id, details)
       VALUES ($1, $2, 'student_account_password_reset', 'student_account', $3, $4::jsonb)`,
      [req.user.id, req.user.role, studentId, JSON.stringify({ mustChangePassword: true })],
    );
    await client.query('COMMIT');
    transactionStarted = false;
    return res.json({
      student,
      temporaryPassword,
      message: 'Password reset. The student must change the temporary password at next sign-in.',
    });
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Student password reset rollback error:', rollbackError);
      }
    }
    console.error('Student password reset error:', error);
    return res.status(500).json({ message: 'Unable to reset the student password.' });
  } finally {
    if (client) client.release();
  }
});

router.post('/password/change', authenticateSession, async (req, res) => {
  if (!req.user.must_change_password) {
    return res.status(409).json({ message: 'A temporary password change is not required for this account.' });
  }

  const currentPassword = typeof req.body?.currentPassword === 'string'
    ? req.body.currentPassword
    : '';
  const newPassword = typeof req.body?.newPassword === 'string'
    ? req.body.newPassword
    : '';
  if (
    !currentPassword
    || newPassword.length < PASSWORD_MIN_LENGTH
    || Buffer.byteLength(newPassword, 'utf8') > PASSWORD_MAX_BYTES
  ) {
    return res.status(400).json({
      message: 'Enter your temporary password and a new password between 8 and 72 bytes.',
    });
  }

  try {
    const result = await db.query(
      'SELECT password_hash FROM users WHERE id = $1 AND is_active = TRUE',
      [req.user.id],
    );
    if (!result.rows[0] || !(await bcrypt.compare(currentPassword, result.rows[0].password_hash))) {
      return res.status(400).json({ message: 'The temporary password is incorrect.' });
    }
    if (await bcrypt.compare(newPassword, result.rows[0].password_hash)) {
      return res.status(400).json({ message: 'Choose a password different from your temporary password.' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    const updated = await db.query(
      `UPDATE users
       SET password_hash = $1, must_change_password = FALSE
       WHERE id = $2 AND is_active = TRUE AND must_change_password = TRUE`,
      [passwordHash, req.user.id],
    );
    if (updated.rowCount !== 1) {
      return res.status(409).json({ message: 'Your temporary password was already changed. Sign in again.' });
    }
    return res.json({ message: 'Password changed successfully.' });
  } catch (error) {
    console.error('First-login password change error:', error);
    return res.status(500).json({ message: 'Unable to change your password.' });
  }
});

router.post('/verification/send', authenticateSession, async (req, res) => {
  if (req.user.role !== 'student') {
    return res.json({ message: 'Administrators do not require student email verification.' });
  }
  const emailProviderConfig = getEmailProviderConfig();
  if (!Object.values(emailProviderConfig).some(Boolean)) {
    return res.status(503).json({
      message: 'Email verification is unavailable. Configure Gmail API OAuth, Brevo, Resend, or Gmail SMTP settings.',
    });
  }

  try {
    const sendPermit = await db.query(
      `UPDATE users
       SET email_verification_send_count = CASE
             WHEN email_verification_send_window_started_at IS NULL
               OR email_verification_send_window_started_at <= CURRENT_TIMESTAMP - INTERVAL '1 hour'
             THEN 1
             ELSE email_verification_send_count + 1
           END,
           email_verification_send_window_started_at = CASE
             WHEN email_verification_send_window_started_at IS NULL
               OR email_verification_send_window_started_at <= CURRENT_TIMESTAMP - INTERVAL '1 hour'
             THEN CURRENT_TIMESTAMP
             ELSE email_verification_send_window_started_at
           END,
           email_verification_last_sent_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND role = 'student'
         AND (
           email_verification_last_sent_at IS NULL
           OR email_verification_last_sent_at <= CURRENT_TIMESTAMP - INTERVAL '1 minute'
         )
         AND (
           email_verification_send_window_started_at IS NULL
           OR email_verification_send_window_started_at <= CURRENT_TIMESTAMP - INTERVAL '1 hour'
           OR email_verification_send_count < $2
         )
       RETURNING id`,
      [req.user.id, OTP_SEND_LIMIT],
    );
    if (!sendPermit.rows[0]) {
      return res.status(429).json({
        message: 'Too many verification code requests. Wait before requesting another code.',
      });
    }

    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    const codeHash = hashPasswordResetCode(code);
    await db.query('DELETE FROM email_verification_codes WHERE user_id = $1', [req.user.id]);
    await db.query(
      `INSERT INTO email_verification_codes (user_id, code_hash, expires_at)
       VALUES ($1, $2, $3)`,
      [req.user.id, codeHash, new Date(Date.now() + OTP_EXPIRY_MS)],
    );

    try {
      await sendOtpEmail({
        ...emailProviderConfig,
        to: req.sessionUser.email,
        subject: 'CampusCare email verification code',
        text: `Your CampusCare verification code is ${code}. It expires in 10 minutes. If you did not request this, you can ignore this email.`,
      });
    } catch (error) {
      console.error('Verification email delivery error:', error);
      try {
        await db.query(
          'DELETE FROM email_verification_codes WHERE user_id = $1 AND code_hash = $2',
          [req.user.id, codeHash],
        );
      } catch (cleanupError) {
        console.error('Email verification code cleanup error:', cleanupError);
      }
      return res.status(503).json({
        message: 'The email provider could not deliver the code. Check the Gmail or Resend sender configuration.',
      });
    }
    return res.json({ message: 'A 6-digit verification code was sent to your WMSU email.' });
  } catch (error) {
    console.error('Email verification send error:', error);
    return res.status(500).json({ message: 'Unable to send the verification code.' });
  }
});

router.post('/verification/verify', authenticateSession, async (req, res) => {
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  if (!/^\d{6}$/.test(code)) {
    return res.status(400).json({ message: 'Enter the 6-digit verification code.' });
  }

  try {
    const codeHash = hashPasswordResetCode(code);
    const result = await db.query(
      `DELETE FROM email_verification_codes
       WHERE user_id = $1
         AND code_hash = $2
         AND expires_at > CURRENT_TIMESTAMP
       RETURNING id`,
      [req.user.id, codeHash],
    );
    if (!result.rows[0]) {
      const failedAttempt = await db.query(
        `UPDATE email_verification_codes
         SET failed_attempts = failed_attempts + 1
         WHERE user_id = $1
           AND expires_at > CURRENT_TIMESTAMP
           AND failed_attempts < $2
         RETURNING id, failed_attempts`,
        [req.user.id, OTP_MAX_ATTEMPTS],
      );
      if (failedAttempt.rows[0]?.failed_attempts >= OTP_MAX_ATTEMPTS) {
        await db.query(
          `DELETE FROM email_verification_codes
           WHERE id = $1 AND failed_attempts >= $2`,
          [failedAttempt.rows[0].id, OTP_MAX_ATTEMPTS],
        );
      }
      return res.status(400).json({ message: 'The verification code is invalid or expired.' });
    }

    await db.query(
      'UPDATE users SET email_verified_at = CURRENT_TIMESTAMP WHERE id = $1',
      [req.user.id],
    );
    const userResult = await db.query(
      `SELECT u.id, u.full_name, u.email, u.role, u.department_id, u.email_verified_at,
              u.cor_status, u.cor_submitted_at,
              u.cor_document->>'name' AS cor_file_name, d.name AS department
       FROM users u
       LEFT JOIN departments d ON d.id = u.department_id
       WHERE u.id = $1`,
      [req.user.id],
    );
    return res.json({ message: 'Email verified.', user: formatUser(userResult.rows[0]) });
  } catch (error) {
    console.error('Email verification error:', error);
    return res.status(500).json({ message: 'Unable to verify the email code.' });
  }
});

router.post('/cor', authenticateSession, async (req, res) => {
  if (req.user.role !== 'student') {
    return res.status(403).json({ message: 'Only student accounts can submit a COR.' });
  }
  const document = req.body?.document;
  if (
    !document
    || typeof document !== 'object'
    || typeof document.name !== 'string'
    || typeof document.type !== 'string'
    || typeof document.data !== 'string'
    || document.name.length > 255
    || document.data.length > 2.8 * 1024 * 1024
    || !corAttachmentPattern.test(document.data)
  ) {
    return res.status(400).json({
      message: 'Upload a JPEG, PNG, WebP, or PDF COR smaller than 2 MB.',
    });
  }

  try {
    await db.query(
      `UPDATE users
       SET cor_document = $1::jsonb,
           cor_status = 'pending',
           cor_submitted_at = CURRENT_TIMESTAMP,
           cor_reviewed_at = NULL,
           cor_reviewed_by = NULL
       WHERE id = $2`,
      [JSON.stringify(document), req.user.id],
    );
    return res.json({
      message: 'COR submitted for administrator approval.',
      corStatus: 'pending',
      corSubmitted: true,
      corFileName: document.name,
    });
  } catch (error) {
    console.error('COR submission error:', error);
    return res.status(500).json({ message: 'Unable to submit the COR.' });
  }
});

router.get('/cor', authenticateSession, async (req, res) => {
  if (req.user.role !== 'student') {
    return res.status(403).json({ message: 'Only students can view their own COR submission.' });
  }
  try {
    const result = await db.query(
      `SELECT cor_document
       FROM users
       WHERE id = $1 AND role = 'student'`,
      [req.user.id],
    );
    return res.json({ document: result.rows[0]?.cor_document || null });
  } catch (error) {
    console.error('COR load error:', error);
    return res.status(500).json({ message: 'Unable to load your submitted COR.' });
  }
});

router.get('/students/pending', authenticateSession, async (req, res) => {
  if (!ADMIN_ROLES.includes(req.user.role)) {
    return res.status(403).json({ message: 'Only administrators can review student verification records.' });
  }
  try {
    const result = await db.query(
      `SELECT id, full_name, email, email_verified_at, cor_status, cor_document,
              cor_submitted_at
       FROM users
       WHERE role = 'student'
         AND cor_document IS NOT NULL
       ORDER BY cor_submitted_at DESC NULLS LAST, full_name`
    );
    return res.json({ students: result.rows });
  } catch (error) {
    console.error('Pending student review list error:', error);
    return res.status(500).json({ message: 'Unable to load student verification records.' });
  }
});

router.get('/students/:studentId/portal-view', authenticateSession, async (req, res) => {
  if (!ADMIN_ROLES.includes(req.user.role)) {
    return res.status(403).json({ message: 'Only administrators can view a student portal preview.' });
  }

  const studentId = typeof req.params.studentId === 'string' ? req.params.studentId.trim() : '';
  if (!STUDENT_ID_PATTERN.test(studentId)) {
    return res.status(400).json({ message: 'Enter a valid student ID.' });
  }

  try {
    const studentResult = await db.query(
      `SELECT u.id, u.full_name, u.email, u.email_verified_at, u.cor_status,
              u.cor_submitted_at, u.cor_document->>'name' AS cor_file_name,
              u.is_active, u.is_submission_blocked, d.name AS department
       FROM users u
       LEFT JOIN departments d ON d.id = u.department_id
       WHERE u.id = $1 AND u.role = 'student'
       LIMIT 1`,
      [studentId],
    );
    const student = studentResult.rows[0];
    if (!student) {
      return res.status(404).json({ message: 'Student account not found.' });
    }

    const complaintPredicate = 'user_id = $1 OR (user_id IS NULL AND student_id = $1)';
    const [complaintsResult, summaryResult] = await Promise.all([
      db.query(
        `SELECT public_id, category, title, description, location, urgency,
                status, department, created_at, updated_at, resolved_at,
                attachment->>'name' AS attachment_name
         FROM complaints
         WHERE ${complaintPredicate}
         ORDER BY created_at DESC
         LIMIT 50`,
        [student.id],
      ),
      db.query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE lower(status) NOT IN ('resolved', 'closed', 'rejected', 'withdrawn'))::int AS open,
                COUNT(*) FILTER (WHERE lower(status) IN ('resolved', 'closed'))::int AS resolved
         FROM complaints
         WHERE ${complaintPredicate}`,
        [student.id],
      ),
    ]);

    return res.json({
      student,
      complaints: complaintsResult.rows,
      summary: summaryResult.rows[0],
    });
  } catch (error) {
    console.error('Student portal preview error:', error);
    return res.status(500).json({ message: 'Unable to load the student portal preview.' });
  }
});

router.patch('/students/:studentId/cor', authenticateSession, async (req, res) => {
  if (!ADMIN_ROLES.includes(req.user.role)) {
    return res.status(403).json({ message: 'Only administrators can review COR submissions.' });
  }
  const studentId = typeof req.params.studentId === 'string' ? req.params.studentId : '';
  const status = req.body?.status;
  if (!['approved', 'rejected'].includes(status)) {
    return res.status(400).json({ message: 'COR status must be approved or rejected.' });
  }
  try {
    const result = await db.query(
      `UPDATE users
       SET cor_status = $1,
           cor_reviewed_at = CURRENT_TIMESTAMP,
           cor_reviewed_by = $2
       WHERE id = $3 AND role = 'student'
       RETURNING id, full_name, email, cor_status, cor_reviewed_at`,
      [status, req.user.id, studentId],
    );
    if (!result.rows[0]) {
      return res.status(404).json({ message: 'Student account not found.' });
    }
    return res.json({ message: `COR ${status}.`, student: result.rows[0] });
  } catch (error) {
    console.error('COR review error:', error);
    return res.status(500).json({ message: 'Unable to review the COR.' });
  }
});

// Administrators can block/unblock a student's ability to file new complaints
// (enforced in POST /api/complaints). Existing complaints are unaffected.
router.patch('/students/:studentId/submission-blocked', authenticateSession, async (req, res) => {
  if (!ADMIN_ROLES.includes(req.user.role)) {
    return res.status(403).json({ message: 'Only administrators can change submission access.' });
  }
  const studentId = typeof req.params.studentId === 'string' ? req.params.studentId : '';
  const isSubmissionBlocked = req.body?.isSubmissionBlocked;
  if (typeof isSubmissionBlocked !== 'boolean') {
    return res.status(400).json({ message: 'Provide whether submissions should be blocked.' });
  }
  try {
    const result = await db.query(
      `UPDATE users
       SET is_submission_blocked = $1
       WHERE id = $2 AND role = 'student'
       RETURNING id, full_name, email, is_submission_blocked`,
      [isSubmissionBlocked, studentId],
    );
    if (!result.rows[0]) {
      return res.status(404).json({ message: 'Student account not found.' });
    }
    return res.json({ student: result.rows[0] });
  } catch (error) {
    console.error('Submission-block toggle error:', error);
    return res.status(500).json({ message: 'Unable to update submission access.' });
  }
});

// Public department list for the registration form (no account data exposed).
router.get('/departments', async (_req, res) => {
  try {
    const result = await db.query(
      'SELECT id, name FROM departments ORDER BY name',
    );
    return res.json({ departments: result.rows });
  } catch (error) {
    console.error('Department list error:', error);
    return res.status(500).json({ message: 'Unable to load departments.' });
  }
});

router.post('/password/forgot', limitPasswordResetRequests, async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const genericMessage = 'If an active account uses that email address, a reset code has been sent.';
  const emailProviderConfig = getEmailProviderConfig();
  if (!Object.values(emailProviderConfig).some(Boolean)) {
    return res.status(503).json({
      message: 'Password recovery is unavailable. Configure Gmail API OAuth, Brevo, Resend, or Gmail SMTP settings.',
    });
  }
  if (!isWmsuEmailAddress(email) || email.length > 100) {
    return res.json({ message: genericMessage });
  }

  try {
    const userResult = await db.query(
      'SELECT id, email FROM users WHERE lower(email) = $1 AND is_active = TRUE LIMIT 1',
      [email],
    );
    const user = userResult.rows[0];
    if (!user) return res.json({ message: genericMessage });

    const resetCode = createPasswordResetCode();
    const expiresAt = new Date(Date.now() + PASSWORD_RESET_EXPIRY_MS);
    await db.query(
      `INSERT INTO password_reset_codes (user_id, code_hash, expires_at, failed_attempts)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id) DO UPDATE
       SET code_hash = EXCLUDED.code_hash,
           expires_at = EXCLUDED.expires_at,
           failed_attempts = 0,
           created_at = CURRENT_TIMESTAMP`,
      [user.id, resetCode.hash, expiresAt],
    );

    try {
      await sendOtpEmail({
        ...emailProviderConfig,
        to: user.email,
        subject: 'CampusCare password reset code',
        text: `Your CampusCare password reset code is ${resetCode.code}. It expires in 15 minutes. If you did not request this, you can ignore this email.`,
      });
    } catch (error) {
      console.error('Password reset email delivery error:', error);
      try {
        await db.query(
          'DELETE FROM password_reset_codes WHERE user_id = $1 AND code_hash = $2',
          [user.id, resetCode.hash],
        );
      } catch (cleanupError) {
        console.error('Password reset code cleanup error:', cleanupError);
      }
      return res.status(503).json({
        message: 'The configured email provider could not deliver the reset code. Check its credentials and sender configuration.',
      });
    }

    return res.json({ message: genericMessage });
  } catch (error) {
    console.error('Password reset request error:', error);
    return res.status(500).json({ message: 'Unable to request a password reset.' });
  }
});

router.post('/password/reset', limitPasswordResetAttempts, async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  const { password, confirm_password: confirmPassword } = req.body || {};
  if (
    !isWmsuEmailAddress(email)
    || email.length > 100
    || !/^\d{6}$/.test(code)
    || typeof password !== 'string'
    || password.length < PASSWORD_MIN_LENGTH
    || Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES
  ) {
    return res.status(400).json({
      message: 'Enter a valid WMSU email address, 6-digit reset code, and a password between 8 and 72 bytes.',
    });
  }
  if (password !== confirmPassword) {
    return res.status(400).json({ message: 'Passwords do not match.' });
  }

  let client;
  let transactionStarted = false;
  try {
    client = await db.connect();
    await client.query('BEGIN');
    transactionStarted = true;
    const resetResult = await client.query(
      `SELECT reset.user_id, reset.code_hash, reset.expires_at, reset.failed_attempts
       FROM password_reset_codes reset
       JOIN users u ON u.id = reset.user_id
       WHERE lower(u.email) = $1 AND u.is_active = TRUE
       FOR UPDATE OF reset`,
      [email],
    );
    const reset = resetResult.rows[0];
    if (!reset) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(400).json({ message: 'The email or reset code is invalid or expired.' });
    }

    if (new Date(reset.expires_at).getTime() <= Date.now()) {
      await client.query('DELETE FROM password_reset_codes WHERE user_id = $1', [reset.user_id]);
      await client.query('COMMIT');
      transactionStarted = false;
      return res.status(400).json({ message: 'The email or reset code is invalid or expired.' });
    }

    if (!verifyPasswordResetCode(code, reset.code_hash)) {
      const failedAttempts = Number(reset.failed_attempts) + 1;
      if (failedAttempts >= PASSWORD_RESET_MAX_ATTEMPTS) {
        await client.query('DELETE FROM password_reset_codes WHERE user_id = $1', [reset.user_id]);
      } else {
        await client.query(
          'UPDATE password_reset_codes SET failed_attempts = $1 WHERE user_id = $2',
          [failedAttempts, reset.user_id],
        );
      }
      await client.query('COMMIT');
      transactionStarted = false;
      return res.status(400).json({ message: 'The email or reset code is invalid or expired.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const updatedUser = await client.query(
      `UPDATE users
       SET password_hash = $1, must_change_password = FALSE
       WHERE id = $2 AND is_active = TRUE
       RETURNING id`,
      [passwordHash, reset.user_id],
    );
    if (updatedUser.rowCount !== 1) {
      throw new Error('The active user account disappeared during password reset.');
    }
    await client.query('DELETE FROM user_sessions WHERE user_id = $1', [reset.user_id]);
    await client.query('DELETE FROM password_reset_codes WHERE user_id = $1', [reset.user_id]);
    await client.query('COMMIT');
    transactionStarted = false;
    return res.json({ message: 'Password reset successfully. You can now sign in.' });
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Password reset rollback error:', rollbackError);
      }
    }
    console.error('Password reset error:', error);
    return res.status(500).json({ message: 'Unable to reset your password.' });
  } finally {
    if (client) client.release();
  }
});

// ==========================================
// REGISTER ROUTE (POST /api/auth/register)
// ==========================================
router.post('/register', limitRegistrationRequests, async (req, res) => {
  const { id, first_name, middle_name, last_name, full_name, email, password } = req.body || {};
  const confirmPassword = req.body?.confirm_password;
  const rawDepartmentId = req.body?.department_id ?? req.body?.departmentId;
  const departmentId = (rawDepartmentId === undefined || rawDepartmentId === null || rawDepartmentId === '')
    ? null
    : Number(rawDepartmentId);
  const studentId = typeof id === 'string'
    ? id.trim().replace(/^(\d{4})(\d{4,5})$/, '$1-$2')
    : '';
  const firstName = typeof first_name === 'string' ? first_name.trim() : '';
  const middleName = typeof middle_name === 'string' ? middle_name.trim() : '';
  const lastName = typeof last_name === 'string' ? last_name.trim() : '';
  const hasStructuredName = Boolean(firstName || middleName || lastName);
  const fullName = hasStructuredName
    ? [firstName, middleName, lastName].filter(Boolean).join(' ')
    : typeof full_name === 'string' ? full_name.trim() : '';
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

  if (
    !STUDENT_ID_PATTERN.test(studentId) ||
    !fullName ||
    fullName.length > 100 ||
    (hasStructuredName && (!firstName || !lastName)) ||
    !WMSU_EMAIL_PATTERN.test(normalizedEmail) ||
    (departmentId !== null && (!Number.isInteger(departmentId) || departmentId < 1)) ||
    typeof password !== 'string' ||
    password.length < PASSWORD_MIN_LENGTH ||
    Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES
  ) {
    return res.status(400).json({
      message: 'Enter a valid student ID, first name, last name, WMSU email, and a password between 8 and 72 bytes.',
    });
  }

  if (typeof confirmPassword !== 'string' || password !== confirmPassword) {
    return res.status(400).json({ message: 'Passwords do not match.' });
  }

  if (normalizedEmail === SUPERADMIN_EMAIL) {
    return res.status(409).json({ message: 'That email address is reserved for the Superadmin account.' });
  }

  try {
    const existingUser = await db.query(
      `SELECT id FROM users WHERE lower(email) = $1 OR id = $2 LIMIT 1`,
      [normalizedEmail, studentId]
    );

    if (existingUser.rows.length > 0) {
      return res.status(409).json({ message: 'An account with this student ID or email already exists.' });
    }

    if (departmentId !== null) {
      const department = await db.query(
        'SELECT id FROM departments WHERE id = $1',
        [departmentId],
      );
      if (!department.rows[0]) {
        return res.status(400).json({ message: 'Choose a valid college/department.' });
      }
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const result = await db.query(
      `INSERT INTO users (id, full_name, email, password_hash, department_id, role)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, full_name, email, role, department_id,
                 email_verified_at, cor_status`,
      [
        studentId,
        fullName,
        normalizedEmail,
        hashedPassword,
        departmentId,
        'student'
      ]
    );

    const newUser = result.rows[0];

    return res.status(201).json({
      message: 'Registration successful.',
      user: formatUser(newUser),
    });

  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ message: 'An account with this student ID or email already exists.' });
    }
    if (error.code === '23503') {
      return res.status(400).json({ message: 'Choose a valid college/department.' });
    }

    console.error('Registration Error:', error);
    return res.status(500).json({ message: 'Server error while registering.' });
  }
});

// ==========================================
// LOGIN ROUTE (POST /api/auth/login)
// ==========================================
router.post('/login', limitLoginRequests, async (req, res) => {
  const { identifier, email, password } = req.body || {};
  const loginIdentifier = typeof identifier === 'string' ? identifier.trim().toLowerCase()
    : typeof email === 'string' ? email.trim().toLowerCase()
      : '';

  if (!loginIdentifier || typeof password !== 'string' || !password) {
    return res.status(400).json({ message: 'Account ID or WMSU email and password are required.' });
  }

  try {
    const result = await db.query(
      `SELECT u.id, u.full_name, u.email, u.password_hash, u.role, u.department_id,
              u.is_active, u.must_change_password,
              u.email_verified_at, u.cor_status, u.cor_submitted_at,
              u.cor_document->>'name' AS cor_file_name, d.name AS department
       FROM users u
       LEFT JOIN departments d ON d.id = u.department_id
       WHERE u.is_active = TRUE
         AND (
           lower(u.email) = $1
           OR lower(u.id) = $1
           OR (
             $1 ~ '^[0-9-]+$'
             AND regexp_replace(u.id, '[^0-9]', '', 'g') = regexp_replace($1, '[^0-9]', '', 'g')
           )
         )
       LIMIT 1`,
      [loginIdentifier]
    );
    const user = result.rows[0];

    const passwordMatches = await verifyBcryptPassword(password, user?.password_hash);

    if (!passwordMatches) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const sessionId = await createSession(user.id);
    setSessionCookie(res, sessionId);

    return res.json({
      message: 'Login successful.',
      user: formatUser(user),
    });
  } catch (error) {
    console.error('Login Error:', error);
    return res.status(500).json({ message: 'Server error while logging in.' });
  }
});

router.get('/session', authenticateSession, (req, res) => (
  res.json({ user: formatUser(req.sessionUser) })
));

router.post('/logout', async (req, res) => {
  try {
    await destroySession(req);
    clearSessionCookie(res);
    return res.status(204).end();
  } catch (error) {
    console.error('Logout Error:', error);
    clearSessionCookie(res);
    return res.status(500).json({ message: 'Unable to end your session.' });
  }
});

module.exports = router;
