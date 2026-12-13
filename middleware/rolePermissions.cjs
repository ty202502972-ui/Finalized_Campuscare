const ROLES = Object.freeze({
  STUDENT: 'student',
  ADMIN: 'admin',
  SUPERADMIN: 'superadmin',
});

const ADMIN_ROLES = Object.freeze([ROLES.ADMIN, ROLES.SUPERADMIN]);
const PLATFORM_ADMIN_ROLES = ADMIN_ROLES;

const canManageAdminAccounts = (role) => role === ROLES.SUPERADMIN;
const canManageAccountRole = (actorRole, targetRole) => (
  [ROLES.ADMIN, ROLES.SUPERADMIN].includes(targetRole) && canManageAdminAccounts(actorRole)
);

module.exports = {
  ADMIN_ROLES,
  PLATFORM_ADMIN_ROLES,
  ROLES,
  canManageAccountRole,
  canManageAdminAccounts,
};
