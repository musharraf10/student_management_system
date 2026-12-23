const mongoose = require('mongoose');
const Student = require('../../models/Student');
const University = require('../../models/University');
const Section = require('../../models/Section');
const StudentProfile = require('../../models/student360/StudentProfile');
const StudentSkill = require('../../models/student360/StudentSkill');
const BehavioralObservation = require('../../models/student360/BehavioralObservation');
const ParticipationLog = require('../../models/student360/ParticipationLog');
const Assessment = require('../../models/student360/Assessment');
const AssessmentResult = require('../../models/student360/AssessmentResult');
const CareerReadiness = require('../../models/student360/CareerReadiness');
const MentorEvaluation = require('../../models/student360/MentorEvaluation');
const Student360Snapshot = require('../../models/student360/Student360Snapshot');
const Shortlist = require('../../models/student360/Shortlist');
const Student360AuditLog = require('../../models/student360/Student360AuditLog');
const asyncHandler = require('../../utils/asyncHandler');
const { buildSafeSearchRegex, getPagination, isValidObjectId } = require('../../utils/security');
const { hasUserPermission } = require('../../middleware/permissionMiddleware');
const {
  isSuperAdmin,
  applyCoachScope,
  assertUniversityAccess,
  assertSectionAccess,
  assertStudentAccess,
  validateSectionBelongsToUniversity,
} = require('../../middleware/tenantMiddleware');
const { refreshStudentSnapshot, computeProfileCompletion } = require('../../services/student360/snapshotService');
const { logStudent360Audit } = require('../../services/student360/auditService');
const {
  generateStudentDossierExcel,
  generateCohortOrShortlistExcel,
} = require('../../services/student360/report360Service');

const READINESS_ORDER = { not_assessed: 0, developing: 1, almost_ready: 2, ready: 3 };

/**
 * Transparent match calculator for CEO shortlisting.
 * Never auto-excludes incomplete profiles; clearly explains matches & missing data.
 */
const evaluateCriteriaMatch = (snapshot, criteria = {}) => {
  const matchReasons = [];
  const missingData = [];
  let metCount = 0;
  let totalCriteria = 0;

  if (Array.isArray(criteria.requiredSkills) && criteria.requiredSkills.length > 0) {
    const have = new Set((snapshot.skillNames || []).map((s) => s.toLowerCase()));
    criteria.requiredSkills.forEach((skill) => {
      totalCriteria++;
      const norm = skill.toLowerCase().trim();
      if (have.has(norm)) {
        metCount++;
        matchReasons.push(`Has skill: ${skill}`);
      } else if ((snapshot.skillCount || 0) === 0) {
        missingData.push(`Skills not yet assessed (${skill})`);
      }
    });
  }

  if (criteria.minAssessmentScore !== null && criteria.minAssessmentScore !== undefined) {
    totalCriteria++;
    if (snapshot.avgAssessmentPercentage === null || snapshot.avgAssessmentPercentage === undefined) {
      missingData.push('Assessment score not recorded');
    } else if (snapshot.avgAssessmentPercentage >= criteria.minAssessmentScore) {
      metCount++;
      matchReasons.push(`Avg assessment ${snapshot.avgAssessmentPercentage}% >= ${criteria.minAssessmentScore}%`);
    }
  }

  if (criteria.minCgpa !== null && criteria.minCgpa !== undefined) {
    totalCriteria++;
    if (snapshot.currentCgpa === null || snapshot.currentCgpa === undefined) {
      missingData.push('CGPA not recorded');
    } else if (snapshot.currentCgpa >= criteria.minCgpa) {
      metCount++;
      matchReasons.push(`CGPA ${snapshot.currentCgpa} >= ${criteria.minCgpa}`);
    }
  }

  if (criteria.minAttendancePct !== null && criteria.minAttendancePct !== undefined) {
    totalCriteria++;
    if (snapshot.attendancePercentage === null || snapshot.attendancePercentage === undefined) {
      missingData.push('Attendance data not recorded');
    } else if (snapshot.attendancePercentage >= criteria.minAttendancePct) {
      metCount++;
      matchReasons.push(`Attendance ${snapshot.attendancePercentage}% >= ${criteria.minAttendancePct}%`);
    }
  }

  if (criteria.minReadinessTier) {
    totalCriteria++;
    const reqRank = READINESS_ORDER[criteria.minReadinessTier] || 0;
    const actualRank = READINESS_ORDER[snapshot.readinessTier || 'not_assessed'] || 0;
    if (snapshot.readinessTier === 'not_assessed') {
      missingData.push('Career readiness not assessed');
    } else if (actualRank >= reqRank) {
      metCount++;
      matchReasons.push(`Readiness tier: ${snapshot.readinessTier}`);
    }
  }

  const matchPercentage = totalCriteria > 0 ? Math.round((metCount / totalCriteria) * 100) : null;
  return { matchReasons, missingData, metCount, totalCriteria, matchPercentage };
};

const ensureSnapshot = async (studentId) => {
  let snap = await Student360Snapshot.findOne({ student: studentId });
  if (!snap) {
    snap = await refreshStudentSnapshot(studentId);
  }
  return snap;
};

// ============================================================================
// 1. PROFILE & OVERVIEW
// ============================================================================

const getStudent360Profile = asyncHandler(async (req, res) => {
  const student = req.targetStudent;
  const [profile, snapshot] = await Promise.all([
    StudentProfile.findOne({ student: student._id })
      .populate('createdBy', 'name email')
      .populate('updatedBy', 'name email'),
    ensureSnapshot(student._id),
  ]);

  res.status(200).json({
    success: true,
    data: { student, profile, snapshot },
  });
});

const getStudent360Overview = asyncHandler(async (req, res) => {
  const student = req.targetStudent;
  const canViewConcerns = hasUserPermission(req.user, 'viewBehavioralConcerns');

  const obsQuery = { student: student._id, isSuperseded: false };
  if (!canViewConcerns) {
    obsQuery.visibility = 'assigned_staff';
    obsQuery.sentiment = { $ne: 'concern' };
  }

  const [
    profile,
    snapshot,
    skills,
    recentAssessments,
    recentParticipation,
    recentObservations,
    career,
    recentEvaluations,
  ] = await Promise.all([
    StudentProfile.findOne({ student: student._id }).populate('updatedBy', 'name').lean(),
    ensureSnapshot(student._id),
    StudentSkill.find({ student: student._id, isLatest: true }).sort({ proficiency: -1 }).lean(),
    AssessmentResult.find({ student: student._id })
      .populate('assessment', 'title type subject maxScore conductedDate')
      .sort({ evaluationDate: -1 })
      .limit(5)
      .lean(),
    ParticipationLog.find({ student: student._id })
      .populate('recordedBy', 'name')
      .sort({ date: -1 })
      .limit(5)
      .lean(),
    BehavioralObservation.find(obsQuery)
      .populate('observer', 'name')
      .sort({ observedDate: -1 })
      .limit(5)
      .lean(),
    CareerReadiness.findOne({ student: student._id }).populate('updatedBy', 'name').lean(),
    MentorEvaluation.find({ student: student._id })
      .populate('evaluator', 'name')
      .sort({ evaluationDate: -1 })
      .limit(3)
      .lean(),
  ]);

  const strengths = skills.filter((s) => s.proficiency >= 4);
  const improvementSkills = skills.filter((s) => s.proficiency <= 2);

  const completion = computeProfileCompletion({
    profile,
    skillCount: skills.length,
    participationCount: snapshot?.participationCount || 0,
    observationCount:
      (snapshot?.positiveObsCount || 0) +
      (snapshot?.neutralObsCount || 0) +
      (snapshot?.concernObsCount || 0),
    assessmentCount: snapshot?.assessmentCount || 0,
    career,
    evaluationCount: recentEvaluations.length > 0 ? Math.max(recentEvaluations.length, 1) : 0,
  });

  res.status(200).json({
    success: true,
    data: {
      student,
      profile,
      snapshot,
      completion,
      skills: {
        total: skills.length,
        strengths,
        needsImprovement: improvementSkills,
        all: skills,
      },
      recentAssessments,
      recentParticipation,
      recentObservations,
      career,
      recentEvaluations,
      meta: {
        canViewConcerns,
        canEditProfile: hasUserPermission(req.user, 'editStudent360Profile'),
        canAddObservations: hasUserPermission(req.user, 'addStudent360Observations'),
      },
    },
  });
});

