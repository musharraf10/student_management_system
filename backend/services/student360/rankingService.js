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
const { idStr } = require('../../middleware/tenantMiddleware');

const { DEFAULT_WEIGHTS, WEIGHT_KEYS } = RankingConfig;

const CATEGORY_LABELS = {
  technicalSkills: 'Technical Skills',
  academicPerformance: 'Academic Performance',
  assessments: 'Assessments & Test Scores',
  careerReadiness: 'Career Readiness',
  projectsAndAchievements: 'Projects & Achievements',
  learningProgress: 'Learning Progress & Improvement',
};

const round2 = (n) => Math.round(n * 100) / 100;
const clamp100 = (n) => Math.min(100, Math.max(0, round2(n)));

/**
 * Retrieve active ranking configuration (or safe defaults if not yet persisted)
 */
const getActiveRankingConfig = async () => {
  const existing = await RankingConfig.findOne({ key: 'default' }).lean();
  if (existing) {
    return {
      weights: { ...DEFAULT_WEIGHTS, ...(existing.weights || {}) },
      minCoveragePercentage: existing.minCoveragePercentage ?? 50,
      minAssessedCategories: existing.minAssessedCategories ?? 3,
      recencyWindowDays: existing.recencyWindowDays ?? 180,
      excludeBehavioralConcerns: true, // Always excluded from default score
      version: existing.version || 1,
      updatedAt: existing.updatedAt,
      updatedBy: existing.updatedBy || null,
    };
  }
  return {
    weights: { ...DEFAULT_WEIGHTS },
    minCoveragePercentage: 50,
    minAssessedCategories: 3,
    recencyWindowDays: 180,
    excludeBehavioralConcerns: true,
    version: 1,
    updatedAt: null,
    updatedBy: null,
  };
};

/**
 * PURE FUNCTION: compute a single student's transparent performance score (0-100),
 * category breakdowns, weighted contributions, evidence coverage, and explanation.
 *
 * - Missing categories are NEVER treated as zero performance.
 * - Duplicate assessments are ignored (latest entry per unique assessment ID).
 * - Subjective behavioural concerns are NEVER included in the score.
 * - Sensitive personal data is NEVER included in the returned object.
 */
