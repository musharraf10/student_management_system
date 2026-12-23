const User = require('../models/User');
const Section = require('../models/Section');
const asyncHandler = require('../utils/asyncHandler');
const { pickPermissions, hasManagerPermission } = require('../middleware/permissionMiddleware');
const { buildSafeSearchRegex, isValidObjectId } = require('../utils/security');
const {
  isSuperAdmin,
  isManager,
  getAssignedUniversityIds,
  getAssignedSectionIds,
  idStr,
} = require('../middleware/tenantMiddleware');
const { validateAndNormalizeAssignments } = require('../services/assignmentValidationService');
const { logManagementAudit } = require('../services/managementAuditService');

/**
 * Helper: ensure manager can access the target coach (shares authorized university/section scope)
 */
const assertManagerCanAccessCoach = (actor, coach, res) => {
  if (isSuperAdmin(actor)) return;
  if (!isManager(actor)) {
    res.status(403);
    throw new Error('Not authorized to manage Success Coaches');
  }
  const actorUnis = new Set(getAssignedUniversityIds(actor));
  const actorSecs = getAssignedSectionIds(actor);
  const coachUnis = (coach.assignedUniversities || []).map(idStr);
  const coachSecs = (coach.assignedSections || []).map(idStr);

  // Coach created by this manager with no assignments yet is accessible
  if (coachUnis.length === 0 && idStr(coach.createdBy) === idStr(actor._id)) {
    return;
  }

  const sharesUni = coachUnis.some((u) => actorUnis.has(u));
  if (!sharesUni) {
    res.status(403);
    throw new Error('Access denied: This Success Coach is outside your assigned universities');
  }

  if (actorSecs.length > 0 && coachSecs.length > 0) {
    const actorSecSet = new Set(actorSecs);
    const sharesSec = coachSecs.some((s) => actorSecSet.has(s));
    if (!sharesSec) {
      res.status(403);
      throw new Error('Access denied: This Success Coach is outside your assigned sections');
    }
  }
};

/**
 * Helper: synchronize Section.assignedCoaches array cleanly
 */
const syncCoachSections = async (coachId, previousSectionIds = [], nextSectionIds = []) => {
  const prevSet = new Set(previousSectionIds.map(idStr));
  const nextSet = new Set(nextSectionIds.map(idStr));

  const removed = [...prevSet].filter((s) => !nextSet.has(s));
  const added = [...nextSet].filter((s) => !prevSet.has(s));

  if (removed.length > 0) {
    await Section.updateMany(
      { _id: { $in: removed } },
      { $pull: { assignedCoaches: coachId } }
    );
  }
  if (added.length > 0) {
    await Section.updateMany(
      { _id: { $in: added } },
      { $addToSet: { assignedCoaches: coachId } }
    );
  }
};

/**
 * @desc    Get Success Coaches (Super Admin gets all; authorized Manager gets scoped coaches)
 * @route   GET /api/coaches
 * @access  Private (Super Admin OR Manager)
 */
const getCoaches = asyncHandler(async (req, res) => {
  const query = { role: 'coach' };

  if (req.query.status) {
    query.status = req.query.status;
  }

  if (isManager(req.user)) {
    const uniIds = getAssignedUniversityIds(req.user);
    const secIds = getAssignedSectionIds(req.user);

    const orClauses = [{ createdBy: req.user._id, assignedUniversities: { $size: 0 } }];
    if (uniIds.length > 0) {
      const scopedMatch = { assignedUniversities: { $in: uniIds } };
      if (secIds.length > 0) {
        scopedMatch.assignedSections = { $in: secIds };
      }
      orClauses.push(scopedMatch);
    }
    query.$and = [{ $or: orClauses }];
  }

  if (req.query.university && isValidObjectId(req.query.university)) {
    if (isManager(req.user) && !getAssignedUniversityIds(req.user).includes(req.query.university)) {
      res.status(403);
      throw new Error('Access denied to coaches of this university');
    }
    query.assignedUniversities = req.query.university;
  }

  if (req.query.search) {
    const searchRegex = buildSafeSearchRegex(req.query.search);
    if (searchRegex) {
      const searchCond = { $or: [{ name: searchRegex }, { email: searchRegex }, { phone: searchRegex }] };
      query.$and = [...(query.$and || []), searchCond];
    }
  }

  const coaches = await User.find(query)
    .populate('assignedUniversities', 'name code location status')
    .populate('assignedSections', 'name code academicYear semester university status')
    .sort({ name: 1 });

  res.status(200).json({
    success: true,
    count: coaches.length,
    data: coaches,
  });
});

