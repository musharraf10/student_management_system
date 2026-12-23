const Student = require('../models/Student');
const Section = require('../models/Section');
const asyncHandler = require('../utils/asyncHandler');
const { isValidObjectId } = require('../utils/security');

const idStr = (val) => {
  if (!val) return '';
  if (typeof val === 'object' && val._id) return val._id.toString();
  return val.toString();
};

const isSuperAdmin = (user) => Boolean(user && user.role === 'super_admin');
const isManager = (user) => Boolean(user && user.role === 'manager');
const isAdminOrManager = (user) => Boolean(user && (user.role === 'super_admin' || user.role === 'manager'));

const getAssignedUniversityIds = (user) =>
  (user?.assignedUniversities || []).map(idStr).filter(Boolean);

const getAssignedSectionIds = (user) =>
  (user?.assignedSections || []).map(idStr).filter(Boolean);

/**
 * For a Manager:
 * - Must always be restricted to assignedUniversities.
 * - If assignedSections is non-empty, further narrowed to those sections.
 * - If assignedSections is empty, covers ALL sections belonging to assignedUniversities.
 * For a Coach:
 * - Must always be restricted to BOTH assignedUniversities AND assignedSections (strict AND).
 */
const managerHasSectionRestriction = (user) =>
  isManager(user) && getAssignedSectionIds(user).length > 0;

/**
 * Check whether user has access to a given university
 */
const hasUniversityAccess = (user, universityId) => {
  if (!user || !universityId) return false;
  if (isSuperAdmin(user)) return true;
  return getAssignedUniversityIds(user).includes(idStr(universityId));
};

/**
 * Check whether user has access to a given section
 * - super_admin: true
 * - manager: must have university access (when universityId provided) AND if assignedSections is non-empty must include sectionId
 * - coach: must include sectionId AND (when universityId provided) must include universityId
 */
const hasSectionAccess = (user, sectionId, universityId = null) => {
  if (!user || !sectionId) return false;
  if (isSuperAdmin(user)) return true;

  if (isManager(user)) {
    if (universityId && !getAssignedUniversityIds(user).includes(idStr(universityId))) {
      return false;
    }
    const assignedSecs = getAssignedSectionIds(user);
    if (assignedSecs.length === 0) {
      // Unnarrowed manager has access to all sections inside assigned universities
      return universityId ? true : getAssignedUniversityIds(user).length > 0;
    }
    return assignedSecs.includes(idStr(sectionId));
  }

  // Coach: strict section + optional university check
  const secOk = getAssignedSectionIds(user).includes(idStr(sectionId));
  if (!secOk) return false;
  if (universityId) {
    return getAssignedUniversityIds(user).includes(idStr(universityId));
  }
  return true;
};

/**
 * Strict student ownership check:
 * - super_admin: true
 * - manager: assigned university AND (if assignedSections non-empty, assigned section)
 * - coach: BOTH assigned section AND assigned university (prevents cross-section access within a university)
 */
const hasStudentAccess = (user, student) => {
  if (!user || !student) return false;
  if (isSuperAdmin(user)) return true;
  const studentSectionId = idStr(student.section);
  const studentUniId = idStr(student.university);

  if (isManager(user)) {
    if (!getAssignedUniversityIds(user).includes(studentUniId)) return false;
    const assignedSecs = getAssignedSectionIds(user);
    if (assignedSecs.length > 0 && !assignedSecs.includes(studentSectionId)) return false;
    return true;
  }

  return (
    getAssignedSectionIds(user).includes(studentSectionId) &&
    getAssignedUniversityIds(user).includes(studentUniId)
  );
};

/**
 * Throw 403 error if user lacks university access
 */
const assertUniversityAccess = (user, universityId, res, message = 'Access denied: You are not assigned to this university') => {
  if (!hasUniversityAccess(user, universityId)) {
    if (res) res.status(403);
    throw new Error(message);
  }
};

/**
 * Throw 403 error if user lacks section access
 */
const assertSectionAccess = (user, sectionId, res, universityId = null, message = 'Access denied: You are not assigned to this section') => {
  if (!hasSectionAccess(user, sectionId, universityId)) {
    if (res) res.status(403);
    throw new Error(message);
  }
};

/**
 * Throw 403 error if user lacks student ownership access
 */
const assertStudentAccess = (user, student, res, message = 'Access denied: You are not authorized to access this student record') => {
  if (!hasStudentAccess(user, student)) {
    if (res) res.status(403);
    throw new Error(message);
  }
};

/**
 * Apply mandatory tenant scoping onto a MongoDB query AFTER optional request filters.
 * Never lets query params broaden a Manager's or Coach's scope beyond assigned universities & sections.
 */