const calculateStudentRankingScore = ({
  student,
  profile = null,
  skills = [],
  assessmentResults = [],
  career = null,
  evaluations = [],
  snapshot = null,
  config = null,
  skillCategoryFilter = null,
  now = new Date(),
}) => {
  const weights = { ...DEFAULT_WEIGHTS, ...(config?.weights || {}) };
  const minCoveragePercentage = config?.minCoveragePercentage ?? 50;
  const minAssessedCategories = config?.minAssessedCategories ?? 3;
  const recencyWindowDays = config?.recencyWindowDays ?? 180;
  const recencyCutoffMs = now.getTime() - recencyWindowDays * 24 * 60 * 60 * 1000;

  const latestDates = [];
  const registerDate = (d) => {
    if (!d) return;
    const ms = new Date(d).getTime();
    if (!Number.isNaN(ms)) latestDates.push(ms);
  };

  // --- 1. Technical Skills (0-100 from StudentSkill.isLatest proficiency 1-5) ---
  let relevantSkills = (skills || []).filter((sk) => sk && sk.isLatest !== false);
  if (skillCategoryFilter) {
    relevantSkills = relevantSkills.filter(
      (sk) => String(sk.category || '').toLowerCase() === String(skillCategoryFilter).toLowerCase()
    );
  }
  let technicalSkillsScore = null;
  if (relevantSkills.length > 0) {
    // Deduplicate by lowercase skillName taking latest date
    const skillByName = new Map();
    for (const sk of relevantSkills) {
      const key = String(sk.skillName || '').trim().toLowerCase();
      if (!key) continue;
      const existing = skillByName.get(key);
      const curDate = new Date(sk.assessmentDate || sk.updatedAt || 0).getTime();
      const prevDate = existing ? new Date(existing.assessmentDate || existing.updatedAt || 0).getTime() : -1;
      if (!existing || curDate >= prevDate) {
        skillByName.set(key, sk);
      }
    }
    const dedupedSkills = [...skillByName.values()];
    if (dedupedSkills.length > 0) {
      const avgProf =
        dedupedSkills.reduce((sum, sk) => sum + Number(sk.proficiency || 0), 0) / dedupedSkills.length;
      technicalSkillsScore = clamp100((avgProf / 5) * 100);
      dedupedSkills.forEach((sk) => registerDate(sk.assessmentDate || sk.updatedAt));
    }
  }

  // --- 2. Academic Performance (0-100 from currentCgpa / semesterRecords / 10th / Inter) ---
  let academicPerformanceScore = null;
  let academicSource = null;
  const acad = profile?.academics;
  if (acad) {
    if (typeof acad.currentCgpa === 'number' && acad.currentCgpa >= 0) {
      academicPerformanceScore = clamp100(acad.currentCgpa * 10);
      academicSource = `Current CGPA (${acad.currentCgpa}/10)`;
    } else if (Array.isArray(acad.semesterRecords) && acad.semesterRecords.length > 0) {
      const validSems = acad.semesterRecords.filter(
        (r) => typeof r.cgpa === 'number' || typeof r.sgpa === 'number'
      );
      if (validSems.length > 0) {
        const avg =
          validSems.reduce((s, r) => s + (typeof r.cgpa === 'number' ? r.cgpa : r.sgpa), 0) /
          validSems.length;
        academicPerformanceScore = clamp100(avg * 10);
        academicSource = `Average of ${validSems.length} semester record(s)`;
        validSems.forEach((r) => registerDate(r.recordedAt));
      }
    } else {
      const fallbackParts = [];
      if (typeof acad.interOrDiplomaPercentage === 'number') {
        fallbackParts.push(acad.interOrDiplomaPercentage);
      }
      if (typeof acad.tenthPercentage === 'number') {
        fallbackParts.push(acad.tenthPercentage);
      }
      if (fallbackParts.length > 0) {
        academicPerformanceScore = clamp100(
          fallbackParts.reduce((a, b) => a + b, 0) / fallbackParts.length
        );
        academicSource = 'Prior academic percentages (10th / Inter-Diploma)';
      }
    }
  } else if (snapshot && typeof snapshot.currentCgpa === 'number') {
    academicPerformanceScore = clamp100(snapshot.currentCgpa * 10);
    academicSource = `Current CGPA (${snapshot.currentCgpa}/10)`;
  }

  // --- 3. Assessments & Test Scores (deduplicated per assessment, gentle recency weighting) ---
  let assessmentsScore = null;
  let uniqueAssessmentsCount = 0;
  if (Array.isArray(assessmentResults) && assessmentResults.length > 0) {
    const byAssessment = new Map();
    for (const res of assessmentResults) {
      if (!res) continue;
      const aId = idStr(res.assessment?._id || res.assessment) || idStr(res._id);
      if (!aId) continue;
      const curMs = new Date(res.evaluationDate || res.updatedAt || 0).getTime();
      const prev = byAssessment.get(aId);
      const prevMs = prev ? new Date(prev.evaluationDate || prev.updatedAt || 0).getTime() : -1;
      if (!prev || curMs >= prevMs) {
        byAssessment.set(aId, res);
      }
    }
    const dedupedResults = [...byAssessment.values()].filter(
      (r) => typeof r.percentage === 'number' && !Number.isNaN(r.percentage)
    );
    uniqueAssessmentsCount = dedupedResults.length;
    if (dedupedResults.length > 0) {
      let weightedSum = 0;
      let totalWeight = 0;
      for (const r of dedupedResults) {
        const evalMs = new Date(r.evaluationDate || r.updatedAt || 0).getTime();
        const recencyFactor = evalMs >= recencyCutoffMs ? 1.0 : 0.75;
        weightedSum += clamp100(r.percentage) * recencyFactor;
        totalWeight += recencyFactor;
        registerDate(r.evaluationDate || r.updatedAt);
      }
      assessmentsScore = totalWeight > 0 ? clamp100(weightedSum / totalWeight) : null;
    }
  } else if (snapshot && typeof snapshot.avgAssessmentPercentage === 'number' && snapshot.assessmentCount > 0) {
    assessmentsScore = clamp100(snapshot.avgAssessmentPercentage);
    uniqueAssessmentsCount = snapshot.assessmentCount;
    registerDate(snapshot.latestAssessmentDate);
  }

  // --- 4. Career Readiness (0-100 from 1-5 readiness assessment) ---
  let careerReadinessScore = null;
  if (career && typeof career.overallReadinessScore === 'number' && career.overallReadinessScore > 0) {
    careerReadinessScore = clamp100((career.overallReadinessScore / 5) * 100);
    registerDate(career.updatedAt);
  } else if (snapshot && typeof snapshot.overallReadinessScore === 'number' && snapshot.overallReadinessScore > 0) {
    careerReadinessScore = clamp100((snapshot.overallReadinessScore / 5) * 100);
  }

  // Standalone Communication Score (for communication ranking view, not double-counted in overall)
  let communicationScore = null;
  if (career) {
    const commFields = [
      career.englishCommunication,
      career.selfIntroduction,
      career.presentationSkills,
      career.groupDiscussion,
    ].filter((v) => typeof v === 'number' && v >= 1 && v <= 5);
    if (commFields.length > 0) {
      communicationScore = clamp100(
        (commFields.reduce((a, b) => a + b, 0) / commFields.length / 5) * 100
      );
    }
  }
  if (communicationScore === null && evaluations && evaluations.length > 0) {
    const latestEval = evaluations[0];
    if (typeof latestEval.communication === 'number') {
      communicationScore = clamp100((latestEval.communication / 5) * 100);
    }
  }

  // --- 5. Projects & Achievements (0-100 from StudentProfile.projects & achievements) ---
  const validProjects = (profile?.projects || []).filter(
    (p) => p && typeof p.title === 'string' && p.title.trim().length > 0
  );
  const validAchievements = (profile?.achievements || []).filter(
    (a) => a && typeof a.title === 'string' && a.title.trim().length > 0
  );
  let projectsAndAchievementsScore = null;
  if (validProjects.length > 0 || validAchievements.length > 0) {
    let projectPts = 0;
    for (const p of validProjects) {
      if (p.status === 'deployed') projectPts += 22;
      else if (p.status === 'completed') projectPts += 18;
      else if (p.status === 'in_progress') projectPts += 10;
      else projectPts += 5;
      if (p.verified) projectPts += 5;
      registerDate(p.completedAt);
    }
    projectPts = Math.min(60, projectPts);

    let achPts = 0;
    for (const a of validAchievements) {
      if (['hackathon', 'competition', 'academic'].includes(a.category)) achPts += 15;
      else if (['certification', 'leadership'].includes(a.category)) achPts += 12;
      else achPts += 8;
      registerDate(a.date);
    }
    achPts = Math.min(40, achPts);

    projectsAndAchievementsScore = clamp100(projectPts + achPts);
  }

  // --- 6. Learning Progress & Improvement (from MentorEvaluation rubric; excludes behavioural concerns) ---
  let learningProgressScore = null;
  let improvementDelta = null;
  const sortedEvals = [...(evaluations || [])].sort(
    (a, b) => new Date(b.evaluationDate || 0).getTime() - new Date(a.evaluationDate || 0).getTime()
  );
  if (sortedEvals.length > 0) {
    const computeEvalProgressAvg = (ev) => {
      const vals = [
        ev.academicProgress,
        ev.technicalImprovement,
        ev.problemSolving,
        ev.learningConsistency,
      ].filter((v) => typeof v === 'number' && v >= 1 && v <= 5);
      if (vals.length === 0) return null;
      return clamp100((vals.reduce((a, b) => a + b, 0) / vals.length / 5) * 100);
    };
    const latestAvg = computeEvalProgressAvg(sortedEvals[0]);
    if (latestAvg !== null) {
      learningProgressScore = latestAvg;
      registerDate(sortedEvals[0].evaluationDate);
      if (sortedEvals.length >= 2) {
        const prevAvg = computeEvalProgressAvg(sortedEvals[1]);
        if (prevAvg !== null) {
          improvementDelta = round2(latestAvg - prevAvg);
        }
      }
    }
  }

  const categoryScores = {
    technicalSkills: technicalSkillsScore,
    academicPerformance: academicPerformanceScore,
    assessments: assessmentsScore,
    careerReadiness: careerReadinessScore,
    projectsAndAchievements: projectsAndAchievementsScore,
    learningProgress: learningProgressScore,
    communicationScore,
  };

  // --- Calculate Coverage & Normalized Weighted Overall Score ---
  let assessedCategoriesCount = 0;
  let assessedWeightSum = 0;
  let weightedSum = 0;
  const weightedContributions = {};
  const strongestAreas = [];
  const improvementAreas = [];

  for (const key of WEIGHT_KEYS) {
    const score = categoryScores[key];
    const weight = Number(weights[key] || 0);
    if (score !== null && score !== undefined) {
      assessedCategoriesCount++;
      assessedWeightSum += weight;
      const contrib = round2((score * weight) / 100);
      weightedContributions[key] = contrib;
      weightedSum += score * weight;

      if (score >= 75) {
        strongestAreas.push({ key, label: CATEGORY_LABELS[key], score });
      } else if (score < 60) {
        improvementAreas.push({ key, label: CATEGORY_LABELS[key], score });
      }
    } else {
      weightedContributions[key] = 0;
    }
  }

  const evidenceCoveragePercentage = clamp100(assessedWeightSum);
  const overallScore =
    assessedWeightSum > 0 ? clamp100(weightedSum / assessedWeightSum) : null;

  const isRanked =
    overallScore !== null &&
    evidenceCoveragePercentage >= minCoveragePercentage &&
    assessedCategoriesCount >= minAssessedCategories;

  strongestAreas.sort((a, b) => b.score - a.score);
  improvementAreas.sort((a, b) => a.score - b.score);

  const lastAssessmentDate = latestDates.length > 0 ? new Date(Math.max(...latestDates)) : null;

  const profileCompletionPercentage =
    snapshot?.completionPercentage ?? profile?.completionPercentage ?? 0;

  return {
    isRanked,
    rankStatus: isRanked ? 'ranked' : 'insufficient_data',
    statusLabel: isRanked ? 'Ranked' : 'Insufficient assessment data',
    overallScore,
    categoryScores,
    weightedContributions,
    weightsUsed: weights,
    evidenceCoveragePercentage,
    profileCompletionPercentage,
    assessedCategoriesCount,
    totalCategories: WEIGHT_KEYS.length,
    lastAssessmentDate,
    strongestAreas,
    improvementAreas,
    metadata: {
      academicSource,
      uniqueAssessmentsCount,
      skillsCount: relevantSkills.length,
      topSkills: relevantSkills
        .slice()
        .sort((a, b) => (b.proficiency || 0) - (a.proficiency || 0))
        .slice(0, 5)
        .map((s) => ({ name: s.skillName, category: s.category, proficiency: s.proficiency })),
      projectCount: validProjects.length,
      achievementCount: validAchievements.length,
      recentAchievements: validAchievements
        .slice()
        .sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime())
        .slice(0, 5)
        .map((a) => ({ title: a.title, category: a.category, date: a.date, issuer: a.issuer })),
      evaluationCount: sortedEvals.length,
      improvementDelta,
      behavioralConcernsExcluded: true,
    },
    missingCategories: WEIGHT_KEYS.filter((k) => categoryScores[k] === null).map((k) => ({
      key: k,
      label: CATEGORY_LABELS[k],
      weight: weights[k],
    })),
  };
};

