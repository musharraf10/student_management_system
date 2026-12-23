const Student = require('../../models/Student');
const Section = require('../../models/Section');
const StudentProfile = require('../../models/student360/StudentProfile');
const StudentSkill = require('../../models/student360/StudentSkill');
const AssessmentResult = require('../../models/student360/AssessmentResult');
const CareerReadiness = require('../../models/student360/CareerReadiness');
const MentorEvaluation = require('../../models/student360/MentorEvaluation');
const Student360Snapshot = require('../../models/student360/Student360Snapshot');
const RankingConfig = require('../../models/student360/RankingConfig');
const RankingSnapshot = require('../../models/student360/RankingSnapshot');
const asyncHandler = require('../../utils/asyncHandler');
const { isValidObjectId, getPagination } = require('../../utils/security');
const {
  idStr,
  isSuperAdmin,
  applyCoachScope,
  assertStudentAccess,
} = require('../../middleware/tenantMiddleware');
const {
  getActiveRankingConfig,
  calculateStudentRankingScore,
  computeRankingsForScope,
  captureRankingSnapshot,
} = require('../../services/student360/rankingService');
const { logManagementAudit } = require('../../services/managementAuditService');

/**
 * @desc    Get active ranking configuration (weights, coverage threshold, etc.)
 * @route   GET /api/student360/rankings/config
 * @access  Private (Super Admin, Manager, or permitted Coach)
 */
const getRankingConfig = asyncHandler(async (req, res) => {
  const config = await getActiveRankingConfig();
  res.status(200).json({
    success: true,
    data: config,
  });
});

/**
 * @desc    Update global ranking configuration (Super Admin only; weights must total 100%)
 * @route   PUT /api/student360/rankings/config
 * @access  Private (Super Admin only)
 */
const updateRankingConfig = asyncHandler(async (req, res) => {
  const {
    weights,
    minCoveragePercentage,
    minAssessedCategories,
    recencyWindowDays,
    reason = '',
  } = req.body;

  if (!weights || typeof weights !== 'object') {
    res.status(400);
    throw new Error('Weights object is required');
  }

  const check = RankingConfig.validateWeightsTotal(weights);
  if (!check.valid) {
    res.status(400);
    throw new Error(check.error);
  }

  const previous = await RankingConfig.findOne({ key: 'default' }).lean();

  const normalizedWeights = {};
  for (const k of RankingConfig.WEIGHT_KEYS) {
    normalizedWeights[k] = Number(weights[k]);
  }

  const nextMinCoverage =
    minCoveragePercentage !== undefined
      ? Math.min(100, Math.max(0, Number(minCoveragePercentage)))
      : previous?.minCoveragePercentage ?? 50;

  const nextMinCategories =
    minAssessedCategories !== undefined
      ? Math.min(6, Math.max(1, Math.round(Number(minAssessedCategories))))
      : previous?.minAssessedCategories ?? 3;

  const nextRecency =
    recencyWindowDays !== undefined
      ? Math.min(730, Math.max(30, Math.round(Number(recencyWindowDays))))
      : previous?.recencyWindowDays ?? 180;

  const updated = await RankingConfig.findOneAndUpdate(
    { key: 'default' },
    {
      $set: {
        weights: normalizedWeights,
        minCoveragePercentage: nextMinCoverage,
        minAssessedCategories: nextMinCategories,
        recencyWindowDays: nextRecency,
        excludeBehavioralConcerns: true, // Always excluded from default score
        updatedBy: req.user._id,
        version: (previous?.version || 0) + 1,
      },
    },
    { upsert: true, new: true, runValidators: true }
  );

  await logManagementAudit({
    actor: req.user._id,
    actorRole: req.user.role,
    targetEntity: 'ranking_config',
    targetId: updated._id,
    action: 'ranking_config_update',
    previousValue: previous
      ? {
          weights: previous.weights,
          minCoveragePercentage: previous.minCoveragePercentage,
          minAssessedCategories: previous.minAssessedCategories,
          recencyWindowDays: previous.recencyWindowDays,
          version: previous.version,
        }
      : null,
    newValue: {
      weights: updated.weights,
      minCoveragePercentage: updated.minCoveragePercentage,
      minAssessedCategories: updated.minAssessedCategories,
      recencyWindowDays: updated.recencyWindowDays,
      version: updated.version,
    },
    reason,
    req,
  });

  res.status(200).json({
    success: true,
    message: 'Ranking configuration updated successfully',
    data: updated,
  });
});