/**
 * @desc    Get single coach by ID
 * @route   GET /api/coaches/:id
 * @access  Private (Super Admin OR scoped Manager)
 */
const getCoachById = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    res.status(400);
    throw new Error('Invalid coach ID');
  }

  const coach = await User.findOne({ _id: req.params.id, role: 'coach' })
    .populate('assignedUniversities', 'name code location status')
    .populate('assignedSections', 'name code academicYear semester university status');

  if (!coach) {
    res.status(404);
    throw new Error('Success Coach not found');
  }

  assertManagerCanAccessCoach(req.user, coach, res);

  res.status(200).json({
    success: true,
    data: coach,
  });
});

/**
 * @desc    Create new Success Coach with validated university & section assignments
 * @route   POST /api/coaches
 * @access  Private (Super Admin OR Manager with manageCoaches)
 */
const createCoach = asyncHandler(async (req, res) => {
  if (!isSuperAdmin(req.user) && !hasManagerPermission(req.user, 'manageCoaches')) {
    res.status(403);
    throw new Error('Action denied: You do not have permission to create Success Coaches');
  }

  const {
    name,
    email,
    password,
    phone,
    status = 'active',
    assignedUniversities = [],
    assignedSections = [],
    permissions = {},
  } = req.body;

  if (!name || !email || !password) {
    res.status(400);
    throw new Error('Name, email and password are required');
  }

  const existingUser = await User.findOne({ email: email.toLowerCase().trim() });
  if (existingUser) {
    res.status(400);
    throw new Error('A user with this email already exists');
  }

  // Strict backend validation of universities, sections, ownership & actor scope
  const validated = await validateAndNormalizeAssignments({
    actor: req.user,
    assignedUniversities,
    assignedSections,
    requireActiveUniversities: true,
    res,
  });

  // Managers cannot grant elevated behavioral concerns access unless they have it themselves
  const sanitizedPerms = pickPermissions(permissions);
  if (isManager(req.user) && !hasManagerPermission(req.user, 'viewBehavioralConcerns')) {
    sanitizedPerms.viewBehavioralConcerns = false;
  }

  const coach = await User.create({
    name: name.trim(),
    email: email.toLowerCase().trim(),
    password,
    phone: phone ? phone.trim() : '',
    role: 'coach',
    status: ['active', 'inactive'].includes(status) ? status : 'active',
    assignedUniversities: validated.assignedUniversities,
    assignedSections: validated.assignedSections,
    permissions: sanitizedPerms,
    createdBy: req.user._id,
    managedBy: isManager(req.user) ? req.user._id : null,
  });

  if (validated.assignedSections.length > 0) {
    await syncCoachSections(coach._id, [], validated.assignedSections);
  }

  await logManagementAudit({
    actor: req.user._id,
    actorRole: req.user.role,
    targetUser: coach._id,
    targetEntity: 'coach',
    action: 'create',
    universities: validated.assignedUniversities,
    sections: validated.assignedSections,
    newValue: {
      name: coach.name,
      email: coach.email,
      assignedUniversities: validated.assignedUniversities,
      assignedSections: validated.assignedSections,
    },
    req,
  });

  const populatedCoach = await User.findById(coach._id)
    .populate('assignedUniversities', 'name code location status')
    .populate('assignedSections', 'name code academicYear semester university status');

  res.status(201).json({
    success: true,
    message: 'Success Coach created successfully',
    data: populatedCoach,
  });
});

/**
 * @desc    Update Success Coach profile & assignments
 * @route   PUT /api/coaches/:id
 * @access  Private (Super Admin OR Manager with manageCoaches/assignCoachSections)
 */