/**
 * PURE FUNCTION: Assign global, university, and section ranks to computed rows.
 * Only students with isRanked === true receive numeric ranks; others remain null.
 */
const assignRanks = (rows = [], sortField = 'overall') => {
  const getMetric = (row) => {
    if (sortField === 'technical') return row.categoryScores.technicalSkills;
    if (sortField === 'communication') return row.categoryScores.communicationScore;
    if (sortField === 'career') return row.categoryScores.careerReadiness;
    if (sortField === 'academic') return row.categoryScores.academicPerformance;
    if (sortField === 'assessments') return row.categoryScores.assessments;
    return row.overallScore;
  };

  const canBeRankedForView = (row) => {
    if (sortField === 'overall' || sortField === 'global' || sortField === 'university' || sortField === 'section' || sortField === 'branch' || sortField === 'academic_year' || sortField === 'coach') {
      return row.isRanked && row.overallScore !== null;
    }
    const metric = getMetric(row);
    return metric !== null && metric !== undefined;
  };

  const ranked = rows
    .filter(canBeRankedForView)
    .sort((a, b) => {
      const diff = (getMetric(b) ?? -1) - (getMetric(a) ?? -1);
      if (diff !== 0) return diff;
      const covDiff = (b.evidenceCoveragePercentage || 0) - (a.evidenceCoveragePercentage || 0);
      if (covDiff !== 0) return covDiff;
      return String(a.student?.name || '').localeCompare(String(b.student?.name || ''));
    });

  const uniCounters = new Map();
  const secCounters = new Map();

  let lastScore = null;
  let lastRank = 0;

  ranked.forEach((row, index) => {
    const score = getMetric(row);
    const rank = lastScore !== null && score === lastScore ? lastRank : index + 1;
    lastScore = score;
    lastRank = rank;

    row.rank = rank;

    const uKey = idStr(row.university?._id || row.university);
    const uCount = (uniCounters.get(uKey) || 0) + 1;
    uniCounters.set(uKey, uCount);
    row.universityRank = uCount;

    const sKey = idStr(row.section?._id || row.section);
    const sCount = (secCounters.get(sKey) || 0) + 1;
    secCounters.set(sKey, sCount);
    row.sectionRank = sCount;
  });

  const unranked = rows
    .filter((r) => !canBeRankedForView(r))
    .map((r) => ({ ...r, rank: null, universityRank: null, sectionRank: null }))
    .sort((a, b) => {
      const covDiff = (b.evidenceCoveragePercentage || 0) - (a.evidenceCoveragePercentage || 0);
      if (covDiff !== 0) return covDiff;
      return String(a.student?.name || '').localeCompare(String(b.student?.name || ''));
    });

  return { ranked, unranked };
};