/**
 * @desc    Get live student rankings (role-scoped, filtered, sortable, paginated)
 * @route   GET /api/student360/rankings
 * @access  Private (Super Admin, Manager with viewRankings, or permitted Coach)
 */
const getStudentRankings = asyncHandler(async (req, res) => {
  const {
    view = 'global',
    university,
    section,
    branch,
    academicYear,
    yearOfStudy,
    coachId,
    skillCategory,
    minScore,
    period,
    search,
    rankStatus = 'all',
    sortBy = '',
    sortOrder = 'desc',
  } = req.query;

  const studentFilter = { status: 'active' };
  applyCoachScope(req.user, studentFilter, {
    universityParam: university && isValidObjectId(university) ? university : undefined,
    sectionParam: section && isValidObjectId(section) ? section : undefined,
    res,
  });

  if (academicYear) {
    studentFilter.academicYear = String(academicYear).trim();
  }

  // If filtering by Success Coach, restrict to sections assigned to that coach
  if (coachId && isValidObjectId(coachId)) {
    const coachSections = await Section.find({ assignedCoaches: coachId }).select('_id').lean();
    const coachSecIds = coachSections.map((s) => s._id.toString());
    if (studentFilter.section && typeof studentFilter.section === 'string') {
      if (!coachSecIds.includes(studentFilter.section)) {
        return res.status(200).json({
          success: true,
          data: {
            view,
            ranked: [],
            unranked: [],
            items: [],
            summary: { total: 0, rankedCount: 0, unrankedCount: 0, avgScore: null, avgCoverage: 0 },
            pagination: { page: 1, limit: 25, total: 0, totalPages: 1 },
          },
        });
      }
    } else if (studentFilter.section?.$in) {
      const allowedSet = new Set(studentFilter.section.$in.map(idStr));
      studentFilter.section = { $in: coachSecIds.filter((id) => allowedSet.has(id)) };
    } else {
      studentFilter.section = { $in: coachSecIds };
    }
  }

  const { config, ranked, unranked } = await computeRankingsForScope({
    studentFilter,
    skillCategory: skillCategory || null,
    periodLabel: period || null,
    view,
  });

  // Post-filters (branch, yearOfStudy, minScore, search)
  const searchLower = search ? String(search).toLowerCase().trim() : '';
  const minScoreNum = minScore !== undefined && minScore !== '' ? Number(minScore) : null;

  const applyPostFilters = (list) =>
    list.filter((row) => {
      if (branch && String(row.branch || '').toUpperCase() !== String(branch).toUpperCase().trim()) {
        return false;
      }
      if (yearOfStudy && Number(row.yearOfStudy) !== Number(yearOfStudy)) {
        return false;
      }
      if (minScoreNum !== null && !Number.isNaN(minScoreNum)) {
        if (row.overallScore === null || row.overallScore < minScoreNum) return false;
      }
      if (searchLower) {
        const hay = `${row.student.name} ${row.student.rollNumber} ${row.student.niatId} ${row.university?.name || ''} ${row.section?.name || ''}`.toLowerCase();
        if (!hay.includes(searchLower)) return false;
      }
      return true;
    });

  let filteredRanked = applyPostFilters(ranked);
  let filteredUnranked = applyPostFilters(unranked);

  // Optional custom sort order inside ranked list
  if (sortBy) {
    const dir = sortOrder === 'asc' ? 1 : -1;
    const valOf = (r) => {
      switch (sortBy) {
        case 'technical': return r.categoryScores.technicalSkills ?? -1;
        case 'academic': return r.categoryScores.academicPerformance ?? -1;
        case 'assessments': return r.categoryScores.assessments ?? -1;
        case 'career': return r.categoryScores.careerReadiness ?? -1;
        case 'communication': return r.categoryScores.communicationScore ?? -1;
        case 'coverage': return r.evidenceCoveragePercentage ?? 0;
        case 'completion': return r.profileCompletionPercentage ?? 0;
        case 'name': return r.student.name || '';
        case 'overall':
        default: return r.overallScore ?? -1;
      }
    };
    filteredRanked.sort((a, b) => {
      const va = valOf(a);
      const vb = valOf(b);
      if (typeof va === 'string') return va.localeCompare(vb) * dir;
      return (va - vb) * dir;
    });
  }

  let combined;
  if (rankStatus === 'ranked') combined = filteredRanked;
  else if (rankStatus === 'unranked') combined = filteredUnranked;
  else combined = [...filteredRanked, ...filteredUnranked];

  const { page, limit, skip } = getPagination(req.query, 25, 100);
  const pagedItems = combined.slice(skip, skip + limit);

  const rankedScores = filteredRanked
    .map((r) => r.overallScore)
    .filter((v) => typeof v === 'number');
  const avgScore =
    rankedScores.length > 0
      ? Math.round((rankedScores.reduce((a, b) => a + b, 0) / rankedScores.length) * 100) / 100
      : null;

  const allCov = [...filteredRanked, ...filteredUnranked].map((r) => r.evidenceCoveragePercentage || 0);
  const avgCoverage =
    allCov.length > 0 ? Math.round((allCov.reduce((a, b) => a + b, 0) / allCov.length) * 10) / 10 : 0;

  // Group summaries for university-wise / branch-wise / section-wise views
  const groupSummary = (rows, keyFn, labelFn) => {
    const map = new Map();
    for (const r of rows) {
      const key = keyFn(r) || 'unassigned';
      if (!map.has(key)) {
        map.set(key, { key, label: labelFn(r), total: 0, rankedCount: 0, scores: [] });
      }
      const bucket = map.get(key);
      bucket.total++;
      if (r.isRanked && r.overallScore !== null) {
        bucket.rankedCount++;
        bucket.scores.push(r.overallScore);
      }
    }
    return [...map.values()]
      .map((b) => ({
        key: b.key,
        label: b.label,
        total: b.total,
        rankedCount: b.rankedCount,
        avgScore:
          b.scores.length > 0
            ? Math.round((b.scores.reduce((x, y) => x + y, 0) / b.scores.length) * 100) / 100
            : null,
      }))
      .sort((a, b) => (b.avgScore ?? -1) - (a.avgScore ?? -1));
  };

  const allFiltered = [...filteredRanked, ...filteredUnranked];

  res.status(200).json({
    success: true,
    data: {
      view,
      config,
      summary: {
        total: allFiltered.length,
        rankedCount: filteredRanked.length,
        unrankedCount: filteredUnranked.length,
        avgScore,
        avgCoverage,
      },
      breakdowns: {
        byUniversity: groupSummary(allFiltered, (r) => r.university?._id?.toString(), (r) => r.university?.name || 'Unknown'),
        bySection: groupSummary(allFiltered, (r) => r.section?._id?.toString(), (r) => `${r.section?.name || 'Unknown'} (${r.university?.code || ''})`),
        byBranch: groupSummary(allFiltered, (r) => r.branch, (r) => r.branch || 'Unspecified'),
      },
      items: pagedItems,
      rankedCount: filteredRanked.length,
      unrankedCount: filteredUnranked.length,
      pagination: {
        page,
        limit,
        total: combined.length,
        totalPages: Math.max(1, Math.ceil(combined.length / limit)),
      },
      notice:
        'Performance scores use verified academic, skill, assessment, career, and project records. Subjective behavioural concerns and sensitive personal details are excluded.',
    },
  });
});