const upsertStudent360Profile = asyncHandler(async (req, res) => {
  const student = req.targetStudent;
  let profile = await StudentProfile.findOne({ student: student._id });
  const isNew = !profile;
  const previousValue = profile ? profile.toObject() : null;

  const allowedFields = [
    'branch',
    'yearOfStudy',
    'profilePhotoUrl',
    'dateOfBirth',
    'gender',
    'personalEmail',
    'address',
    'bio',
    'linkedinUrl',
    'githubUrl',
    'portfolioUrl',
    'resumeUrl',
    'academicInterests',
    'careerInterests',
    'projects',
    'achievements',
  ];

  const updatePayload = {};
  const changedFields = [];

  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      updatePayload[field] = req.body[field];
      changedFields.push(field);
    }
  }

  // Merge academics without wiping existing fields with undefined
  if (req.body.academics && typeof req.body.academics === 'object') {
    const existingAcad = profile?.academics?.toObject?.() || profile?.academics || {};
    updatePayload.academics = { ...existingAcad };
    for (const key of [
      'tenthPercentage',
      'tenthBoard',
      'tenthYear',
      'interOrDiplomaType',
      'interOrDiplomaPercentage',
      'interOrDiplomaYear',
      'currentCgpa',
      'activeBacklogs',
      'strongSubjects',
      'improvementAreas',
    ]) {
      if (req.body.academics[key] !== undefined) {
        updatePayload.academics[key] = req.body.academics[key];
      }
    }
    changedFields.push('academics');
  }

  if (!profile) {
    profile = await StudentProfile.create({
      student: student._id,
      university: student.university._id || student.university,
      section: student.section._id || student.section,
      ...updatePayload,
      createdBy: req.user._id,
      updatedBy: req.user._id,
    });
  } else {
    Object.assign(profile, updatePayload);
    profile.university = student.university._id || student.university;
    profile.section = student.section._id || student.section;
    profile.updatedBy = req.user._id;
    await profile.save();
  }

  const snapshot = await refreshStudentSnapshot(student._id);
  const refreshedProfile = await StudentProfile.findById(profile._id)
    .populate('updatedBy', 'name email');

  await logStudent360Audit({
    actor: req.user._id,
    student: student._id,
    university: student.university._id || student.university,
    section: student.section._id || student.section,
    entityType: 'profile',
    entityId: profile._id,
    action: isNew ? 'create' : 'update',
    changedFields,
    previousValue,
    newValue: refreshedProfile.toObject(),
    req,
  });

  res.status(isNew ? 201 : 200).json({
    success: true,
    message: isNew ? 'Student profile created' : 'Student profile updated',
    data: { profile: refreshedProfile, snapshot },
  });
});

// ============================================================================
// 2. ACADEMICS (SEMESTER RECORDS)
// ============================================================================

const getStudentAcademics = asyncHandler(async (req, res) => {
  const student = req.targetStudent;
  const profile = await StudentProfile.findOne({ student: student._id }).select('academics branch yearOfStudy updatedAt updatedBy').populate('updatedBy', 'name');
  res.status(200).json({
    success: true,
    data: profile || { academics: { semesterRecords: [], activeBacklogs: 0, strongSubjects: [], improvementAreas: [] } },
  });
});

const addSemesterAcademicRecord = asyncHandler(async (req, res) => {
  const student = req.targetStudent;
  const { semester, academicYear, cgpa, sgpa, backlogs, creditsEarned, remarks } = req.body;
  if (!semester) {
    res.status(400);
    throw new Error('Semester name is required');
  }

  let profile = await StudentProfile.findOne({ student: student._id });
  if (!profile) {
    profile = await StudentProfile.create({
      student: student._id,
      university: student.university._id || student.university,
      section: student.section._id || student.section,
      createdBy: req.user._id,
      updatedBy: req.user._id,
    });
  }

  profile.academics.semesterRecords.push({
    semester: semester.trim(),
    academicYear: academicYear || student.academicYear || '',
    cgpa: cgpa !== '' && cgpa !== undefined ? Number(cgpa) : null,
    sgpa: sgpa !== '' && sgpa !== undefined ? Number(sgpa) : null,
    backlogs: backlogs !== '' && backlogs !== undefined ? Number(backlogs) : 0,
    creditsEarned: creditsEarned !== '' && creditsEarned !== undefined ? Number(creditsEarned) : null,
    remarks: remarks || '',
    recordedAt: new Date(),
  });
  if (cgpa !== '' && cgpa !== undefined) profile.academics.currentCgpa = Number(cgpa);
  if (backlogs !== '' && backlogs !== undefined) profile.academics.activeBacklogs = Number(backlogs);
  profile.updatedBy = req.user._id;
  await profile.save();

  const snapshot = await refreshStudentSnapshot(student._id);
  const newRec = profile.academics.semesterRecords[profile.academics.semesterRecords.length - 1];

  await logStudent360Audit({
    actor: req.user._id,
    student: student._id,
    university: student.university._id || student.university,
    section: student.section._id || student.section,
    entityType: 'academics',
    entityId: newRec._id,
    action: 'create',
    changedFields: ['academics.semesterRecords'],
    newValue: newRec.toObject(),
    req,
  });

  res.status(201).json({ success: true, data: { profile, snapshot } });
});

const updateSemesterAcademicRecord = asyncHandler(async (req, res) => {
  const { recordId } = req.params;
  if (!isValidObjectId(recordId)) {
    res.status(400);
    throw new Error('Invalid academic record ID');
  }
  const profile = await StudentProfile.findOne({ 'academics.semesterRecords._id': recordId });
  if (!profile) {
    res.status(404);
    throw new Error('Academic record not found');
  }
  assertStudentAccess(req.user, profile, res);

  const rec = profile.academics.semesterRecords.id(recordId);
  const prev = rec.toObject();
  ['semester', 'academicYear', 'cgpa', 'sgpa', 'backlogs', 'creditsEarned', 'remarks'].forEach((k) => {
    if (req.body[k] !== undefined) rec[k] = req.body[k];
  });
  profile.updatedBy = req.user._id;
  await profile.save();
  const snapshot = await refreshStudentSnapshot(profile.student);

  await logStudent360Audit({
    actor: req.user._id,
    student: profile.student,
    university: profile.university,
    section: profile.section,
    entityType: 'academics',
    entityId: rec._id,
    action: 'update',
    previousValue: prev,
    newValue: rec.toObject(),
    req,
  });

  res.status(200).json({ success: true, data: { profile, snapshot } });
});

// ============================================================================
// 3. TECHNICAL SKILLS
// ============================================================================

const getStudentSkills = asyncHandler(async (req, res) => {
  const student = req.targetStudent;
  const includeHistory = req.query.includeHistory === 'true';
  const query = { student: student._id };
  if (!includeHistory) query.isLatest = true;

  const skills = await StudentSkill.find(query)
    .populate('assessedBy', 'name email')
    .sort({ category: 1, skillName: 1, assessmentDate: -1 });

  res.status(200).json({
    success: true,
    count: skills.length,
    categories: StudentSkill.SKILL_CATEGORIES,
    data: skills,
  });
});

