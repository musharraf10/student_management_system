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

const getAssignedUniversityIds = (user) =>
  (user?.assignedUniversities || []).map(idStr).filter(Boolean);

const getAssignedSectionIds = (user) =>
  (user?.assignedSections || []).map(idStr).filter(Boolean);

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
 * For coaches, requires section assignment. If universityId is provided,
 * also requires university assignment.
 */
const hasSectionAccess = (user, sectionId, universityId = null) => {
  if (!user || !sectionId) return false;
  if (isSuperAdmin(user)) return true;
  const secOk = getAssignedSectionIds(user).includes(idStr(sectionId));
  if (!secOk) return false;
  if (universityId) {
    return getAssignedUniversityIds(user).includes(idStr(universityId));
  }
  return true;
};

/**
 * Strict student ownership check for coaches:
 * Requires BOTH assigned section AND assigned university (prevents cross-section access within a university).
 */
const hasStudentAccess = (user, student) => {
  if (!user || !student) return false;
  if (isSuperAdmin(user)) return true;
  const studentSectionId = idStr(student.section);
  const studentUniId = idStr(student.university);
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
 * Apply mandatory coach tenant scoping onto a MongoDB query AFTER optional request filters.
 * Never lets query params broaden a coach's scope beyond assigned universities & sections.
 */
const applyCoachScope = (user, query = {}, { universityParam, sectionParam, universityField = 'university', sectionField = 'section', requireSection = true, res } = {}) => {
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
    if (sectionParam) {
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
  getAssignedUniversityIds,
  getAssignedSectionIds,
  hasUniversityAccess,
  hasSectionAccess,
  hasStudentAccess,
  assertUniversityAccess,
  assertSectionAccess,
  assertStudentAccess,
  applyCoachScope,
  validateSectionBelongsToUniversity,
  requireStudentAccess,
  requireSectionAccess,
};
