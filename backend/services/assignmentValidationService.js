const University = require('../models/University');
const Section = require('../models/Section');
const { isValidObjectId } = require('../utils/security');
const {
  idStr,
  isSuperAdmin,
  isManager,
  getAssignedUniversityIds,
  getAssignedSectionIds,
} = require('../middleware/tenantMiddleware');

/**
 * Pure helper: deduplicate and filter valid string ObjectIds
 */
const dedupeIds = (list = []) => {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const result = [];
  for (const item of list) {
    const str = idStr(item).trim();
    if (str && !seen.has(str)) {
      seen.add(str);
      result.push(str);
    }
  }
  return result;
};

/**
 * Pure helper: validate actor scope against submitted universities & section docs.
 * Used by both runtime validator and automated unit tests.
 */
const validateAssignmentScopePure = ({
  actor,
  universityIds = [],
  sectionDocs = [],
  universityDocs = [],
  requireActiveUniversities = true,
}) => {
  const uniqueUniIds = dedupeIds(universityIds);
  const uniMap = new Map(universityDocs.map((u) => [idStr(u._id), u]));

  // 1. Validate every university exists (and is active when requested)
  for (const uId of uniqueUniIds) {
    const doc = uniMap.get(uId);
    if (!doc) {
      return { valid: false, status: 400, message: `Selected university (${uId}) does not exist` };
    }
    if (requireActiveUniversities && doc.status !== 'active') {
      return {
        valid: false,
        status: 400,
        message: `University '${doc.name}' is inactive and cannot be assigned`,
      };
    }
  }

  // 2. Validate every section belongs to one of the selected universities
  const selectedUniSet = new Set(uniqueUniIds);
  const uniqueSectionIds = [];
  const seenSec = new Set();

  for (const sec of sectionDocs) {
    const sId = idStr(sec._id);
    if (seenSec.has(sId)) continue;
    seenSec.add(sId);

    const secUniId = idStr(sec.university);
    if (!selectedUniSet.has(secUniId)) {
      return {
        valid: false,
        status: 400,
        message: `Section '${sec.name}' does not belong to any of the selected universities`,
      };
    }
    uniqueSectionIds.push(sId);
  }

  // 3. Enforce actor scope (Managers may only assign within their own scope)
  if (!isSuperAdmin(actor)) {
    if (!isManager(actor)) {
      return {
        valid: false,
        status: 403,
        message: 'Only Super Admin or authorized Managers can modify assignments',
      };
    }

    const allowedUnis = new Set(getAssignedUniversityIds(actor));
    for (const uId of uniqueUniIds) {
      if (!allowedUnis.has(uId)) {
        return {
          valid: false,
          status: 403,
          message: 'Access denied: Cannot assign a university outside your authorized scope',
        };
      }
    }

    const allowedSecs = getAssignedSectionIds(actor);
    if (allowedSecs.length > 0) {
      const allowedSecSet = new Set(allowedSecs);
      for (const sId of uniqueSectionIds) {
        if (!allowedSecSet.has(sId)) {
          return {
            valid: false,
            status: 403,
            message: 'Access denied: Cannot assign a section outside your authorized scope',
          };
        }
      }
    }
  }

  return {
    valid: true,
    status: 200,
    universityIds: uniqueUniIds,
    sectionIds: uniqueSectionIds,
    message: null,
  };
};

/**
 * Full database-backed validation for university & section assignments.
 * Throws HTTP-status-tagged error via res.status(...) on any invalid input.
 */
const validateAndNormalizeAssignments = async ({
  actor,
  assignedUniversities = [],
  assignedSections = [],
  requireActiveUniversities = true,
  allowAutoInferUniversities = false,
  res = null,
}) => {
  const rawUniIds = dedupeIds(assignedUniversities);
  const rawSecIds = dedupeIds(assignedSections);

  for (const id of [...rawUniIds, ...rawSecIds]) {
    if (!isValidObjectId(id)) {
      if (res) res.status(400);
      throw new Error(`Invalid identifier in assignment list: '${id}'`);
    }
  }

  const sectionDocs = rawSecIds.length > 0
    ? await Section.find({ _id: { $in: rawSecIds } }).select('_id name code university status').lean()
    : [];

  if (sectionDocs.length !== rawSecIds.length) {
    if (res) res.status(400);
    throw new Error('One or more selected sections do not exist');
  }

  let effectiveUniIds = [...rawUniIds];
  if (allowAutoInferUniversities && effectiveUniIds.length === 0 && sectionDocs.length > 0) {
    effectiveUniIds = dedupeIds(sectionDocs.map((s) => s.university));
  }

  const universityDocs = effectiveUniIds.length > 0
    ? await University.find({ _id: { $in: effectiveUniIds } }).select('_id name code status').lean()
    : [];

  const result = validateAssignmentScopePure({
    actor,
    universityIds: effectiveUniIds,
    sectionDocs,
    universityDocs,
    requireActiveUniversities,
  });

  if (!result.valid) {
    if (res) res.status(result.status);
    throw new Error(result.message);
  }

  return {
    assignedUniversities: result.universityIds,
    assignedSections: result.sectionIds,
    universityDocs,
    sectionDocs,
  };
};

module.exports = {
  dedupeIds,
  validateAssignmentScopePure,
  validateAndNormalizeAssignments,
};