/**
 * Load all Student 360° data for a scoped student set and compute real rankings.
 * Never returns sensitive contact fields or subjective behavioural concerns.
 */
const computeRankingsForScope = async ({
  studentFilter = { status: 'active' },
  skillCategory = null,
  periodLabel = null,
  view = 'global',
  configOverride = null,
}) => {
  const config = configOverride || (await getActiveRankingConfig());

  const students = await Student.find(studentFilter)
    .select('name rollNumber niatId academicYear university section status')
    .populate('university', 'name code location')
    .populate({
      path: 'section',
      select: 'name code academicYear semester assignedCoaches',
      populate: { path: 'assignedCoaches', select: 'name email' },
    })
    .lean();

  if (students.length === 0) {
    return { config, ranked: [], unranked: [], all: [] };
  }

  const studentIds = students.map((s) => s._id);

  // Optional period date filter for assessment results / mentor evaluations
  const dateFilter = {};
  if (periodLabel && /^\d{4}-\d{2}$/.test(periodLabel)) {
    const [yr, mo] = periodLabel.split('-').map(Number);
    const start = new Date(Date.UTC(yr, mo - 1, 1));
    const end = new Date(Date.UTC(yr, mo, 1));
    dateFilter.start = start;
    dateFilter.end = end;
  }

  const assessmentQuery = { student: { $in: studentIds } };
  if (dateFilter.start) {
    assessmentQuery.evaluationDate = { $gte: dateFilter.start, $lt: dateFilter.end };
  }

  const evalQuery = { student: { $in: studentIds } };
  if (dateFilter.start) {
    evalQuery.periodLabel = { $lte: periodLabel };
  }

  const [profiles, skills, assessmentResults, careers, evaluations, snapshots] = await Promise.all([
    StudentProfile.find({ student: { $in: studentIds } })
      .select('student branch yearOfStudy academics projects achievements completionPercentage')
      .lean(),
    StudentSkill.find({ student: { $in: studentIds }, isLatest: true })
      .select('student skillName category proficiency assessmentDate updatedAt isLatest')
      .lean(),
    AssessmentResult.find(assessmentQuery)
      .populate('assessment', 'title type subject maxScore conductedDate')
      .select('student assessment score maxScore percentage grade evaluationDate updatedAt')
      .lean(),
    CareerReadiness.find({ student: { $in: studentIds } })
      .select(
        'student englishCommunication selfIntroduction presentationSkills resumeReadiness technicalInterviewReadiness hrInterviewReadiness groupDiscussion overallReadinessScore readinessTier placementStatus internshipStatus updatedAt'
      )
      .lean(),
    MentorEvaluation.find(evalQuery)
      .select(
        'student periodLabel evaluationDate academicProgress technicalImprovement problemSolving learningConsistency communication overallScore supportFlag'
      )
      .sort({ evaluationDate: -1 })
      .lean(),
    Student360Snapshot.find({ student: { $in: studentIds } })
      .select(
        'student branch yearOfStudy completionPercentage currentCgpa avgAssessmentPercentage assessmentCount latestAssessmentDate overallReadinessScore readinessTier'
      )
      .lean(),
  ]);

  const groupBy = (arr, keyFn) => {
    const map = new Map();
    for (const item of arr) {
      const k = keyFn(item);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(item);
    }
    return map;
  };

  const profileMap = new Map(profiles.map((p) => [idStr(p.student), p]));
  const careerMap = new Map(careers.map((c) => [idStr(c.student), c]));
  const snapshotMap = new Map(snapshots.map((s) => [idStr(s.student), s]));
  const skillsMap = groupBy(skills, (s) => idStr(s.student));
  const assessMap = groupBy(assessmentResults, (a) => idStr(a.student));
  const evalMap = groupBy(evaluations, (e) => idStr(e.student));

  const rows = students.map((student) => {
    const sid = idStr(student._id);
    const profile = profileMap.get(sid) || null;
    const snapshot = snapshotMap.get(sid) || null;

    const calc = calculateStudentRankingScore({
      student,
      profile,
      skills: skillsMap.get(sid) || [],
      assessmentResults: assessMap.get(sid) || [],
      career: careerMap.get(sid) || null,
      evaluations: evalMap.get(sid) || [],
      snapshot,
      config,
      skillCategoryFilter: skillCategory,
    });

    const coaches = (student.section?.assignedCoaches || []).map((c) => ({
      _id: c._id,
      name: c.name,
    }));

    return {
      student: {
        _id: student._id,
        name: student.name,
        rollNumber: student.rollNumber,
        niatId: student.niatId,
        academicYear: student.academicYear,
      },
      university: student.university
        ? { _id: student.university._id, name: student.university.name, code: student.university.code }
        : null,
      section: student.section
        ? {
            _id: student.section._id,
            name: student.section.name,
            code: student.section.code,
            academicYear: student.section.academicYear,
            semester: student.section.semester,
          }
        : null,
      branch: profile?.branch || snapshot?.branch || '',
      yearOfStudy: profile?.yearOfStudy ?? snapshot?.yearOfStudy ?? null,
      coaches,
      ...calc,
    };
  });

  const { ranked, unranked } = assignRanks(rows, view);
  return { config, ranked, unranked, all: [...ranked, ...unranked] };
};