/**
 * @desc    Get historical ranking snapshots & comparison between periods
 * @route   GET /api/student360/rankings/history
 * @access  Private (Super Admin, Manager with viewRankings, or permitted Coach)
 */
const getRankingHistory = asyncHandler(async (req, res) => {
  const { period, comparePeriod, university, section, studentId } = req.query;

  const baseFilter = {};
  applyCoachScope(req.user, baseFilter, {
    universityParam: university && isValidObjectId(university) ? university : undefined,
    sectionParam: section && isValidObjectId(section) ? section : undefined,
    res,
  });

  if (studentId && isValidObjectId(studentId)) {
    const stu = await Student.findById(studentId).select('university section');
    if (!stu) {
      res.status(404);
      throw new Error('Student not found');
    }
    assertStudentAccess(req.user, stu, res);
    baseFilter.student = studentId;
  }

  const availablePeriods = await RankingSnapshot.distinct('periodLabel', baseFilter);
  availablePeriods.sort().reverse();

  if (availablePeriods.length === 0) {
    return res.status(200).json({
      success: true,
      data: {
        availablePeriods: [],
        currentPeriod: null,
        previousPeriod: null,
        comparisons: [],
        message: 'No historical ranking snapshots recorded yet. Super Admin can capture a snapshot for the current evaluation period.',
      },
    });
  }

  const currentPeriod = period && availablePeriods.includes(period) ? period : availablePeriods[0];
  const currentIdx = availablePeriods.indexOf(currentPeriod);
  const previousPeriod =
    comparePeriod && availablePeriods.includes(comparePeriod)
      ? comparePeriod
      : availablePeriods[currentIdx + 1] || null;

  const [currentDocs, previousDocs] = await Promise.all([
    RankingSnapshot.find({ ...baseFilter, periodLabel: currentPeriod })
      .populate('student', 'name rollNumber niatId academicYear')
      .populate('university', 'name code')
      .populate('section', 'name code')
      .sort({ isRanked: -1, globalRank: 1 })
      .limit(200)
      .lean(),
    previousPeriod
      ? RankingSnapshot.find({ ...baseFilter, periodLabel: previousPeriod }).lean()
      : Promise.resolve([]),
  ]);

  const prevMap = new Map(previousDocs.map((d) => [idStr(d.student), d]));

  const comparisons = currentDocs.map((curr) => {
    const prev = prevMap.get(idStr(curr.student?._id || curr.student));
    const rankMovement =
      curr.globalRank !== null && prev?.globalRank !== null && prev?.globalRank !== undefined
        ? prev.globalRank - curr.globalRank // Positive = moved up
        : null;
    const scoreDelta =
      curr.overallScore !== null && prev?.overallScore !== null && prev?.overallScore !== undefined
        ? Math.round((curr.overallScore - prev.overallScore) * 100) / 100
        : null;
    const newAchievements = Math.max(0, (curr.achievementCount || 0) - (prev?.achievementCount || 0));
    const assessmentDelta =
      curr.categoryScores?.assessments !== null &&
      prev?.categoryScores?.assessments !== null &&
      prev?.categoryScores?.assessments !== undefined
        ? Math.round((curr.categoryScores.assessments - prev.categoryScores.assessments) * 100) / 100
        : null;

    return {
      student: curr.student,
      university: curr.university,
      section: curr.section,
      branch: curr.branch,
      isRanked: curr.isRanked,
      currentRank: curr.globalRank,
      previousRank: prev?.globalRank ?? null,
      rankMovement,
      currentScore: curr.overallScore,
      previousScore: prev?.overallScore ?? null,
      scoreDelta,
      assessmentDelta,
      newAchievements,
      skillsImproved: curr.skillsImproved || [],
      evidenceCoveragePercentage: curr.evidenceCoveragePercentage,
      snapshotDate: curr.snapshotDate,
    };
  });

  res.status(200).json({
    success: true,
    data: {
      availablePeriods,
      currentPeriod,
      previousPeriod,
      comparisons,
    },
  });
});