const addStudentSkill = asyncHandler(async (req, res) => {
  const student = req.targetStudent;
  const { skillName, category, proficiency, evidence, referenceUrl, assessmentDate } = req.body;

  if (!skillName || !category || !proficiency) {
    res.status(400);
    throw new Error('skillName, category, and proficiency (1-5) are required');
  }

  // Mark previous assessments for the same skill as historical
  await StudentSkill.updateMany(
    { student: student._id, skillName: new RegExp(`^${skillName.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), isLatest: true },
    { $set: { isLatest: false } }
  );

  const skill = await StudentSkill.create({
    student: student._id,
    university: student.university._id || student.university,
    section: student.section._id || student.section,
    skillName: skillName.trim(),
    category,
    proficiency: Number(proficiency),
    evidence: evidence || '',
    referenceUrl: referenceUrl || '',
    assessmentDate: assessmentDate ? new Date(assessmentDate) : new Date(),
    assessedBy: req.user._id,
    createdBy: req.user._id,
    updatedBy: req.user._id,
    isLatest: true,
  });

  await refreshStudentSnapshot(student._id);
  const populated = await StudentSkill.findById(skill._id).populate('assessedBy', 'name email');

  await logStudent360Audit({
    actor: req.user._id,
    student: student._id,
    university: skill.university,
    section: skill.section,
    entityType: 'skill',
    entityId: skill._id,
    action: 'create',
    newValue: populated.toObject(),
    req,
  });

  res.status(201).json({ success: true, data: populated });
});

const updateStudentSkill = asyncHandler(async (req, res) => {
  const skill = await StudentSkill.findById(req.params.skillId);
  if (!skill) {
    res.status(404);
    throw new Error('Skill assessment not found');
  }
  assertStudentAccess(req.user, skill, res);
  const prev = skill.toObject();

  ['skillName', 'category', 'proficiency', 'evidence', 'referenceUrl', 'assessmentDate'].forEach((k) => {
    if (req.body[k] !== undefined) skill[k] = req.body[k];
  });
  skill.updatedBy = req.user._id;
  await skill.save();
  await refreshStudentSnapshot(skill.student);

  await logStudent360Audit({
    actor: req.user._id,
    student: skill.student,
    university: skill.university,
    section: skill.section,
    entityType: 'skill',
    entityId: skill._id,
    action: 'update',
    previousValue: prev,
    newValue: skill.toObject(),
    req,
  });

  res.status(200).json({ success: true, data: skill });
});

const deleteStudentSkill = asyncHandler(async (req, res) => {
  const skill = await StudentSkill.findById(req.params.skillId);
  if (!skill) {
    res.status(404);
    throw new Error('Skill assessment not found');
  }
  assertStudentAccess(req.user, skill, res);
  await skill.deleteOne();

  // Promote most recent remaining historical assessment for that skill if needed
  const latestRemaining = await StudentSkill.findOne({
    student: skill.student,
    skillName: skill.skillName,
  }).sort({ assessmentDate: -1, createdAt: -1 });
  if (latestRemaining && !latestRemaining.isLatest) {
    latestRemaining.isLatest = true;
    await latestRemaining.save();
  }

  await refreshStudentSnapshot(skill.student);
  await logStudent360Audit({
    actor: req.user._id,
    student: skill.student,
    university: skill.university,
    section: skill.section,
    entityType: 'skill',
    entityId: skill._id,
    action: 'delete',
    previousValue: skill.toObject(),
    req,
  });

  res.status(200).json({ success: true, message: 'Skill entry removed' });
});

// ============================================================================
// 4. CLASSROOM PARTICIPATION
// ============================================================================

const getStudentParticipation = asyncHandler(async (req, res) => {
  const student = req.targetStudent;
  const { page, limit, skip } = getPagination(req.query, 25, 100);
  const [total, logs] = await Promise.all([
    ParticipationLog.countDocuments({ student: student._id }),
    ParticipationLog.find({ student: student._id })
      .populate('recordedBy', 'name email')
      .sort({ date: -1 })
      .skip(skip)
      .limit(limit),
  ]);

  res.status(200).json({
    success: true,
    count: logs.length,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    types: ParticipationLog.PARTICIPATION_TYPES,
    data: logs,
  });
});

const addStudentParticipation = asyncHandler(async (req, res) => {
  const student = req.targetStudent;
  const { date, sessionTopic, participationType, rating, observation, evidence } = req.body;
  if (!sessionTopic || !rating) {
    res.status(400);
    throw new Error('sessionTopic and rating (1-5) are required');
  }

  const log = await ParticipationLog.create({
    student: student._id,
    university: student.university._id || student.university,
    section: student.section._id || student.section,
    date: date ? new Date(date) : new Date(),
    sessionTopic: sessionTopic.trim(),
    participationType: participationType || 'other',
    rating: Number(rating),
    observation: observation || '',
    evidence: evidence || '',
    recordedBy: req.user._id,
    createdBy: req.user._id,
  });

  await refreshStudentSnapshot(student._id);
  const populated = await ParticipationLog.findById(log._id).populate('recordedBy', 'name email');

  await logStudent360Audit({
    actor: req.user._id,
    student: student._id,
    university: log.university,
    section: log.section,
    entityType: 'participation',
    entityId: log._id,
    action: 'create',
    newValue: populated.toObject(),
    req,
  });

  res.status(201).json({ success: true, data: populated });
});

// ============================================================================
// 5. BEHAVIOURAL OBSERVATIONS (APPEND-ONLY & VISIBILITY RESTRICTED)
// ============================================================================

const getStudentObservations = asyncHandler(async (req, res) => {
  const student = req.targetStudent;
  const canViewConcerns = hasUserPermission(req.user, 'viewBehavioralConcerns');
  const query = { student: student._id };

  if (req.query.includeSuperseded !== 'true') {
    query.isSuperseded = false;
  }
  if (!canViewConcerns) {
    query.visibility = 'assigned_staff';
    query.sentiment = { $ne: 'concern' };
  }
  if (req.query.category) query.category = req.query.category;
  if (req.query.sentiment && (canViewConcerns || req.query.sentiment !== 'concern')) {
    query.sentiment = req.query.sentiment;
  }

  const observations = await BehavioralObservation.find(query)
    .populate('observer', 'name email role')
    .sort({ observedDate: -1, createdAt: -1 });

  res.status(200).json({
    success: true,
    count: observations.length,
    categories: BehavioralObservation.OBSERVATION_CATEGORIES,
    canViewConcerns,
    data: observations,
  });
});

const getObservationById = asyncHandler(async (req, res) => {
  const obs = await BehavioralObservation.findById(req.params.observationId)
    .populate('observer', 'name email role')
    .populate('student', 'name rollNumber');
  if (!obs) {
    res.status(404);
    throw new Error('Observation not found');
  }
  assertStudentAccess(req.user, obs, res);
  if (
    (obs.visibility === 'management_only' || obs.sentiment === 'concern') &&
    !hasUserPermission(req.user, 'viewBehavioralConcerns')
  ) {
    res.status(403);
    throw new Error('Access denied: Sensitive observations require viewBehavioralConcerns permission');
  }
  res.status(200).json({ success: true, data: obs });
});

const addStudentObservation = asyncHandler(async (req, res) => {
  const student = req.targetStudent;
  const {
    category,
    sentiment,
    observation,
    evidence,
    observedDate,
    recommendedAction,
    visibility,
    followUpDate,
    supersedes,
  } = req.body;

  if (!category || !observation || !evidence) {
    res.status(400);
    throw new Error('category, specific observation, and supporting evidence are required');
  }

  // Restrict visibility of concerns safely
  const effectiveSentiment = sentiment || 'neutral';
  let effectiveVisibility = visibility || (effectiveSentiment === 'concern' ? 'management_only' : 'assigned_staff');
  if (effectiveVisibility === 'management_only' && !isSuperAdmin(req.user) && effectiveSentiment !== 'concern') {
    effectiveVisibility = 'management_only';
  }

  let supersededDoc = null;
  if (supersedes && isValidObjectId(supersedes)) {
    supersededDoc = await BehavioralObservation.findById(supersedes);
    if (supersededDoc && supersededDoc.student.toString() === student._id.toString()) {
      supersededDoc.isSuperseded = true;
      await supersededDoc.save();
    }
  }

  const created = await BehavioralObservation.create({
    student: student._id,
    university: student.university._id || student.university,
    section: student.section._id || student.section,
    category,
    sentiment: effectiveSentiment,
    observation: observation.trim(),
    evidence: evidence.trim(),
    observedDate: observedDate ? new Date(observedDate) : new Date(),
    observer: req.user._id,
    recommendedAction: recommendedAction || '',
    visibility: effectiveVisibility,
    followUpDate: followUpDate ? new Date(followUpDate) : null,
    supersedes: supersededDoc ? supersededDoc._id : null,
    createdBy: req.user._id,
  });

  await refreshStudentSnapshot(student._id);
  const populated = await BehavioralObservation.findById(created._id).populate('observer', 'name email role');

  await logStudent360Audit({
    actor: req.user._id,
    student: student._id,
    university: created.university,
    section: created.section,
    entityType: 'observation',
    entityId: created._id,
    action: supersededDoc ? 'amend' : 'create',
    previousValue: supersededDoc ? supersededDoc.toObject() : null,
    newValue: populated.toObject(),
    req,
  });

  res.status(201).json({ success: true, data: populated });
});

// ============================================================================
// 6. ASSESSMENTS & RESULTS
// ============================================================================

const getAssessments = asyncHandler(async (req, res) => {
  const query = {};
  applyCoachScope(req.user, query, {
    universityParam: req.query.university,
    sectionParam: req.query.section,
    requireSection: false,
    res,
  });

  // For coaches or section-restricted managers without a specific section filter
  if (!isSuperAdmin(req.user) && !req.query.section && (req.user.role !== 'manager' || (req.user.assignedSections || []).length > 0)) {
    query.$or = [
      { section: { $in: req.user.assignedSections || [] } },
      { section: null },
    ];
  }

  if (req.query.type) query.type = req.query.type;
  if (req.query.status) query.status = req.query.status;

  const { page, limit, skip } = getPagination(req.query, 25, 100);
  const [total, assessments] = await Promise.all([
    Assessment.countDocuments(query),
    Assessment.find(query)
      .populate('university', 'name code')
      .populate('section', 'name code')
      .populate('createdBy', 'name')
      .sort({ conductedDate: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
  ]);

  // Attach result counts in a single aggregation (no N+1)
  const ids = assessments.map((a) => a._id);
  const resultCounts = await AssessmentResult.aggregate([
    { $match: { assessment: { $in: ids } } },
    {
      $group: {
        _id: '$assessment',
        count: { $sum: 1 },
        avgPercentage: { $avg: '$percentage' },
      },
    },
  ]);
  const statsMap = new Map(resultCounts.map((r) => [r._id.toString(), r]));

  const enriched = assessments.map((a) => {
    const st = statsMap.get(a._id.toString());
    return {
      ...a,
      resultCount: st?.count || 0,
      avgPercentage: st?.avgPercentage ? Math.round(st.avgPercentage * 100) / 100 : null,
    };
  });

  res.status(200).json({
    success: true,
    count: enriched.length,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    types: Assessment.ASSESSMENT_TYPES,
    data: enriched,
  });
});

const createAssessment = asyncHandler(async (req, res) => {
  const { title, description, type, subject, university, section, academicYear, maxScore, passingScore, conductedDate } = req.body;
  if (!title || !type || !university || !maxScore) {
    res.status(400);
    throw new Error('title, type, university, and maxScore are required');
  }

  assertUniversityAccess(req.user, university, res);
  if (section) {
    await validateSectionBelongsToUniversity(section, university, res);
    assertSectionAccess(req.user, section, res, university);
  } else if (!isSuperAdmin(req.user)) {
    res.status(403);
    throw new Error('Coaches must specify an assigned section when creating an assessment');
  }

  const assessment = await Assessment.create({
    title: title.trim(),
    description: description || '',
    type,
    subject: subject || '',
    university,
    section: section || null,
    academicYear: academicYear || '',
    maxScore: Number(maxScore),
    passingScore: passingScore !== undefined && passingScore !== '' ? Number(passingScore) : null,
    conductedDate: conductedDate ? new Date(conductedDate) : new Date(),
    createdBy: req.user._id,
    updatedBy: req.user._id,
  });

  await logStudent360Audit({
    actor: req.user._id,
    university: assessment.university,
    section: assessment.section,
    entityType: 'assessment',
    entityId: assessment._id,
    action: 'create',
    newValue: assessment.toObject(),
    req,
  });

  res.status(201).json({ success: true, data: assessment });
});

const getAssessmentById = asyncHandler(async (req, res) => {
  const assessment = await Assessment.findById(req.params.assessmentId)
    .populate('university', 'name code')
    .populate('section', 'name code')
    .populate('createdBy', 'name');
  if (!assessment) {
    res.status(404);
    throw new Error('Assessment not found');
  }

  if (assessment.section) {
    assertSectionAccess(req.user, assessment.section._id || assessment.section, res, assessment.university._id || assessment.university);
  } else {
    assertUniversityAccess(req.user, assessment.university._id || assessment.university, res);
  }

  const resultsQuery = { assessment: assessment._id };
  if (!isSuperAdmin(req.user) && (req.user.role !== 'manager' || (req.user.assignedSections || []).length > 0)) {
    resultsQuery.section = { $in: req.user.assignedSections || [] };
  }
  const results = await AssessmentResult.find(resultsQuery)
    .populate('student', 'name rollNumber niatId section')
    .populate('evaluator', 'name')
    .sort({ percentage: -1 });

  res.status(200).json({ success: true, data: { assessment, results } });
});

const updateAssessment = asyncHandler(async (req, res) => {
  const assessment = await Assessment.findById(req.params.assessmentId);
  if (!assessment) {
    res.status(404);
    throw new Error('Assessment not found');
  }
  if (assessment.section) {
    assertSectionAccess(req.user, assessment.section, res, assessment.university);
  } else if (!isSuperAdmin(req.user)) {
    res.status(403);
    throw new Error('Only Super Admin can update university-wide assessments');
  }

  ['title', 'description', 'type', 'subject', 'academicYear', 'maxScore', 'passingScore', 'conductedDate', 'status'].forEach((k) => {
    if (req.body[k] !== undefined) assessment[k] = req.body[k];
  });
  assessment.updatedBy = req.user._id;
  await assessment.save();

  res.status(200).json({ success: true, data: assessment });
});

const saveAssessmentResults = asyncHandler(async (req, res) => {
  const assessment = await Assessment.findById(req.params.assessmentId);
  if (!assessment) {
    res.status(404);
    throw new Error('Assessment not found');
  }
  if (assessment.section) {
    assertSectionAccess(req.user, assessment.section, res, assessment.university);
  } else {
    assertUniversityAccess(req.user, assessment.university, res);
  }

  const { results } = req.body;
  if (!Array.isArray(results) || results.length === 0) {
    res.status(400);
    throw new Error('Provide a non-empty results array');
  }

  const saved = [];
  const errors = [];

  for (const item of results) {
    if (!item.studentId || !isValidObjectId(item.studentId)) {
      errors.push({ studentId: item.studentId, reason: 'Invalid studentId' });
      continue;
    }
    const student = await Student.findById(item.studentId).select('university section');
    if (!student) {
      errors.push({ studentId: item.studentId, reason: 'Student not found' });
      continue;
    }
    if (student.university.toString() !== assessment.university.toString()) {
      errors.push({ studentId: item.studentId, reason: 'Student does not belong to assessment university' });
      continue;
    }
    if (!isSuperAdmin(req.user)) {
      try {
        assertStudentAccess(req.user, student);
      } catch {
        errors.push({ studentId: item.studentId, reason: 'Access denied to this student' });
        continue;
      }
    }

    const score = Number(item.score);
    if (!Number.isFinite(score) || score < 0 || score > assessment.maxScore) {
      errors.push({ studentId: item.studentId, reason: `Score must be between 0 and ${assessment.maxScore}` });
      continue;
    }

    let existing = await AssessmentResult.findOne({ assessment: assessment._id, student: student._id });
    if (existing) {
      existing.score = score;
      existing.maxScore = assessment.maxScore;
      existing.grade = item.grade || '';
      existing.remarks = item.remarks !== undefined ? item.remarks : existing.remarks;
      existing.evidenceUrl = item.evidenceUrl !== undefined ? item.evidenceUrl : existing.evidenceUrl;
      existing.evaluator = req.user._id;
      existing.evaluationDate = item.evaluationDate ? new Date(item.evaluationDate) : new Date();
      existing.updatedBy = req.user._id;
      await existing.save();
    } else {
      existing = await AssessmentResult.create({
        assessment: assessment._id,
        student: student._id,
        university: student.university,
        section: student.section,
        score,
        maxScore: assessment.maxScore,
        grade: item.grade || '',
        remarks: item.remarks || '',
        evidenceUrl: item.evidenceUrl || '',
        evaluator: req.user._id,
        evaluationDate: item.evaluationDate ? new Date(item.evaluationDate) : new Date(),
        createdBy: req.user._id,
        updatedBy: req.user._id,
      });
    }

    await refreshStudentSnapshot(student._id);
    saved.push(existing);
  }

  await logStudent360Audit({
    actor: req.user._id,
    university: assessment.university,
    section: assessment.section,
    entityType: 'assessment_result',
    entityId: assessment._id,
    action: 'update',
    newValue: { savedCount: saved.length, errorCount: errors.length },
    req,
  });

  res.status(200).json({
    success: true,
    savedCount: saved.length,
    errorCount: errors.length,
    errors,
    data: saved,
  });
});

const getStudentAssessmentResults = asyncHandler(async (req, res) => {
  const student = req.targetStudent;
  const results = await AssessmentResult.find({ student: student._id })
    .populate('assessment', 'title type subject maxScore passingScore conductedDate')
    .populate('evaluator', 'name')
    .sort({ evaluationDate: -1 });
  res.status(200).json({ success: true, count: results.length, data: results });
});

// ============================================================================
// 7. CAREER READINESS
// ============================================================================

const getStudentCareerReadiness = asyncHandler(async (req, res) => {
  const student = req.targetStudent;
  const career = await CareerReadiness.findOne({ student: student._id }).populate('updatedBy', 'name email');
  res.status(200).json({ success: true, data: career });
});

const upsertStudentCareerReadiness = asyncHandler(async (req, res) => {
  const student = req.targetStudent;
  let career = await CareerReadiness.findOne({ student: student._id });
  const isNew = !career;
  const prev = career ? career.toObject() : null;

  const fields = [
    'englishCommunication',
    'selfIntroduction',
    'presentationSkills',
    'resumeReadiness',
    'technicalInterviewReadiness',
    'hrInterviewReadiness',
    'groupDiscussion',
    'preferredJobRoles',
    'careerInterests',
    'placementStatus',
    'internshipStatus',
    'notes',
  ];

  const payload = {};
  const changedFields = [];
  for (const k of fields) {
    if (req.body[k] !== undefined) {
      payload[k] = req.body[k] === '' ? null : req.body[k];
      changedFields.push(k);
    }
  }

  if (!career) {
    career = await CareerReadiness.create({
      student: student._id,
      university: student.university._id || student.university,
      section: student.section._id || student.section,
      ...payload,
      createdBy: req.user._id,
      updatedBy: req.user._id,
    });
  } else {
    Object.assign(career, payload);
    career.updatedBy = req.user._id;
    await career.save();
  }

  const snapshot = await refreshStudentSnapshot(student._id);

  await logStudent360Audit({
    actor: req.user._id,
    student: student._id,
    university: career.university,
    section: career.section,
    entityType: 'career',
    entityId: career._id,
    action: isNew ? 'create' : 'update',
    changedFields,
    previousValue: prev,
    newValue: career.toObject(),
    req,
  });

  res.status(isNew ? 201 : 200).json({ success: true, data: { career, snapshot } });
});

// ============================================================================
// 8. MENTOR EVALUATIONS (IMMUTABLE MONTHLY SNAPSHOTS)
// ============================================================================

const getStudentEvaluations = asyncHandler(async (req, res) => {
  const student = req.targetStudent;
  const evaluations = await MentorEvaluation.find({ student: student._id })
    .populate('evaluator', 'name email role')
    .sort({ evaluationDate: -1, createdAt: -1 });
  res.status(200).json({ success: true, count: evaluations.length, data: evaluations });
});

const addStudentEvaluation = asyncHandler(async (req, res) => {
  const student = req.targetStudent;
  const now = new Date();
  const defaultPeriod = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const evaluation = await MentorEvaluation.create({
    student: student._id,
    university: student.university._id || student.university,
    section: student.section._id || student.section,
    periodLabel: (req.body.periodLabel || defaultPeriod).trim(),
    evaluationDate: req.body.evaluationDate ? new Date(req.body.evaluationDate) : now,
    academicProgress: Number(req.body.academicProgress),
    technicalImprovement: Number(req.body.technicalImprovement),
    classroomInteraction: Number(req.body.classroomInteraction),
    communication: Number(req.body.communication),
    problemSolving: Number(req.body.problemSolving),
    learningConsistency: Number(req.body.learningConsistency),
    careerReadiness: Number(req.body.careerReadiness),
    strengths: req.body.strengths || '',
    improvementAreas: req.body.improvementAreas || '',
    achievements: req.body.achievements || '',
    recommendations: req.body.recommendations || '',
    nextMonthGoals: req.body.nextMonthGoals || '',
    supportFlag: req.body.supportFlag || 'none',
    evaluator: req.user._id,
    createdBy: req.user._id,
  });

  await refreshStudentSnapshot(student._id);
  const populated = await MentorEvaluation.findById(evaluation._id).populate('evaluator', 'name email role');

  await logStudent360Audit({
    actor: req.user._id,
    student: student._id,
    university: evaluation.university,
    section: evaluation.section,
    entityType: 'evaluation',
    entityId: evaluation._id,
    action: 'create',
    newValue: populated.toObject(),
    req,
  });

  res.status(201).json({ success: true, data: populated });
});

// ============================================================================
// 9. MANAGEMENT DIRECTORY, DASHBOARD & ANALYTICS (SNAPSHOT-BACKED)
// ============================================================================

const buildDirectoryQuery = async (user, q = {}, res) => {
  const filter = { status: q.status && q.status !== 'all' ? q.status : 'active' };
  applyCoachScope(user, filter, {
    universityParam: q.university,
    sectionParam: q.section,
    res,
  });

  if (q.branch) filter.branch = String(q.branch).toUpperCase().trim();
  if (q.yearOfStudy) filter.yearOfStudy = Number(q.yearOfStudy);
  if (q.academicYear) filter.academicYear = q.academicYear;
  if (q.readinessTier) filter.readinessTier = q.readinessTier;
  if (q.placementStatus) filter.placementStatus = q.placementStatus;
  if (q.supportFlag) filter.latestSupportFlag = q.supportFlag;
  if (q.skill) {
    filter.skillNames = String(q.skill).toLowerCase().trim();
  }
  if (q.minAssessment !== undefined && q.minAssessment !== '') {
    filter.avgAssessmentPercentage = { $gte: Number(q.minAssessment) };
  }
  if (q.minCgpa !== undefined && q.minCgpa !== '') {
    filter.currentCgpa = { $gte: Number(q.minCgpa) };
  }
  if (q.minAttendance !== undefined && q.minAttendance !== '') {
    filter.attendancePercentage = { $gte: Number(q.minAttendance) };
  }
  if (q.minCompletion !== undefined && q.minCompletion !== '') {
    filter.completionPercentage = { ...(filter.completionPercentage || {}), $gte: Number(q.minCompletion) };
  }
  if (q.maxCompletion !== undefined && q.maxCompletion !== '') {
    filter.completionPercentage = { ...(filter.completionPercentage || {}), $lte: Number(q.maxCompletion) };
  }
  if (q.hasProjects === 'true') {
    filter.projectCount = { $gt: 0 };
  }
  if (q.search) {
    const regex = buildSafeSearchRegex(q.search);
    if (regex) {
      const matchingStudents = await Student.find({
        $or: [{ name: regex }, { rollNumber: regex }, { niatId: regex }],
      })
        .select('_id')
        .limit(500)
        .lean();
      filter.student = { $in: matchingStudents.map((s) => s._id) };
    }
  }
  return filter;
};

const getStudent360Directory = asyncHandler(async (req, res) => {
  // Ensure any active student missing a snapshot gets one lazily only if small gap
  const studentScope = { status: 'active' };
  applyCoachScope(req.user, studentScope, {
    universityParam: req.query.university,
    sectionParam: req.query.section,
    res,
  });
  const [studentCount, snapshotCount] = await Promise.all([
    Student.countDocuments(studentScope),
    Student360Snapshot.countDocuments(studentScope),
  ]);
  if (studentCount > snapshotCount && studentCount - snapshotCount <= 250) {
    const existingSnapIds = await Student360Snapshot.distinct('student', studentScope);
    const missing = await Student.find({ ...studentScope, _id: { $nin: existingSnapIds } }).select('_id').lean();
    for (const m of missing) {
      await refreshStudentSnapshot(m._id);
    }
  }

  const filter = await buildDirectoryQuery(req.user, req.query, res);
  const { page, limit, skip } = getPagination(req.query, 20, 100);

  const sortMap = {
    completion: { completionPercentage: -1 },
    assessment: { avgAssessmentPercentage: -1 },
    cgpa: { currentCgpa: -1 },
    attendance: { attendancePercentage: -1 },
    skills: { avgSkillProficiency: -1 },
    updated: { lastComputedAt: -1 },
  };
  const sort = sortMap[req.query.sort] || { completionPercentage: -1, lastComputedAt: -1 };

  const [total, snapshots] = await Promise.all([
    Student360Snapshot.countDocuments(filter),
    Student360Snapshot.find(filter)
      .populate('student', 'name rollNumber niatId academicYear status')
      .populate('university', 'name code')
      .populate('section', 'name code semester assignedCoaches')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
  ]);

  res.status(200).json({
    success: true,
    count: snapshots.length,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    data: snapshots,
  });
});

const getStudent360Dashboard = asyncHandler(async (req, res) => {
  const scope = { status: 'active' };
  applyCoachScope(req.user, scope, {
    universityParam: req.query.university,
    sectionParam: req.query.section,
    res,
  });

  const currentPeriod = req.query.period || `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

  const [
    totalActiveStudents,
    kpis,
    uniDist,
    readinessDist,
    skillDist,
    sectionCompletion,
    shortlistedStudentIds,
  ] = await Promise.all([
    Student.countDocuments(scope),
    Student360Snapshot.aggregate([
      { $match: scope },
      {
        $group: {
          _id: null,
          totalSnapshots: { $sum: 1 },
          completedProfiles: { $sum: { $cond: [{ $gte: ['$completionPercentage', 75] }, 1, 0] } },
          incompleteProfiles: { $sum: { $cond: [{ $lt: ['$completionPercentage', 75] }, 1, 0] } },
          evaluatedThisPeriod: { $sum: { $cond: [{ $eq: ['$latestEvaluationPeriod', currentPeriod] }, 1, 0] } },
          needsSupport: { $sum: { $cond: [{ $eq: ['$latestSupportFlag', 'needs_support'] }, 1, 0] } },
          showingImprovement: { $sum: { $cond: [{ $eq: ['$latestSupportFlag', 'showing_improvement'] }, 1, 0] } },
          strongAssessments: { $sum: { $cond: [{ $gte: ['$avgAssessmentPercentage', 75] }, 1, 0] } },
          withProjects: { $sum: { $cond: [{ $gt: ['$projectCount', 0] }, 1, 0] } },
          avgCompletion: { $avg: '$completionPercentage' },
          avgAssessment: { $avg: '$avgAssessmentPercentage' },
          avgAttendance: { $avg: '$attendancePercentage' },
        },
      },
    ]),
    Student360Snapshot.aggregate([
      { $match: scope },
      { $group: { _id: '$university', count: { $sum: 1 }, avgCompletion: { $avg: '$completionPercentage' }, avgAssessment: { $avg: '$avgAssessmentPercentage' } } },
      { $lookup: { from: 'universities', localField: '_id', foreignField: '_id', as: 'uni' } },
      { $unwind: { path: '$uni', preserveNullAndEmptyArrays: true } },
      { $project: { name: '$uni.name', code: '$uni.code', count: 1, avgCompletion: { $round: ['$avgCompletion', 1] }, avgAssessment: { $round: ['$avgAssessment', 1] } } },
      { $sort: { count: -1 } },
    ]),
    Student360Snapshot.aggregate([
      { $match: scope },
      { $group: { _id: '$readinessTier', count: { $sum: 1 } } },
    ]),
    StudentSkill.aggregate([
      { $match: { isLatest: true, ...(scope.university ? { university: scope.university } : {}), ...(scope.section ? { section: scope.section } : {}) } },
      { $group: { _id: '$category', count: { $sum: 1 }, avgProficiency: { $avg: '$proficiency' } } },
      { $project: { category: '$_id', count: 1, avgProficiency: { $round: ['$avgProficiency', 2] } } },
      { $sort: { count: -1 } },
    ]),
    Student360Snapshot.aggregate([
      { $match: scope },
      { $group: { _id: '$section', count: { $sum: 1 }, avgCompletion: { $avg: '$completionPercentage' } } },
      { $lookup: { from: 'sections', localField: '_id', foreignField: '_id', as: 'sec' } },
      { $unwind: { path: '$sec', preserveNullAndEmptyArrays: true } },
      { $project: { name: '$sec.name', code: '$sec.code', count: 1, avgCompletion: { $round: ['$avgCompletion', 1] } } },
      { $sort: { avgCompletion: -1 } },
      { $limit: 12 },
    ]),
    Shortlist.distinct('entries.student', { status: { $ne: 'archived' }, ...(scope.university ? { university: scope.university } : {}) }),
  ]);

  const k = kpis[0] || {};
  res.status(200).json({
    success: true,
    data: {
      period: currentPeriod,
      totals: {
        totalStudents: totalActiveStudents,
        trackedSnapshots: k.totalSnapshots || 0,
        completedProfiles: k.completedProfiles || 0,
        incompleteProfiles: k.incompleteProfiles || Math.max(0, totalActiveStudents - (k.completedProfiles || 0)),
        evaluatedThisMonth: k.evaluatedThisPeriod || 0,
        needsSupport: k.needsSupport || 0,
        showingImprovement: k.showingImprovement || 0,
        strongAssessments: k.strongAssessments || 0,
        withProjects: k.withProjects || 0,
        shortlisted: shortlistedStudentIds.length,
        avgCompletion: Math.round((k.avgCompletion || 0) * 10) / 10,
        avgAssessment: k.avgAssessment !== null && k.avgAssessment !== undefined ? Math.round(k.avgAssessment * 10) / 10 : null,
        avgAttendance: k.avgAttendance !== null && k.avgAttendance !== undefined ? Math.round(k.avgAttendance * 10) / 10 : null,
      },
      charts: {
        universityDistribution: uniDist,
        readinessDistribution: readinessDist.map((r) => ({ tier: r._id || 'not_assessed', count: r.count })),
        skillDistribution: skillDist,
        sectionCompletion,
      },
    },
  });
});

const getStudent360Trends = asyncHandler(async (req, res) => {
  const match = {};
  if (!isSuperAdmin(req.user)) {
    match.university = { $in: req.user.assignedUniversities || [] };
    if (req.user.role !== 'manager' || (req.user.assignedSections || []).length > 0) {
      match.section = { $in: req.user.assignedSections || [] };
    }
  }
  if (req.query.university && isValidObjectId(req.query.university)) {
    assertUniversityAccess(req.user, req.query.university, res);
    match.university = new mongoose.Types.ObjectId(req.query.university);
  }

  const [evalTrends, assessmentTrends] = await Promise.all([
    MentorEvaluation.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$periodLabel',
          evaluations: { $sum: 1 },
          avgOverall: { $avg: '$overallScore' },
          avgTechnical: { $avg: '$technicalImprovement' },
          avgCommunication: { $avg: '$communication' },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 12 },
    ]),
    AssessmentResult.aggregate([
      { $match: match },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$evaluationDate' } },
          count: { $sum: 1 },
          avgPercentage: { $avg: '$percentage' },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 12 },
    ]),
  ]);

  res.status(200).json({
    success: true,
    data: {
      evaluationTrends: evalTrends.map((t) => ({
        period: t._id,
        evaluations: t.evaluations,
        avgOverall: Math.round((t.avgOverall || 0) * 100) / 100,
        avgTechnical: Math.round((t.avgTechnical || 0) * 100) / 100,
        avgCommunication: Math.round((t.avgCommunication || 0) * 100) / 100,
      })),
      assessmentTrends: assessmentTrends.map((t) => ({
        period: t._id,
        count: t.count,
        avgPercentage: Math.round((t.avgPercentage || 0) * 100) / 100,
      })),
    },
  });
});

