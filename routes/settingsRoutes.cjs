const express = require('express');
const db = require('../config/db.cjs');
const { authenticateSession, authorizeRoles } = require('../middleware/authMiddleware.cjs');
const { PLATFORM_ADMIN_ROLES } = require('../middleware/rolePermissions.cjs');

const router = express.Router();

router.use(authenticateSession);

router.get('/', async (req, res) => {
  if (req.user.role !== 'student' && !PLATFORM_ADMIN_ROLES.includes(req.user.role)) {
    return res.status(403).json({ message: 'You do not have permission to view portal settings.' });
  }

  try {
    const result = await db.query(
      'SELECT value FROM system_settings WHERE setting_key = $1',
      ['portal'],
    );
    if (!result.rows[0]) {
      return res.status(503).json({ message: 'Portal settings are not initialized. Run npm run db:init.' });
    }

    const settings = PLATFORM_ADMIN_ROLES.includes(req.user.role)
      ? result.rows[0].value
      : { intakeOpen: result.rows[0].value.intakeOpen };
    return res.json({ settings });
  } catch (error) {
    console.error('Portal settings load error:', error);
    return res.status(500).json({ message: 'Unable to load portal settings.' });
  }
});

router.put('/', authorizeRoles(...PLATFORM_ADMIN_ROLES), async (req, res) => {
  const { intakeOpen, slaHours, urgentSlaHours } = req.body || {};
  const parsedSlaHours = Number(slaHours);
  const parsedUrgentSlaHours = Number(urgentSlaHours);

  if (
    typeof intakeOpen !== 'boolean'
    || !Number.isInteger(parsedSlaHours)
    || parsedSlaHours < 1
    || parsedSlaHours > 720
    || !Number.isInteger(parsedUrgentSlaHours)
    || parsedUrgentSlaHours < 1
    || parsedUrgentSlaHours > 720
  ) {
    return res.status(400).json({
      message: 'Provide an intake status and valid SLA windows from 1 to 720 hours.',
    });
  }

  const settings = {
    intakeOpen,
    slaHours: parsedSlaHours,
    urgentSlaHours: parsedUrgentSlaHours,
  };

  let client;
  let transactionStarted = false;
  try {
    client = await db.connect();
    await client.query('BEGIN');
    transactionStarted = true;
    const previousResult = await client.query(
      'SELECT value FROM system_settings WHERE setting_key = $1',
      ['portal'],
    );
    const result = await client.query(
      `INSERT INTO system_settings (setting_key, value, updated_by)
       VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (setting_key) DO UPDATE
       SET value = EXCLUDED.value,
           updated_by = EXCLUDED.updated_by,
           updated_at = CURRENT_TIMESTAMP
       RETURNING value`,
      ['portal', JSON.stringify(settings), req.user.id],
    );
    await client.query(
      `INSERT INTO admin_audit_log
         (actor_user_id, actor_role, action, target_type, target_id, details)
       VALUES ($1, $2, 'portal_settings_updated', 'portal_settings', 'portal', $3::jsonb)`,
      [
        req.user.id,
        req.user.role,
        JSON.stringify({ previous: previousResult.rows[0]?.value || null, next: settings }),
      ],
    );
    await client.query('COMMIT');
    transactionStarted = false;
    return res.json({ settings: result.rows[0].value });
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Portal settings rollback error:', rollbackError);
      }
    }
    console.error('Portal settings save error:', error);
    return res.status(500).json({ message: 'Unable to save portal settings.' });
  } finally {
    if (client) client.release();
  }
});

module.exports = router;
