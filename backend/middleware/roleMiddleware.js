/**
 * Restrict route access to specific roles
 * @param  {...string} roles - Allowed roles (e.g., 'super_admin', 'manager', 'coach')
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403);
      throw new Error(
        `Role (${req.user ? req.user.role : 'unauthenticated'}) is not authorized to access this resource`
      );
    }
    next();
  };
};

/**
 * Convenience middleware for Super Admin access only
 */
const superAdminOnly = authorize('super_admin');

/**
 * Convenience middleware for Super Admin or Manager access
 */
const adminOrManager = authorize('super_admin', 'manager');

module.exports = {
  authorize,
  superAdminOnly,
  adminOrManager,
};
