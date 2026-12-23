const User = require('../models/User');
const University = require('../models/University');
const Section = require('../models/Section');
const Student = require('../models/Student');
const ManagementAuditLog = require('../models/ManagementAuditLog');
const asyncHandler = require('../utils/asyncHandler');
const { pickManagerPermissions, pickPermissions } = require('../middleware/permissionMiddleware');
const { buildSafeSearchRegex, isValidObjectId } = require('../utils/security');
const { validateAndNormalizeAssignments } = require('../services/assignmentValidationService');
const { logManagementAudit } = require('../services/managementAuditService');

/**
 * Helper: attach real scope metrics (coach count, student count, section count) for managers
 */
const enrichManagersWithMetrics = async (managers) => {
  return Promise.all(
    managers.map(async (m) => {
      const uniIds = (m.assignedUniversities || []).map((u) => u._id || u);
      const secIds = (m.assignedSections || []).map((s) => s._id || s);

      let coachesCount = 0;
      let studentsCount = 0;
      let sectionsCount = 0;

      if (uniIds.length > 0) {
        const coachQuery = {
          role: 'coach',
          status: { $ne: 'archived' },
          assignedUniversities: { $in: uniIds },
        };
        const studentQuery = {
          status: 'active',
          university: { $in: uniIds },
        };
        const sectionQuery = {
          status: 'active',
          university: { $in: uniIds },
        };

        if (secIds.length > 0) {
          coachQuery.assignedSections = { $in: secIds };
          studentQuery.section = { $in: secIds };
          sectionQuery._id = { $in: secIds };
        }

        [coachesCount, studentsCount, sectionsCount] = await Promise.all([
          User.countDocuments(coachQuery),
          Student.countDocuments(studentQuery),
          Section.countDocuments(sectionQuery),
        ]);
      }

      const obj = m.toObject ? m.toObject() : { ...m };
      return {
        ...obj,
        metrics: {
          universitiesCount: uniIds.length,
          sectionsCount,
          coachesCount,
          studentsCount,
          hasSectionNarrowing: secIds.length > 0,
        },
      };
    })
  );
};

/**
 * Default sensible permission mapping for managers so existing Student 360° & report routes work smoothly
 */
const syncMirrorPermissions = (managerPerms = {}) => {
  return pickPermissions({
    addStudents: Boolean(managerPerms.manageStudents),
    editStudents: Boolean(managerPerms.manageStudents),
    deleteStudents: Boolean(managerPerms.manageStudents),
    editAttendance: Boolean(managerPerms.manageStudents),
    exportReports: Boolean(managerPerms.exportReports),
    viewStudent360: Boolean(
      managerPerms.viewRankings ||
        managerPerms.manageAssessments ||
        managerPerms.manageShortlists ||
        managerPerms.exportReports ||
        managerPerms.viewBehavioralConcerns
    ),
    editStudent360Profile: Boolean(managerPerms.manageStudents),
    addStudent360Observations: Boolean(managerPerms.manageStudents),
    viewBehavioralConcerns: Boolean(managerPerms.viewBehavioralConcerns),
    manageAssessments: Boolean(managerPerms.manageAssessments),
    manageShortlists: Boolean(managerPerms.manageShortlists),
    exportStudent360Reports: Boolean(managerPerms.exportReports),
  });
};

/**
 * @desc    Get all Managers with scope metrics
 * @route   GET /api/managers
 * @access  Private (Super Admin only)
 */
const getManagers = asyncHandler(async (req, res) => {
  const query = { role: 'manager' };

  if (req.query.status && req.query.status !== 'all') {
    query.status = req.query.status;
  } else if (!req.query.includeArchived) {
    query.status = { $ne: 'archived' };
  }

  if (req.query.university && isValidObjectId(req.query.university)) {
    query.assignedUniversities = req.query.university;
  }

  if (req.query.search) {
    const regex = buildSafeSearchRegex(req.query.search);
    if (regex) {
      query.$or = [{ name: regex }, { email: regex }, { phone: regex }];
    }
  }

  const managers = await User.find(query)
    .populate('assignedUniversities', 'name code location status')
    .populate('assignedSections', 'name code academicYear semester university status')
    .populate('createdBy', 'name email')
    .sort({ createdAt: -1 });

  const enriched = await enrichManagersWithMetrics(managers);

  res.status(200).json({
    success: true,
    count: enriched.length,
    data: enriched,
  });
});

/**
 * @desc    Get single Manager profile, metrics & recent audit logs
 * @route   GET /api/managers/:id
 * @access  Private (Super Admin only)
 */