// ============================================================================
// 10. CEO MEETING SHORTLISTING
// ============================================================================

const getShortlists = asyncHandler(async (req, res) => {
  const query = {};
  if (!isSuperAdmin(req.user)) {
    query.university = { $in: req.user.assignedUniversities || [] };
  }
  if (req.query.status) query.status = req.query.status;
  if (req.query.university) {
    assertUniversityAccess(req.user, req.query.university, res);
    query.university = req.query.university;
  }

  const shortlists = await Shortlist.find(query)
    .populate('university', 'name code')
    .populate('targetSection', 'name code')
    .populate('createdBy', 'name')
    .sort({ updatedAt: -1 });

  res.status(200).json({ success: true, count: shortlists.length, data: shortlists });
});

const createShortlist = asyncHandler(async (req, res) => {
  const { name, meetingPurpose, meetingDate, university, targetYear, targetSection, criteria, selectionNotes } = req.body;
  if (!name) {
    res.status(400);
    throw new Error('Shortlist name is required');
  }
  if (university) {
    assertUniversityAccess(req.user, university, res);
  } else if (!isSuperAdmin(req.user)) {
    res.status(403);
    throw new Error('Coaches must specify an assigned university for a shortlist');
  }
  if (targetSection && university) {
    await validateSectionBelongsToUniversity(targetSection, university, res);
    assertSectionAccess(req.user, targetSection, res, university);
  }

  const shortlist = await Shortlist.create({
    name: name.trim(),
    meetingPurpose: meetingPurpose || 'CEO Review Meeting',
    meetingDate: meetingDate ? new Date(meetingDate) : null,
    university: university || null,
    targetYear: targetYear ? Number(targetYear) : null,
    targetSection: targetSection || null,
    criteria: criteria || {},
    selectionNotes: selectionNotes || '',
    history: [
      {
        action: 'created',
        note: `Shortlist "${name.trim()}" created`,
        performedBy: req.user._id,
      },
    ],
    createdBy: req.user._id,
    updatedBy: req.user._id,
  });

  await logStudent360Audit({
    actor: req.user._id,
    university: shortlist.university,
    section: shortlist.targetSection,
    entityType: 'shortlist',
    entityId: shortlist._id,
    action: 'create',
    newValue: { name: shortlist.name, criteria: shortlist.criteria },
    req,
  });

  res.status(201).json({ success: true, data: shortlist });
});

