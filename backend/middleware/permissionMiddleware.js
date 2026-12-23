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

const MANAGER_PERMISSION_KEYS = [
  'manageCoaches',
  'assignCoachSections',
  'manageStudents',
  'viewRankings',
  'exportReports',
  'viewBehavioralConcerns',
  'manageAssessments',
  'manageShortlists',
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
 * Build a sanitized managerPermissions object preserving existing flags when updating
 */
const pickManagerPermissions = (input = {}, existing = {}) => {
  const result = {};
  for (const key of MANAGER_PERMISSION_KEYS) {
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
 * Check if a user possesses a capability flag.
 * - super_admin: always true
 * - manager: checks permissions[flag] OR managerPermissions[flag] (plus mapped flags for Student 360° exports/reports/students)
 * - coach: checks permissions[flag] only (never managerPermissions)
 */
const hasUserPermission = (user, permissionName) => {
  if (!user) return false;
  if (user.role === 'super_admin') return true;
  if (user.permissions?.[permissionName]) return true;

  if (user.role === 'manager') {
    const mp = user.managerPermissions || {};
    if (mp[permissionName]) return true;
    // Map manager-level convenience capabilities to standard route permissions
    if (permissionName === 'exportStudent360Reports' && mp.exportReports) return true;
    if (permissionName === 'viewStudent360' && (mp.viewRankings || mp.manageShortlists || mp.manageAssessments || mp.exportReports)) {
      return true;
    }
    if (
      (permissionName === 'addStudents' || permissionName === 'editStudents' || permissionName === 'deleteStudents') &&
      mp.manageStudents
    ) {
      return true;
    }
  }

  return false;
};

const hasManagerPermission = (user, managerPermName) => {
  if (!user) return false;
  if (user.role === 'super_admin') return true;
  if (user.role !== 'manager') return false;
  return Boolean(user.managerPermissions?.[managerPermName]);
};

/**
 * Middleware to check permission
 * Super admin automatically bypasses permission checks
 * @param {string} permissionName
 */
const checkPermission = (permissionName) => {
  return (req, res, next) => {
    if (!req.user) {
      res.status(401);
      throw new Error('Not authenticated');
    }

    if (hasUserPermission(req.user, permissionName)) {
      return next();
    }

    res.status(403);
    throw new Error(
      `Action denied: You do not have the '${permissionName}' permission`
    );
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

    const allowed = permissionNames.some((p) => hasUserPermission(req.user, p));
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
 * Middleware requiring Super Admin OR Manager with specific managerPermission flag
 */
const checkManagerPermission = (managerPermName) => {
  return (req, res, next) => {
    if (!req.user) {
      res.status(401);
      throw new Error('Not authenticated');
    }
    if (hasManagerPermission(req.user, managerPermName)) {
      return next();
    }
    res.status(403);
    throw new Error(
      `Action denied: You do not have the '${managerPermName}' manager permission`
    );
  };
};

module.exports = {
  ALL_PERMISSION_KEYS,
  MANAGER_PERMISSION_KEYS,
  pickPermissions,
  pickManagerPermissions,
  checkPermission,
  checkAnyPermission,
  checkManagerPermission,
  hasUserPermission,
  hasManagerPermission,
};