const getManagerById = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    res.status(400);
    throw new Error('Invalid manager ID');
  }

  const manager = await User.findOne({ _id: req.params.id, role: 'manager' })
    .populate('assignedUniversities', 'name code location status')
    .populate('assignedSections', 'name code academicYear semester university status')
    .populate('createdBy', 'name email')
    .populate('archivedBy', 'name email');

  if (!manager) {
    res.status(404);
    throw new Error('Manager not found');
  }

  const [enriched] = await enrichManagersWithMetrics([manager]);

  const uniIds = (manager.assignedUniversities || []).map((u) => u._id || u);
  const secIds = (manager.assignedSections || []).map((s) => s._id || s);

  const coachQuery = { role: 'coach', status: { $ne: 'archived' } };
  if (uniIds.length > 0) {
    coachQuery.assignedUniversities = { $in: uniIds };
    if (secIds.length > 0) coachQuery.assignedSections = { $in: secIds };
  } else {
    coachQuery._id = { $in: [] };
  }

  const [coaches, auditLogs] = await Promise.all([
    User.find(coachQuery)
      .select('name email phone status assignedUniversities assignedSections')
      .populate('assignedUniversities', 'name code')
      .populate('assignedSections', 'name code')
      .sort({ name: 1 })
      .lean(),
    ManagementAuditLog.find({ targetUser: manager._id })
      .populate('actor', 'name email role')
      .sort({ createdAt: -1 })
      .limit(25)
      .lean(),
  ]);

  res.status(200).json({
    success: true,
    data: {
      ...enriched,
      coaches,
      auditLogs,
    },
  });
});

/**
 * @desc    Create new Manager account
 * @route   POST /api/managers
 * @access  Private (Super Admin only)
 */
const createManager = asyncHandler(async (req, res) => {
  const {
    name,
    email,
    password,
    phone = '',
    status = 'active',
    assignedUniversities = [],
    assignedSections = [],
    managerPermissions = {},
  } = req.body;

  if (!name || !email || !password) {
    res.status(400);
    throw new Error('Name, email, and password are required');
  }

  if (password.length < 6) {
    res.status(400);
    throw new Error('Password must be at least 6 characters');
  }

  if (!['active', 'inactive'].includes(status)) {
    res.status(400);
    throw new Error('Initial status must be active or inactive');
  }

  const normalizedEmail = email.toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    res.status(400);
    throw new Error('A user with this email already exists');
  }

  const validated = await validateAndNormalizeAssignments({
    actor: req.user,
    assignedUniversities,
    assignedSections,
    requireActiveUniversities: true,
    res,
  });

  const cleanManagerPerms = pickManagerPermissions(managerPermissions);
  const mirrorPerms = syncMirrorPermissions(cleanManagerPerms);

  const manager = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    password,
    phone: phone ? phone.trim() : '',
    role: 'manager',
    status,
    assignedUniversities: validated.assignedUniversities,
    assignedSections: validated.assignedSections,
    managerPermissions: cleanManagerPerms,
    permissions: mirrorPerms,
    createdBy: req.user._id,
  });

  await logManagementAudit({
    actor: req.user._id,
    actorRole: req.user.role,
    targetUser: manager._id,
    targetEntity: 'manager',
    action: 'create',
    universities: validated.assignedUniversities,
    sections: validated.assignedSections,
    newValue: {
      name: manager.name,
      email: manager.email,
      status: manager.status,
      assignedUniversities: validated.assignedUniversities,
      assignedSections: validated.assignedSections,
      managerPermissions: cleanManagerPerms,
    },
    req,
  });

  const populated = await User.findById(manager._id)
    .populate('assignedUniversities', 'name code location status')
    .populate('assignedSections', 'name code academicYear semester university status');

  res.status(201).json({
    success: true,
    message: 'Manager created successfully',
    data: populated,
  });
});

/**
 * @desc    Update Manager profile, assignments, and permissions
 * @route   PUT /api/managers/:id
 * @access  Private (Super Admin only)
 */