const getShortlistById = asyncHandler(async (req, res) => {
  const shortlist = await Shortlist.findById(req.params.id)
    .populate('university', 'name code')
    .populate('targetSection', 'name code')
    .populate('createdBy', 'name')
    .populate('entries.student', 'name rollNumber niatId university section')
    .populate('entries.addedBy', 'name')
    .populate('history.performedBy', 'name');
  if (!shortlist) {
    res.status(404);
    throw new Error('Shortlist not found');
  }
  if (shortlist.university) {
    assertUniversityAccess(req.user, shortlist.university._id || shortlist.university, res);
  } else if (!isSuperAdmin(req.user)) {
    res.status(403);
    throw new Error('Only Super Admin can access cross-university shortlists');
  }

  // Enrich entries with live snapshots + transparent match explanations
  const entryStudentIds = shortlist.entries.map((e) => e.student?._id || e.student);
  const snapshots = await Student360Snapshot.find({ student: { $in: entryStudentIds } })
    .populate('university', 'name code')
    .populate('section', 'name code')
    .lean();
  const snapMap = new Map(snapshots.map((s) => [s.student.toString(), s]));

  const enrichedEntries = shortlist.entries.map((entry) => {
    const sId = (entry.student?._id || entry.student).toString();
    const snap = snapMap.get(sId) || null;
    const match = snap ? evaluateCriteriaMatch(snap, shortlist.criteria) : null;
    return {
      ...entry.toObject(),
      snapshot: snap,
      match,
    };
  });

  res.status(200).json({
    success: true,
    data: { ...shortlist.toObject(), entries: enrichedEntries },
  });
});