/**
 * @desc    Capture a real immutable ranking snapshot for an evaluation period
 * @route   POST /api/student360/rankings/snapshots
 * @access  Private (Super Admin only)
 */
const createRankingSnapshot = asyncHandler(async (req, res) => {
  const defaultPeriod = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
  const periodLabel = String(req.body.periodLabel || defaultPeriod).trim();

  if (!/^[a-zA-Z0-9_-]{3,32}$/.test(periodLabel)) {
    res.status(400);
    throw new Error('periodLabel must be 3-32 alphanumeric characters (e.g. 2026-12 or 2026-Q4)');
  }

  const summary = await captureRankingSnapshot({
    periodLabel,
    actorId: req.user._id,
  });

  await logManagementAudit({
    actor: req.user._id,
    actorRole: req.user.role,
    targetEntity: 'ranking_snapshot',
    action: 'ranking_snapshot_create',
    newValue: summary,
    req,
  });

  res.status(201).json({
    success: true,
    message: `Ranking snapshot '${periodLabel}' captured successfully`,
    data: summary,
  });
});

/**
 * @desc    Get detailed ranking explanation for a single student
 * @route   GET /api/student360/rankings/:studentId
 * @access  Private (Super Admin, scoped Manager, or permitted Coach)
 */
const getStudentRankingDetail = asyncHandler(async (req, res) => {
  const { studentId } = req.params;
  if (!isValidObjectId(studentId)) {
    res.status(400);
    throw new Error('Invalid student ID');
  }

  const student = await Student.findById(studentId)
    .select('name rollNumber niatId academicYear university section status')
    .populate('university', 'name code location')
    .populate({
      path: 'section',
      select: 'name code academicYear semester assignedCoaches',
      populate: { path: 'assignedCoaches', select: 'name email' },
    })
    .lean();

  if (!student) {
    res.status(404);
    throw new Error('Student not found');
  }

  assertStudentAccess(req.user, student, res);

  const [config, profile, skills, assessmentResults, career, evaluations, snapshot, history] =
    await Promise.all([
      getActiveRankingConfig(),
      StudentProfile.findOne({ student: student._id })
        .select('branch yearOfStudy academics projects achievements completionPercentage')
        .lean(),
      StudentSkill.find({ student: student._id, isLatest: true })
        .select('skillName category proficiency evidence assessmentDate updatedAt isLatest')
        .lean(),
      AssessmentResult.find({ student: student._id })
        .populate('assessment', 'title type subject maxScore conductedDate')
        .select('assessment score maxScore percentage grade evaluationDate updatedAt')
        .sort({ evaluationDate: -1 })
        .lean(),
      CareerReadiness.findOne({ student: student._id })
        .select(
          'englishCommunication selfIntroduction presentationSkills resumeReadiness technicalInterviewReadiness hrInterviewReadiness groupDiscussion overallReadinessScore readinessTier placementStatus internshipStatus updatedAt'
        )
        .lean(),
      MentorEvaluation.find({ student: student._id })
        .select(
          'periodLabel evaluationDate academicProgress technicalImprovement problemSolving learningConsistency communication overallScore strengths improvementAreas achievements supportFlag'
        )
        .sort({ evaluationDate: -1 })
        .limit(6)
        .lean(),
      Student360Snapshot.findOne({ student: student._id }).lean(),
      RankingSnapshot.find({ student: student._id })
        .select('periodLabel snapshotDate isRanked globalRank universityRank sectionRank overallScore evidenceCoveragePercentage categoryScores')
        .sort({ periodLabel: -1 })
        .limit(12)
        .lean(),
    ]);

  const breakdown = calculateStudentRankingScore({
    student,
    profile,
    skills,
    assessmentResults,
    career,
    evaluations,
    snapshot,
    config,
  });

  // Deduplicate assessment evidence for clear presentation
  const seenAssessments = new Set();
  const assessmentEvidence = assessmentResults
    .filter((r) => {
      const aid = idStr(r.assessment?._id || r.assessment);
      if (seenAssessments.has(aid)) return false;
      seenAssessments.add(aid);
      return true;
    })
    .slice(0, 10)
    .map((r) => ({
      title: r.assessment?.title || 'Assessment',
      type: r.assessment?.type || '',
      score: r.score,
      maxScore: r.maxScore,
      percentage: r.percentage,
      grade: r.grade,
      evaluationDate: r.evaluationDate,
    }));

  res.status(200).json({
    success: true,
    data: {
      student: {
        _id: student._id,
        name: student.name,
        rollNumber: student.rollNumber,
        niatId: student.niatId,
        academicYear: student.academicYear,
      },
      university: student.university,
      section: student.section
        ? {
            _id: student.section._id,
            name: student.section.name,
            code: student.section.code,
            semester: student.section.semester,
          }
        : null,
      coaches: (student.section?.assignedCoaches || []).map((c) => ({ _id: c._id, name: c.name })),
      branch: profile?.branch || snapshot?.branch || '',
      yearOfStudy: profile?.yearOfStudy ?? snapshot?.yearOfStudy ?? null,
      config,
      ...breakdown,
      evidence: {
        skills: skills.map((s) => ({
          skillName: s.skillName,
          category: s.category,
          proficiency: s.proficiency,
          assessmentDate: s.assessmentDate,
        })),
        assessments: assessmentEvidence,
        projects: (profile?.projects || [])
          .filter((p) => p?.title)
          .map((p) => ({
            title: p.title,
            status: p.status,
            verified: Boolean(p.verified),
            techStack: p.techStack || [],
          })),
        achievements: (profile?.achievements || [])
          .filter((a) => a?.title)
          .map((a) => ({
            title: a.title,
            category: a.category,
            issuer: a.issuer,
            date: a.date,
          })),
      },
      history,
      notice:
        'This score summarizes verified academic, technical, assessment, and career-readiness evidence. It is not a judgment of personal worth. Subjective behavioural concerns are excluded.',
    },
  });
});

module.exports = {
  getRankingConfig,
  updateRankingConfig,
  getStudentRankings,
  getRankingHistory,
  createRankingSnapshot,
  getStudentRankingDetail,
};