const applyCoachScope = (
  user,
  query = {},
  {
    universityParam,
    sectionParam,
    universityField = 'university',
    sectionField = 'section',
    requireSection = true,
    res,
  } = {}
) => {
  if (isSuperAdmin(user)) {
    if (universityParam) query[universityField] = universityParam;
    if (sectionParam && requireSection) query[sectionField] = sectionParam;
    return query;
  }

  const assignedUnis = getAssignedUniversityIds(user);
  const assignedSecs = getAssignedSectionIds(user);

  if (universityParam) {
    if (!assignedUnis.includes(idStr(universityParam))) {
      if (res) res.status(403);
      throw new Error('Access denied to resources of this university');
    }
    query[universityField] = universityParam;
  } else {
    query[universityField] = { $in: user.assignedUniversities || [] };
  }

  if (requireSection) {
    if (isManager(user) && assignedSecs.length === 0) {
      // Manager with university-wide scope (no section narrowing)
      if (sectionParam) {
        query[sectionField] = sectionParam;
      }
    } else if (sectionParam) {
      if (!assignedSecs.includes(idStr(sectionParam))) {
        if (res) res.status(403);
        throw new Error('Access denied to resources of this section');
      }
      query[sectionField] = sectionParam;
    } else {
      query[sectionField] = { $in: user.assignedSections || [] };
    }
  }

  return query;
};

/**
 * Return allowed section IDs for a manager whose scope is university-wide (empty assignedSections)
 * or explicit assignedSections. Returns null for super_admin (unrestricted).
 */
const resolveEffectiveSectionIds = async (user, universityId = null) => {
  if (isSuperAdmin(user)) return null;
  const assignedSecs = getAssignedSectionIds(user);
  const assignedUnis = getAssignedUniversityIds(user);

  if (assignedUnis.length === 0) return [];
  if (universityId && !assignedUnis.includes(idStr(universityId))) return [];

  if (isManager(user) && assignedSecs.length === 0) {
    const uniFilter = universityId ? universityId : { $in: assignedUnis };
    const secs = await Section.find({ university: uniFilter }).select('_id').lean();
    return secs.map((s) => s._id.toString());
  }

  if (universityId) {
    const secs = await Section.find({ _id: { $in: assignedSecs }, university: universityId })
      .select('_id')
      .lean();
    return secs.map((s) => s._id.toString());
  }

  return assignedSecs;
};

/**
 * Verify that a section exists and belongs to the specified university
 */
const validateSectionBelongsToUniversity = async (sectionId, universityId, res) => {
  if (!isValidObjectId(sectionId) || (universityId && !isValidObjectId(universityId))) {
    if (res) res.status(400);
    throw new Error('Invalid university or section ID');
  }
  const sectionDoc = await Section.findById(sectionId);
  if (!sectionDoc) {
    if (res) res.status(404);
    throw new Error('Selected section does not exist');
  }
  if (universityId && idStr(sectionDoc.university) !== idStr(universityId)) {
    if (res) res.status(400);
    throw new Error('The selected section does not belong to the selected university');
  }
  return sectionDoc;
};

/**
 * Express middleware: load Student by route param, validate existence and tenant ownership.
 * Attaches req.targetStudent.
 */
const requireStudentAccess = (paramName = 'studentId') =>
  asyncHandler(async (req, res, next) => {
    const studentId = req.params[paramName] || req.body?.studentId || req.query?.studentId;
    if (!studentId || !isValidObjectId(studentId)) {
      res.status(400);
      throw new Error('Invalid or missing student ID');
    }

    const student = await Student.findById(studentId)
      .populate('university', 'name code location status')
      .populate('section', 'name code academicYear semester status assignedCoaches');

    if (!student) {
      res.status(404);
      throw new Error('Student not found');
    }

    assertStudentAccess(req.user, student, res);
    req.targetStudent = student;
    next();
  });

/**
 * Express middleware: validate section access from param/query/body
 */
const requireSectionAccess = (fieldName = 'sectionId') =>
  asyncHandler(async (req, res, next) => {
    const sectionId =
      req.params[fieldName] || req.query?.[fieldName] || req.body?.[fieldName];
    if (!sectionId || !isValidObjectId(sectionId)) {
      res.status(400);
      throw new Error('Invalid or missing section ID');
    }

    const section = await Section.findById(sectionId);
    if (!section) {
      res.status(404);
      throw new Error('Section not found');
    }

    assertSectionAccess(req.user, section._id, res, section.university);
    req.targetSection = section;
    next();
  });

module.exports = {
  idStr,
  isSuperAdmin,
  isManager,
  isAdminOrManager,
  managerHasSectionRestriction,
  getAssignedUniversityIds,
  getAssignedSectionIds,
  hasUniversityAccess,
  hasSectionAccess,
  hasStudentAccess,
  assertUniversityAccess,
  assertSectionAccess,
  assertStudentAccess,
  applyCoachScope,
  resolveEffectiveSectionIds,
  validateSectionBelongsToUniversity,
  requireStudentAccess,
  requireSectionAccess,
};