/**
 * Compute and persist a real RankingSnapshot for a given evaluation period.
 * Never fabricates historical rankings — captures the verified state at snapshot time.
 */
const captureRankingSnapshot = async ({ periodLabel, actorId }) => {
  const { config, ranked, unranked } = await computeRankingsForScope({
    studentFilter: { status: 'active' },
    view: 'global',
  });

  // Load previous snapshot (if any) to compute skillsImproved accurately
  const previousDocs = await RankingSnapshot.find({ periodLabel: { $lt: periodLabel } })
    .sort({ periodLabel: -1 })
    .lean();
  const prevByStudent = new Map();
  for (const doc of previousDocs) {
    const sid = idStr(doc.student);
    if (!prevByStudent.has(sid)) prevByStudent.set(sid, doc);
  }

  const all = [...ranked, ...unranked];
  const ops = all.map((row) => {
    const prev = prevByStudent.get(idStr(row.student._id));
    const improvedSkills = [];
    if (prev && row.categoryScores.technicalSkills !== null && prev.categoryScores?.technicalSkills !== null) {
      if (row.categoryScores.technicalSkills > prev.categoryScores.technicalSkills) {
        improvedSkills.push(...(row.metadata.topSkills || []).map((s) => s.name));
      }
    }

    return {
      updateOne: {
        filter: { periodLabel, student: row.student._id },
        update: {
          $set: {
            periodLabel,
            snapshotDate: new Date(),
            student: row.student._id,
            university: row.university?._id,
            section: row.section?._id,
            academicYear: row.student.academicYear || '',
            branch: row.branch || '',
            yearOfStudy: row.yearOfStudy ?? null,
            isRanked: row.isRanked,
            rankStatus: row.rankStatus,
            globalRank: row.rank ?? null,
            universityRank: row.universityRank ?? null,
            sectionRank: row.sectionRank ?? null,
            overallScore: row.overallScore,
            categoryScores: row.categoryScores,
            weightedContributions: row.weightedContributions,
            evidenceCoveragePercentage: row.evidenceCoveragePercentage,
            profileCompletionPercentage: row.profileCompletionPercentage,
            assessedCategoriesCount: row.assessedCategoriesCount,
            lastAssessmentDate: row.lastAssessmentDate,
            skillsCount: row.metadata.skillsCount || 0,
            skillsImproved: improvedSkills.slice(0, 5),
            projectCount: row.metadata.projectCount || 0,
            achievementCount: row.metadata.achievementCount || 0,
            configVersion: config.version || 1,
            weightsUsed: config.weights,
            createdBy: actorId || null,
          },
        },
        upsert: true,
      },
    };
  });

  if (ops.length > 0) {
    await RankingSnapshot.bulkWrite(ops);
  }

  return {
    periodLabel,
    totalStudents: all.length,
    rankedCount: ranked.length,
    unrankedCount: unranked.length,
    configVersion: config.version || 1,
  };
};

module.exports = {
  CATEGORY_LABELS,
  getActiveRankingConfig,
  calculateStudentRankingScore,
  assignRanks,
  computeRankingsForScope,
  captureRankingSnapshot,
};
