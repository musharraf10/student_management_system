const ALL_PERMISSION_KEYS = [
  'addStudents',
  'editStudents',
  'deleteStudents',
  'editAttendance',
  'exportReports',
  // Student 360° permissions
  'viewStudent360',
  'editStudent360Profile',
  'addStudent360Observations',
  'viewBehavioralConcerns',
  'manageAssessments',
  'manageShortlists',
  'exportStudent360Reports',
];

/**
 * Build a sanitized permissions object preserving existing flags when updating
 */
const pickPermissions = (input = {}, existing = {}) => {
  const result = {};
  for (const key of ALL_PERMISSION_KEYS) {
    if (input[key] !== undefined) {
      result[key] = Boolean(input[key]);
    } else if (existing[key] !== undefined) {
      result[key] = Boolean(existing[key]);
    } else {
      result[key] = false;
    }
  }
  return result;
};

/**
 * Middleware to check coach permission
 * Super admin automatically bypasses permission checks
 * @param {string} permissionName
 */
const checkPermission = (permissionName) => {
  return (req, res, next) => {
    if (!req.user) {
      res.status(401);
      throw new Error('Not authenticated');
    }

    // Super Admin has full system access
    if (req.user.role === 'super_admin') {
      return next();
    }

    // Success Coach permission check
    const permissions = req.user.permissions || {};
    if (!permissions[permissionName]) {
      res.status(403);
      throw new Error(
        `Action denied: You do not have the '${permissionName}' permission`
      );
    }

    next();
  };
};

/**
 * Middleware allowing access if user has ANY of the specified permissions
 * @param  {...string} permissionNames
 */
const checkAnyPermission = (...permissionNames) => {
  return (req, res, next) => {
    if (!req.user) {
      res.status(401);
      throw new Error('Not authenticated');
    }

    if (req.user.role === 'super_admin') {
      return next();
    }

    const permissions = req.user.permissions || {};
    const allowed = permissionNames.some((p) => Boolean(permissions[p]));
    if (!allowed) {
      res.status(403);
      throw new Error(
        `Action denied: Requires one of [${permissionNames.join(', ')}] permission(s)`
      );
    }

    next();
  };
};

/**
 * Helper to check permission inside a controller/service
 */
const hasUserPermission = (user, permissionName) => {
  if (!user) return false;
  if (user.role === 'super_admin') return true;
  return Boolean(user.permissions?.[permissionName]);
};

module.exports = {
  ALL_PERMISSION_KEYS,
  pickPermissions,
  checkPermission,
  checkAnyPermission,
  hasUserPermission,
};
