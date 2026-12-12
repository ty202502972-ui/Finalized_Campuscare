const { authenticateSession } = require('./sessionStore.cjs');
const { ADMIN_ROLES, ROLES } = require('./rolePermissions.cjs');

const authorizeRoles = (...roles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication is required.' });
  }

  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ message: 'You do not have permission to perform this action.' });
  }

  return next();
};

const requireAdmin = authorizeRoles(...ADMIN_ROLES);
const requireSuperAdmin = authorizeRoles(ROLES.SUPERADMIN);

module.exports = {
  authenticateSession,
  authorizeRoles,
  requireAdmin,
  requireSuperAdmin,
};