const updateManager = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    res.status(400);
    throw new Error('Invalid manager ID');
  }

  const manager = await User.findOne({ _id: req.params.id, role: 'manager' });
  if (!manager) {
    res.status(404);
    throw new Error('Manager not found');
  }

  const {
    name,
    email,
    phone,
    password,
    status,
    assignedUniversities,
    assignedSections,
    managerPermissions,
    reason = '',
  } = req.body;

  const previousValue = {
    name: manager.name,
    email: manager.email,
    phone: manager.phone,
    status: manager.status,
    assignedUniversities: (manager.assignedUniversities || []).map((u) => u.toString()),
    assignedSections: (manager.assignedSections || []).map((s) => s.toString()),
    managerPermissions: manager.managerPermissions?.toObject?.() || manager.managerPermissions,
  };

  if (email && email.toLowerCase().trim() !== manager.email) {
    const emailExists = await User.findOne({
      email: email.toLowerCase().trim(),
      _id: { $ne: manager._id },
    });
    if (emailExists) {
      res.status(400);
      throw new Error('Email is already registered to another user');
    }
    manager.email = email.toLowerCase().trim();
  }

  if (name) manager.name = name.trim();
  if (phone !== undefined) manager.phone = phone.trim();
  if (status && ['active', 'inactive', 'archived'].includes(status)) {
    manager.status = status;
    if (status === 'archived') {
      manager.archivedAt = new Date();
      manager.archivedBy = req.user._id;
    } else if (previousValue.status === 'archived') {
      manager.archivedAt = null;
      manager.archivedBy = null;
    }
  }
  if (password) {
    if (password.length < 6) {
      res.status(400);
      throw new Error('Password must be at least 6 characters');
    }
    manager.password = password;
  }

  let assignmentsChanged = false;
  if (Array.isArray(assignedUniversities) || Array.isArray(assignedSections)) {
    const nextUnis = Array.isArray(assignedUniversities)
      ? assignedUniversities
      : previousValue.assignedUniversities;
    const nextSecs = Array.isArray(assignedSections)
      ? assignedSections
      : Array.isArray(assignedUniversities)
      ? [] // When universities change without explicit sections, clear stale sections unless explicitly provided
      : previousValue.assignedSections;

    const validated = await validateAndNormalizeAssignments({
      actor: req.user,
      assignedUniversities: nextUnis,
      assignedSections: nextSecs,
      requireActiveUniversities: true,
      res,
    });

    manager.assignedUniversities = validated.assignedUniversities;
    manager.assignedSections = validated.assignedSections;
    assignmentsChanged = true;
  }

  if (managerPermissions && typeof managerPermissions === 'object') {
    const cleanPerms = pickManagerPermissions(
      managerPermissions,
      manager.managerPermissions?.toObject?.() || manager.managerPermissions
    );
    manager.managerPermissions = cleanPerms;
    manager.permissions = syncMirrorPermissions(cleanPerms);
  }

  await manager.save();

  await logManagementAudit({
    actor: req.user._id,
    actorRole: req.user.role,
    targetUser: manager._id,
    targetEntity: assignmentsChanged ? 'assignment' : 'manager',
    action: assignmentsChanged ? 'assign_universities' : 'update',
    universities: manager.assignedUniversities,
    sections: manager.assignedSections,
    previousValue,
    newValue: {
      name: manager.name,
      email: manager.email,
      phone: manager.phone,
      status: manager.status,
      assignedUniversities: (manager.assignedUniversities || []).map((u) => u.toString()),
      assignedSections: (manager.assignedSections || []).map((s) => s.toString()),
      managerPermissions: manager.managerPermissions?.toObject?.() || manager.managerPermissions,
    },
    reason,
    req,
  });

  const populated = await User.findById(manager._id)
    .populate('assignedUniversities', 'name code location status')
    .populate('assignedSections', 'name code academicYear semester university status');

  res.status(200).json({
    success: true,
    message: 'Manager updated successfully',
    data: populated,
  });
});

/**
 * @desc    Activate / deactivate / archive a Manager safely
 * @route   PATCH /api/managers/:id/status
 * @access  Private (Super Admin only)
 */
const updateManagerStatus = asyncHandler(async (req, res) => {
  const { status, reason = '' } = req.body;
  if (!['active', 'inactive', 'archived'].includes(status)) {
    res.status(400);
    throw new Error('Status must be active, inactive, or archived');
  }

  if (!isValidObjectId(req.params.id)) {
    res.status(400);
    throw new Error('Invalid manager ID');
  }

  const manager = await User.findOne({ _id: req.params.id, role: 'manager' });
  if (!manager) {
    res.status(404);
    throw new Error('Manager not found');
  }

  const prevStatus = manager.status;
  manager.status = status;
  if (status === 'archived') {
    manager.archivedAt = new Date();
    manager.archivedBy = req.user._id;
  } else if (prevStatus === 'archived') {
    manager.archivedAt = null;
    manager.archivedBy = null;
  }

  await manager.save();

  await logManagementAudit({
    actor: req.user._id,
    actorRole: req.user.role,
    targetUser: manager._id,
    targetEntity: 'manager',
    action: status === 'archived' ? 'archive' : 'status_change',
    universities: manager.assignedUniversities,
    sections: manager.assignedSections,
    previousValue: { status: prevStatus },
    newValue: { status },
    reason,
    req,
  });

  res.status(200).json({
    success: true,
    message: `Manager status updated to ${status}`,
    data: { id: manager._id, status: manager.status, archivedAt: manager.archivedAt },
  });
});

