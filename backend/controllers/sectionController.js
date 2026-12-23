const Section = require('../models/Section');
const University = require('../models/University');
const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const { buildSafeSearchRegex, isValidObjectId } = require('../utils/security');
const {
  isSuperAdmin,
  isManager,
  hasUniversityAccess,
  hasSectionAccess,
  getAssignedSectionIds,
} = require('../middleware/tenantMiddleware');

/**
 * @desc    Get all sections (Role-isolated)
 * @route   GET /api/sections
 * @access  Private (Super Admin gets all; Manager gets assigned unis/sections; Coach gets assigned sections)
 */
const getSections = asyncHandler(async (req, res) => {
  let query = {};
  const universityParam = req.query.university || req.query.universityId;

  // Data isolation for Managers and Success Coaches
  if (!isSuperAdmin(req.user)) {
    const assignedUnis = req.user.assignedUniversities || [];
    const assignedSecIds = getAssignedSectionIds(req.user);

    if (universityParam) {
      if (!isValidObjectId(universityParam)) {
        res.status(400);
        throw new Error('Invalid university ID');
      }
      if (!hasUniversityAccess(req.user, universityParam)) {
        res.status(403);
        throw new Error('Access denied to sections of this university');
      }
      query.university = universityParam;
    } else {
      query.university = { $in: assignedUnis };
    }

    if (isManager(req.user)) {
      if (assignedSecIds.length > 0) {
        query._id = { $in: assignedSecIds };
      }
    } else {
      // Coach strictly sees assigned sections only
      query._id = { $in: req.user.assignedSections || [] };
    }
  } else if (universityParam) {
    if (!isValidObjectId(universityParam)) {
      res.status(400);
      throw new Error('Invalid university ID');
    }
    query.university = universityParam;
  }

  // Filter by academic year
  if (req.query.academicYear) {
    query.academicYear = req.query.academicYear;
  }

  // Filter by semester
  if (req.query.semester) {
    query.semester = req.query.semester;
  }

  // Filter by status
  if (req.query.status) {
    query.status = req.query.status;
  }

  // Search by section name or code
  if (req.query.search) {
    const searchRegex = buildSafeSearchRegex(req.query.search);
    if (searchRegex) {
      query.$or = [{ name: searchRegex }, { code: searchRegex }];
    }
  }

  const sections = await Section.find(query)
    .populate('university', 'name code location status')
    .populate('assignedCoaches', 'name email phone status')
    .sort({ name: 1 });

  res.status(200).json({
    success: true,
    count: sections.length,
    data: sections,
  });
});

/**
 * @desc    Get single section by ID
 * @route   GET /api/sections/:id
 * @access  Private
 */
const getSectionById = asyncHandler(async (req, res) => {
  const section = await Section.findById(req.params.id)
    .populate('university', 'name code location status')
    .populate('assignedCoaches', 'name email phone status');

  if (!section) {
    res.status(404);
    throw new Error('Section not found');
  }

  // Validate Manager & Success Coach data isolation
  if (!isSuperAdmin(req.user) && !hasSectionAccess(req.user, section._id, section.university?._id || section.university)) {
    res.status(403);
    throw new Error('Access denied: You are not assigned to this section');
  }

  res.status(200).json({
    success: true,
    data: section,
  });
});

/**
 * @desc    Create section
 * @route   POST /api/sections
 * @access  Private (Super Admin only)
 */
const createSection = asyncHandler(async (req, res) => {
  const {
    name,
    code,
    university,
    academicYear,
    semester,
    assignedCoaches = [],
    status,
  } = req.body;

  if (!name || !code || !university || !academicYear || !semester) {
    res.status(400);
    throw new Error('Please provide name, code, university, academicYear, and semester');
  }

  // Validate university exists
  const existingUniversity = await University.findById(university);
  if (!existingUniversity) {
    res.status(404);
    throw new Error('Assigned university does not exist');
  }

  // Check section name duplicate in the same university and academic year
  const duplicate = await Section.findOne({
    university,
    name: name.trim(),
    academicYear: academicYear.trim(),
  });
  if (duplicate) {
    res.status(400);
    throw new Error(
      `Section '${name}' already exists in ${existingUniversity.name} for ${academicYear}`
    );
  }

  const section = await Section.create({
    name: name.trim(),
    code: code.toUpperCase().trim(),
    university,
    academicYear: academicYear.trim(),
    semester: semester.trim(),
    assignedCoaches,
    status: status || 'active',
  });

  // Synchronize assigned coaches' assignedSections
  if (assignedCoaches.length > 0) {
    await User.updateMany(
      { _id: { $in: assignedCoaches } },
      {
        $addToSet: {
          assignedSections: section._id,
          assignedUniversities: university,
        },
      }
    );
  }

  const populatedSection = await Section.findById(section._id)
    .populate('university', 'name code')
    .populate('assignedCoaches', 'name email');

  res.status(201).json({
    success: true,
    message: 'Section created successfully',
    data: populatedSection,
  });
});

/**
 * @desc    Update section
 * @route   PUT /api/sections/:id
 * @access  Private (Super Admin only)
 */
const updateSection = asyncHandler(async (req, res) => {
  const {
    name,
    code,
    academicYear,
    semester,
    assignedCoaches,
    status,
  } = req.body;

  const section = await Section.findById(req.params.id);
  if (!section) {
    res.status(404);
    throw new Error('Section not found');
  }

  if (name) section.name = name.trim();
  if (code) section.code = code.toUpperCase().trim();
  if (academicYear) section.academicYear = academicYear.trim();
  if (semester) section.semester = semester.trim();
  if (status) section.status = status;

  // Handle coach assignments synchronization
  if (Array.isArray(assignedCoaches)) {
    const previousCoaches = (section.assignedCoaches || []).map((id) => id.toString());
    const newCoaches = assignedCoaches.map((id) => id.toString());

    // Coaches removed from this section
    const removedCoaches = previousCoaches.filter((c) => !newCoaches.includes(c));
    if (removedCoaches.length > 0) {
      await User.updateMany(
        { _id: { $in: removedCoaches } },
        { $pull: { assignedSections: section._id } }
      );
      // Remove university from coach's assignedUniversities only if they have no other sections there
      for (const coachId of removedCoaches) {
        const remainingInUni = await Section.countDocuments({
          _id: { $ne: section._id },
          university: section.university,
          assignedCoaches: coachId,
        });
        if (remainingInUni === 0) {
          await User.updateOne(
            { _id: coachId },
            { $pull: { assignedUniversities: section.university } }
          );
        }
      }
    }

    // Coaches added to this section
    const addedCoaches = newCoaches.filter((c) => !previousCoaches.includes(c));
    if (addedCoaches.length > 0) {
      await User.updateMany(
        { _id: { $in: addedCoaches } },
        {
          $addToSet: {
            assignedSections: section._id,
            assignedUniversities: section.university,
          },
        }
      );
    }

    section.assignedCoaches = assignedCoaches;
  }

  const updatedSection = await section.save();

  const populatedSection = await Section.findById(updatedSection._id)
    .populate('university', 'name code')
    .populate('assignedCoaches', 'name email');

  res.status(200).json({
    success: true,
    message: 'Section updated successfully',
    data: populatedSection,
  });
});

module.exports = {
  getSections,
  getSectionById,
  createSection,
  updateSection,
};