const updateShortlist = asyncHandler(async (req, res) => {
  const shortlist = await Shortlist.findById(req.params.id);
  if (!shortlist) {
    res.status(404);
    throw new Error('Shortlist not found');
  }
  if (shortlist.university) {
    assertUniversityAccess(req.user, shortlist.university, res);
  } else if (!isSuperAdmin(req.user)) {
    res.status(403);
    throw new Error('Only Super Admin can modify cross-university shortlists');
  }

  ['name', 'meetingPurpose', 'meetingDate', 'criteria', 'selectionNotes', 'status'].forEach((k) => {
    if (req.body[k] !== undefined) shortlist[k] = req.body[k];
  });
  shortlist.updatedBy = req.user._id;
  shortlist.history.push({
    action: 'updated',
    note: req.body.historyNote || 'Shortlist details updated',
    performedBy: req.user._id,
  });
  await shortlist.save();

  res.status(200).json({ success: true, data: shortlist });
});

const addStudentToShortlist = asyncHandler(async (req, res) => {
  const shortlist = await Shortlist.findById(req.params.id);
  if (!shortlist) {
    res.status(404);
    throw new Error('Shortlist not found');
  }
  const { studentId, priority, selectionReason, notes } = req.body;
  if (!studentId || !isValidObjectId(studentId)) {
    res.status(400);
    throw new Error('Valid studentId is required');
  }

  const student = await Student.findById(studentId).select('university section name rollNumber');
  if (!student) {
    res.status(404);
    throw new Error('Student not found');
  }
  assertStudentAccess(req.user, student, res);

  if (shortlist.entries.some((e) => e.student.toString() === student._id.toString())) {
    res.status(400);
    throw new Error('Student is already in this shortlist');
  }

  const snap = await ensureSnapshot(student._id);
  const match = evaluateCriteriaMatch(snap, shortlist.criteria);

  shortlist.entries.push({
    student: student._id,
    addedBy: req.user._id,
    priority: priority || 'medium',
    decisionStatus: 'shortlisted',
    selectionReason: selectionReason || match.matchReasons.join('; '),
    matchSummary: match.matchReasons,
    notes: notes || '',
  });
  shortlist.history.push({
    action: 'add_student',
    student: student._id,
    note: `Added ${student.name} (${student.rollNumber})`,
    performedBy: req.user._id,
  });
  shortlist.updatedBy = req.user._id;
  await shortlist.save();

  res.status(201).json({ success: true, data: shortlist });
});