const updateCoach = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    res.status(400);
    throw new Error('Invalid coach ID');
  }

  const canManage = isSuperAdmin(req.user) || hasManagerPermission(req.user, 'manageCoaches');
  const canAssign = isSuperAdmin(req.user) || hasManagerPermission(req.user, 'assignCoachSections');

  if (!canManage && !canAssign) {
    res.status(403);
    throw new Error('Action denied: You do not have permission to update Success Coaches');
  }

  const coach = await User.findOne({ _id: req.params.id, role: 'coach' });
  if (!coach) {
    res.status(404);
    throw new Error('Success Coach not found');
  }

  assertManagerCanAccessCoach(req.user, coach, res);

  const {
    name,
    email,
    phone,
    password,
    status,
    assignedUniversities,
    assignedSections,
    permissions,
  } = req.body;

  const previousAssignments = {
    assignedUniversities: (coach.assignedUniversities || []).map(idStr),
    assignedSections: (coach.assignedSections || []).map(idStr),
  };

  if (canManage) {
    if (email && email.toLowerCase().trim() !== coach.email) {
      const emailExists = await User.findOne({
        email: email.toLowerCase().trim(),
        _id: { $ne: coach._id },
      });
      if (emailExists) {
        res.status(400);
        throw new Error('Email is already registered to another user');
      }
      coach.email = email.toLowerCase().trim();
    }

    if (name) coach.name = name.trim();
    if (phone !== undefined) coach.phone = phone.trim();
    if (status && ['active', 'inactive'].includes(status)) coach.status = status;
    if (password) coach.password = password;

    if (permissions) {
      const merged = pickPermissions(
        permissions,
        coach.permissions?.toObject?.() || coach.permissions
      );
      if (isManager(req.user) && !hasManagerPermission(req.user, 'viewBehavioralConcerns')) {
        merged.viewBehavioralConcerns = coach.permissions?.viewBehavioralConcerns || false;
      }
      coach.permissions = merged;
    }
  }

  let assignmentUpdated = false;
  if (Array.isArray(assignedUniversities) || Array.isArray(assignedSections)) {
    if (!canAssign && !canManage) {
      res.status(403);
      throw new Error('Action denied: You do not have permission to assign coach sections');
    }

    const nextUniInput = Array.isArray(assignedUniversities)
      ? assignedUniversities
      : previousAssignments.assignedUniversities;
    const nextSecInput = Array.isArray(assignedSections)
      ? assignedSections
      : previousAssignments.assignedSections;

    const validated = await validateAndNormalizeAssignments({
      actor: req.user,
      assignedUniversities: nextUniInput,
      assignedSections: nextSecInput,
      requireActiveUniversities: true,
      res,
    });

    await syncCoachSections(
      coach._id,
      previousAssignments.assignedSections,
      validated.assignedSections
    );

    coach.assignedUniversities = validated.assignedUniversities;
    coach.assignedSections = validated.assignedSections;
    assignmentUpdated = true;
  }

  await coach.save();

  await logManagementAudit({
    actor: req.user._id,
    actorRole: req.user.role,
    targetUser: coach._id,
    targetEntity: assignmentUpdated ? 'assignment' : 'coach',
    action: assignmentUpdated ? 'coach_assignment_update' : 'update',
    universities: coach.assignedUniversities,
    sections: coach.assignedSections,
    previousValue: previousAssignments,
    newValue: {
      assignedUniversities: (coach.assignedUniversities || []).map(idStr),
      assignedSections: (coach.assignedSections || []).map(idStr),
    },
    req,
  });

  const updatedCoach = await User.findById(coach._id)
    .populate('assignedUniversities', 'name code location status')
    .populate('assignedSections', 'name code academicYear semester university status');

  res.status(200).json({
    success: true,
    message: 'Success Coach updated successfully',
    data: updatedCoach,
  });
});

/**
 * @desc    Get Coach's university and section assignments
 * @route   GET /api/coaches/:id/assignments
 * @access  Private (Super Admin OR scoped Manager)
 */