/**
 * @desc    Safe archive/delete of Manager (preserves all historical audit records & data)
 * @route   DELETE /api/managers/:id
 * @access  Private (Super Admin only)
 */
const archiveManager = asyncHandler(async (req, res) => {
  req.body = { status: 'archived', reason: req.body?.reason || 'Archived by Super Admin' };
  return updateManagerStatus(req, res);
});

/**
 * @desc    Get Manager's assigned universities & sections
 * @route   GET /api/managers/:id/assignments
 * @access  Private (Super Admin only)
 */
const getManagerAssignments = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    res.status(400);
    throw new Error('Invalid manager ID');
  }

  const manager = await User.findOne({ _id: req.params.id, role: 'manager' })
    .select('name email role status assignedUniversities assignedSections')
    .populate('assignedUniversities', 'name code location status')
    .populate('assignedSections', 'name code academicYear semester university status');

  if (!manager) {
    res.status(404);
    throw new Error('Manager not found');
  }

  res.status(200).json({
    success: true,
    data: {
      managerId: manager._id,
      name: manager.name,
      email: manager.email,
      assignedUniversities: manager.assignedUniversities,
      assignedSections: manager.assignedSections,
    },
  });
});

/**
 * @desc    Update Manager's assigned universities & sections
 * @route   PUT /api/managers/:id/assignments
 * @access  Private (Super Admin only)
 */
const updateManagerAssignments = asyncHandler(async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    res.status(400);
    throw new Error('Invalid manager ID');
  }

  const manager = await User.findOne({ _id: req.params.id, role: 'manager' });
  if (!manager) {
    res.status(404);
    throw new Error('Manager not found');
  }

  const { assignedUniversities = [], assignedSections = [], reason = '' } = req.body;
  const previousValue = {
    assignedUniversities: (manager.assignedUniversities || []).map((u) => u.toString()),
    assignedSections: (manager.assignedSections || []).map((s) => s.toString()),
  };

  const validated = await validateAndNormalizeAssignments({
    actor: req.user,
    assignedUniversities,
    assignedSections,
    requireActiveUniversities: true,
    res,
  });

  manager.assignedUniversities = validated.assignedUniversities;
  manager.assignedSections = validated.assignedSections;
  await manager.save();

  await logManagementAudit({
    actor: req.user._id,
    actorRole: req.user.role,
    targetUser: manager._id,
    targetEntity: 'assignment',
    action: 'assign_universities',
    universities: validated.assignedUniversities,
    sections: validated.assignedSections,
    previousValue,
    newValue: {
      assignedUniversities: validated.assignedUniversities,
      assignedSections: validated.assignedSections,
    },
    reason,
    req,
  });

  const populated = await User.findById(manager._id)
    .select('name email status assignedUniversities assignedSections')
    .populate('assignedUniversities', 'name code location status')
    .populate('assignedSections', 'name code academicYear semester university status');

  res.status(200).json({
    success: true,
    message: 'Manager assignments updated successfully',
    data: populated,
  });
});

/**
 * @desc    Get audit logs for management actions (Super Admin only)
 * @route   GET /api/managers/audit-logs
 * @access  Private (Super Admin only)
 */
const getManagementAuditLogs = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.targetEntity) filter.targetEntity = req.query.targetEntity;
  if (req.query.targetUser && isValidObjectId(req.query.targetUser)) {
    filter.targetUser = req.query.targetUser;
  }

  const logs = await ManagementAuditLog.find(filter)
    .populate('actor', 'name email role')
    .populate('targetUser', 'name email role')
    .sort({ createdAt: -1 })
    .limit(Math.min(200, Number(req.query.limit) || 100))
    .lean();

  res.status(200).json({
    success: true,
    count: logs.length,
    data: logs,
  });
});

module.exports = {
  getManagers,
  getManagerById,
  createManager,
  updateManager,
  updateManagerStatus,
  archiveManager,
  getManagerAssignments,
  updateManagerAssignments,
  getManagementAuditLogs,
};