const removeStudentFromShortlist = asyncHandler(async (req, res) => {
  const shortlist = await Shortlist.findById(req.params.id);
  if (!shortlist) {
    res.status(404);
    throw new Error('Shortlist not found');
  }
  if (shortlist.university) {
    assertUniversityAccess(req.user, shortlist.university, res);
  } else if (!isSuperAdmin(req.user)) {
    res.status(403);
    throw new Error('Access denied');
  }

  const targetId = req.params.studentId;
  shortlist.entries = shortlist.entries.filter((e) => e.student.toString() !== targetId);
  shortlist.history.push({
    action: 'remove_student',
    student: isValidObjectId(targetId) ? targetId : null,
    note: 'Removed student from shortlist',
    performedBy: req.user._id,
  });
  shortlist.updatedBy = req.user._id;
  await shortlist.save();

  res.status(200).json({ success: true, data: shortlist });
});

// ============================================================================
// 11. REPORTS & EXPORTS
// ============================================================================

const exportStudent360Report = asyncHandler(async (req, res) => {
  const student = req.targetStudent;
  const canViewConcerns = hasUserPermission(req.user, 'viewBehavioralConcerns');
  const includeContacts = isSuperAdmin(req.user) && req.query.includeContacts === 'true';

  await logStudent360Audit({
    actor: req.user._id,
    student: student._id,
    university: student.university._id || student.university,
    section: student.section._id || student.section,
    entityType: 'report_export',
    entityId: student._id,
    action: 'export',
    newValue: { format: 'xlsx', includeContacts, canViewConcerns },
    req,
  });

  await generateStudentDossierExcel({
    student,
    canViewConcerns,
    includeContacts,
    res,
  });
});