const getCoachAssignments = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    res.status(400);
    throw new Error('Invalid coach ID');
  }

  const coach = await User.findOne({ _id: req.params.id, role: 'coach' })
    .select('name email status assignedUniversities assignedSections createdBy')
    .populate('assignedUniversities', 'name code location status')
    .populate('assignedSections', 'name code academicYear semester university status');

  if (!coach) {
    res.status(404);
    throw new Error('Success Coach not found');
  }

  assertManagerCanAccessCoach(req.user, coach, res);

  // Group sections by university for cascading UI consumption
  const grouped = (coach.assignedUniversities || []).map((uni) => {
    const uniId = idStr(uni._id || uni);
    return {
      university: uni,
      sections: (coach.assignedSections || []).filter(
        (sec) => idStr(sec.university) === uniId
      ),
    };
  });

  res.status(200).json({
    success: true,
    data: {
      coachId: coach._id,
      name: coach.name,
      email: coach.email,
      assignedUniversities: coach.assignedUniversities,
      assignedSections: coach.assignedSections,
      groupedAssignments: grouped,
    },
  });
});

/**
 * @desc    Update Coach's university and section assignments strictly
 * @route   PUT /api/coaches/:id/assignments
 * @access  Private (Super Admin OR Manager with assignCoachSections)
 */
const updateCoachAssignments = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    res.status(400);
    throw new Error('Invalid coach ID');
  }

  const allowed =
    isSuperAdmin(req.user) ||
    hasManagerPermission(req.user, 'assignCoachSections') ||
    hasManagerPermission(req.user, 'manageCoaches');

  if (!allowed) {
    res.status(403);
    throw new Error('Action denied: You do not have permission to update coach assignments');
  }

  const coach = await User.findOne({ _id: req.params.id, role: 'coach' });
  if (!coach) {
    res.status(404);
    throw new Error('Success Coach not found');
  }

  assertManagerCanAccessCoach(req.user, coach, res);

  const { assignedUniversities = [], assignedSections = [], reason = '' } = req.body;
  const previousAssignments = {
    assignedUniversities: (coach.assignedUniversities || []).map(idStr),
    assignedSections: (coach.assignedSections || []).map(idStr),
  };

  const validated = await validateAndNormalizeAssignments({
    actor: req.user,
    assignedUniversities,
    assignedSections,
    requireActiveUniversities: true,
    res,
  });

  await syncCoachSections(
    coach._id,
    previousAssignments.assignedSections,
    validated.assignedSections
  );

  coach.assignedUniversities = validated.assignedUniversities;
  coach.assignedSections = validated.assignedSections;
  await coach.save();

  await logManagementAudit({
    actor: req.user._id,
    actorRole: req.user.role,
    targetUser: coach._id,
    targetEntity: 'assignment',
    action: 'coach_assignment_update',
    universities: validated.assignedUniversities,
    sections: validated.assignedSections,
    previousValue: previousAssignments,
    newValue: {
      assignedUniversities: validated.assignedUniversities,
      assignedSections: validated.assignedSections,
    },
    reason,
    req,
  });

  const updated = await User.findById(coach._id)
    .select('name email status assignedUniversities assignedSections')
    .populate('assignedUniversities', 'name code location status')
    .populate('assignedSections', 'name code academicYear semester university status');

  res.status(200).json({
    success: true,
    message: 'Coach assignments updated successfully',
    data: updated,
  });
});

/**
 * @desc    Update only permissions for a coach
 * @route   PATCH /api/coaches/:id/permissions
 * @access  Private (Super Admin only)
 */
const updateCoachPermissions = asyncHandler(async (req, res) => {
  const { permissions } = req.body;

  if (!permissions) {
    res.status(400);
    throw new Error('Permissions object is required');
  }

  const coach = await User.findOne({ _id: req.params.id, role: 'coach' });
  if (!coach) {
    res.status(404);
    throw new Error('Success Coach not found');
  }

  coach.permissions = pickPermissions(permissions, coach.permissions?.toObject?.() || coach.permissions);

  await coach.save();

  await logManagementAudit({
    actor: req.user._id,
    actorRole: req.user.role,
    targetUser: coach._id,
    targetEntity: 'coach',
    action: 'update',
    universities: coach.assignedUniversities,
    sections: coach.assignedSections,
    newValue: { permissions: coach.permissions },
    req,
  });

  res.status(200).json({
    success: true,
    message: 'Permissions updated successfully',
    data: coach.permissions,
  });
});

module.exports = {
  getCoaches,
  getCoachById,
  createCoach,
  updateCoach,
  getCoachAssignments,
  updateCoachAssignments,
  updateCoachPermissions,
};