const exportStudent360Cohort = asyncHandler(async (req, res) => {
  const filter = await buildDirectoryQuery(req.user, req.query, res);
  const snapshots = await Student360Snapshot.find(filter)
    .populate('student', 'name rollNumber')
    .populate('university', 'name')
    .populate('section', 'name')
    .sort({ avgAssessmentPercentage: -1, completionPercentage: -1 })
    .limit(5000)
    .lean();

  const rows = snapshots.map((s) => ({
    rollNumber: s.student?.rollNumber,
    name: s.student?.name,
    universityName: s.university?.name,
    sectionName: s.section?.name,
    branch: s.branch,
    yearOfStudy: s.yearOfStudy,
    attendancePercentage: s.attendancePercentage,
    currentCgpa: s.currentCgpa,
    avgAssessmentPercentage: s.avgAssessmentPercentage,
    avgSkillProficiency: s.avgSkillProficiency,
    topSkills: s.topSkills,
    projectCount: s.projectCount,
    readinessTier: s.readinessTier,
    completionPercentage: s.completionPercentage,
    reason: s.latestSupportFlag !== 'none' ? s.latestSupportFlag : '',
  }));

  await logStudent360Audit({
    actor: req.user._id,
    entityType: 'report_export',
    action: 'export',
    newValue: { type: 'cohort', rowCount: rows.length },
    req,
  });

  await generateCohortOrShortlistExcel({
    title: 'Student 360° Cohort Summary Export',
    rows,
    fileName: `Student360_Cohort_${new Date().toISOString().split('T')[0]}`,
    res,
  });
});

const exportShortlistExcel = asyncHandler(async (req, res) => {
  const shortlist = await Shortlist.findById(req.params.id);
  if (!shortlist) {
    res.status(404);
    throw new Error('Shortlist not found');
  }
  if (shortlist.university) {
    assertUniversityAccess(req.user, shortlist.university, res);
  } else if (!isSuperAdmin(req.user)) {
    res.status(403);
    throw new Error('Access denied');
  }

  const studentIds = shortlist.entries.map((e) => e.student);
  const snapshots = await Student360Snapshot.find({ student: { $in: studentIds } })
    .populate('student', 'name rollNumber')
    .populate('university', 'name')
    .populate('section', 'name')
    .lean();
  const snapMap = new Map(snapshots.map((s) => [s.student._id.toString(), s]));

  const rows = shortlist.entries.map((entry) => {
    const s = snapMap.get(entry.student.toString()) || {};
    return {
      rollNumber: s.student?.rollNumber,
      name: s.student?.name,
      universityName: s.university?.name,
      sectionName: s.section?.name,
      branch: s.branch,
      yearOfStudy: s.yearOfStudy,
      attendancePercentage: s.attendancePercentage,
      currentCgpa: s.currentCgpa,
      avgAssessmentPercentage: s.avgAssessmentPercentage,
      avgSkillProficiency: s.avgSkillProficiency,
      topSkills: s.topSkills,
      projectCount: s.projectCount,
      readinessTier: s.readinessTier,
      completionPercentage: s.completionPercentage,
      reason: entry.selectionReason || entry.decisionStatus,
    };
  });

  await logStudent360Audit({
    actor: req.user._id,
    university: shortlist.university,
    entityType: 'report_export',
    entityId: shortlist._id,
    action: 'export',
    newValue: { type: 'shortlist', rowCount: rows.length },
    req,
  });

  await generateCohortOrShortlistExcel({
    title: `CEO Shortlist: ${shortlist.name} (${shortlist.meetingPurpose})`,
    rows,
    fileName: `Shortlist_${shortlist.name}`,
    res,
  });
});

const getStudent360AuditLogs = asyncHandler(async (req, res) => {
  const filter = {};
  if (!isSuperAdmin(req.user)) {
    filter.university = { $in: req.user.assignedUniversities || [] };
    if (req.user.role !== 'manager' || (req.user.assignedSections || []).length > 0) {
      filter.section = { $in: req.user.assignedSections || [] };
    }
  }
  if (req.query.studentId && isValidObjectId(req.query.studentId)) {
    filter.student = req.query.studentId;
  }
  const logs = await Student360AuditLog.find(filter)
    .populate('actor', 'name email role')
    .populate('student', 'name rollNumber')
    .sort({ createdAt: -1 })
    .limit(100);
  res.status(200).json({ success: true, count: logs.length, data: logs });
});

module.exports = {
  getStudent360Profile,
  getStudent360Overview,
  upsertStudent360Profile,
  getStudentAcademics,
  addSemesterAcademicRecord,
  updateSemesterAcademicRecord,
  getStudentSkills,
  addStudentSkill,
  updateStudentSkill,
  deleteStudentSkill,
  getStudentParticipation,
  addStudentParticipation,
  getStudentObservations,
  getObservationById,
  addStudentObservation,
  getAssessments,
  createAssessment,
  getAssessmentById,
  updateAssessment,
  saveAssessmentResults,
  getStudentAssessmentResults,
  getStudentCareerReadiness,
  upsertStudentCareerReadiness,
  getStudentEvaluations,
  addStudentEvaluation,
  getStudent360Directory,
  getStudent360Dashboard,
  getStudent360Trends,
  getShortlists,
  createShortlist,
  getShortlistById,
  updateShortlist,
  addStudentToShortlist,
  removeStudentFromShortlist,
  exportStudent360Report,
  exportStudent360Cohort,
  exportShortlistExcel,
  getStudent360AuditLogs,
  // exported for unit testing
  evaluateCriteriaMatch,
};
