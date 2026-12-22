const Student = require('../../models/Student');
const AttendanceDay = require('../../models/AttendanceDay');
const AttendanceRecord = require('../../models/AttendanceRecord');
const StudentProfile = require('../../models/student360/StudentProfile');
const StudentSkill = require('../../models/student360/StudentSkill');
const BehavioralObservation = require('../../models/student360/BehavioralObservation');
const ParticipationLog = require('../../models/student360/ParticipationLog');
const AssessmentResult = require('../../models/student360/AssessmentResult');
const CareerReadiness = require('../../models/student360/CareerReadiness');
const MentorEvaluation = require('../../models/student360/MentorEvaluation');
const Student360Snapshot = require('../../models/student360/Student360Snapshot');
const { computeStudentStats } = require('../../utils/attendanceCalculator');

const hasNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;

/**
 * Pure function: calculate Student 360° profile completion across the 8 required sections.
 * Empty placeholder strings/objects do NOT count toward completion.
 */
const computeProfileCompletion = ({
  profile = null,
  skillCount = 0,
  participationCount = 0,
  observationCount = 0,
  assessmentCount = 0,
  career = null,
  evaluationCount = 0,
}) => {
  const sections = [
    {
      key: 'personal_information',
      label: 'Personal Information',
      done: Boolean(
        profile &&
          hasNonEmptyString(profile.branch) &&
          typeof profile.yearOfStudy === 'number' &&
          (hasNonEmptyString(profile.personalEmail) ||
            hasNonEmptyString(profile.bio) ||
            hasNonEmptyString(profile.linkedinUrl) ||
            hasNonEmptyString(profile.githubUrl))
      ),
    },
    {
      key: 'academic_background',
      label: 'Academic Background',
      done: Boolean(
        profile?.academics &&
          (typeof profile.academics.tenthPercentage === 'number' ||
            typeof profile.academics.interOrDiplomaPercentage === 'number' ||
            typeof profile.academics.currentCgpa === 'number' ||
            (profile.academics.semesterRecords || []).length > 0)
      ),
    },
    {
      key: 'technical_skills',
      label: 'Technical Skills',
      done: skillCount > 0,
    },
    {
      key: 'classroom_assessment',
      label: 'Classroom Assessment',
      done: participationCount > 0 || observationCount > 0,
    },
    {
      key: 'learning_progress',
      label: 'Learning Progress',
      done: assessmentCount > 0,
    },
    {
      key: 'career_readiness',
      label: 'Career Readiness',
      done: Boolean(career && typeof career.overallReadinessScore === 'number'),
    },
    {
      key: 'projects_and_achievements',
      label: 'Projects & Achievements',
      done: Boolean(
        (profile?.projects || []).some((p) => hasNonEmptyString(p.title)) ||
          (profile?.achievements || []).some((a) => hasNonEmptyString(a.title))
      ),
    },
    {
      key: 'monthly_evaluation',
      label: 'Monthly Evaluation',
      done: evaluationCount > 0,
    },
  ];

  const completedSections = sections.filter((s) => s.done).map((s) => s.key);
  const incompleteSections = sections.filter((s) => !s.done).map((s) => s.key);
  const completionPercentage = Math.round((completedSections.length / sections.length) * 100);

  return {
    completionPercentage,
    completedSections,
    incompleteSections,
    sectionDetails: sections,
  };
};

/**
 * Recompute and persist the materialized Student360Snapshot for a student.
 * Reads existing attendance data strictly READ-ONLY without modifying AttendanceDay/AttendanceRecord.
 */
const refreshStudentSnapshot = async (studentId) => {
  const student = await Student.findById(studentId).lean();
  if (!student) return null;

  const [
    profile,
    latestSkills,
    participationAgg,
    obsAgg,
    assessmentAgg,
    career,
    latestEval,
    evaluationCount,
    attendanceDays,
    attendanceRecords,
  ] = await Promise.all([
    StudentProfile.findOne({ student: student._id }).lean(),
    StudentSkill.find({ student: student._id, isLatest: true })
      .sort({ proficiency: -1, updatedAt: -1 })
      .lean(),
    ParticipationLog.aggregate([
      { $match: { student: student._id } },
      { $group: { _id: null, count: { $sum: 1 }, avgRating: { $avg: '$rating' } } },
    ]),
    BehavioralObservation.aggregate([
      { $match: { student: student._id, isSuperseded: false } },
      { $group: { _id: '$sentiment', count: { $sum: 1 } } },
    ]),
    AssessmentResult.aggregate([
      { $match: { student: student._id } },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          avgPct: { $avg: '$percentage' },
          latestDate: { $max: '$evaluationDate' },
        },
      },
    ]),
    CareerReadiness.findOne({ student: student._id }).lean(),
    MentorEvaluation.findOne({ student: student._id }).sort({ evaluationDate: -1 }).lean(),
    MentorEvaluation.countDocuments({ student: student._id }),
    AttendanceDay.find({ section: student.section }).select('date dayType').lean(),
    AttendanceRecord.find({ student: student._id })
      .select('attendanceDay date status')
      .lean(),
  ]);

  // Compute attendance metrics read-only using unified calculator
  let attendancePercentage = null;
  let attendanceWorkingDays = 0;
  if (attendanceDays.length > 0 || attendanceRecords.length > 0) {
    const attStats = computeStudentStats({
      student,
      attendanceDays,
      records: attendanceRecords,
    });
    attendanceWorkingDays = attStats.workingDays;
    attendancePercentage = attStats.workingDays > 0 ? attStats.percentage : null;
  }

  // Skills summary
  const skillCount = latestSkills.length;
  const avgSkillProficiency =
    skillCount > 0
      ? Math.round((latestSkills.reduce((s, sk) => s + sk.proficiency, 0) / skillCount) * 100) / 100
      : null;
  const topSkills = latestSkills.slice(0, 5).map((sk) => sk.skillName);
  const skillNames = [...new Set(latestSkills.map((sk) => sk.skillName.toLowerCase().trim()))];
  const skillCategories = [...new Set(latestSkills.map((sk) => sk.category))];

  // Participation summary
  const participationCount = participationAgg[0]?.count || 0;
  const avgParticipationRating = participationAgg[0]?.avgRating
    ? Math.round(participationAgg[0].avgRating * 100) / 100
    : null;

  // Observations counts
  let positiveObsCount = 0;
  let neutralObsCount = 0;
  let concernObsCount = 0;
  for (const row of obsAgg) {
    if (row._id === 'positive') positiveObsCount = row.count;
    else if (row._id === 'neutral') neutralObsCount = row.count;
    else if (row._id === 'concern') concernObsCount = row.count;
  }

  // Assessment summary
  const assessmentCount = assessmentAgg[0]?.count || 0;
  const avgAssessmentPercentage =
    assessmentAgg[0]?.avgPct !== undefined && assessmentAgg[0]?.avgPct !== null
      ? Math.round(assessmentAgg[0].avgPct * 100) / 100
      : null;
  const latestAssessmentDate = assessmentAgg[0]?.latestDate || null;

  // Profile completion
  const completion = computeProfileCompletion({
    profile,
    skillCount,
    participationCount,
    observationCount: positiveObsCount + neutralObsCount + concernObsCount,
    assessmentCount,
    career,
    evaluationCount,
  });

  // Update cached completion fields on StudentProfile if profile exists
  if (profile) {
    await StudentProfile.updateOne(
      { _id: profile._id },
      {
        $set: {
          completionPercentage: completion.completionPercentage,
          completedSections: completion.completedSections,
          incompleteSections: completion.incompleteSections,
        },
      }
    );
  }

  const snapshotPayload = {
    student: student._id,
    university: student.university,
    section: student.section,
    academicYear: student.academicYear || '',
    branch: profile?.branch || '',
    yearOfStudy: profile?.yearOfStudy ?? null,
    status: student.status || 'active',
    currentCgpa: profile?.academics?.currentCgpa ?? null,
    activeBacklogs: profile?.academics?.activeBacklogs ?? 0,
    tenthPercentage: profile?.academics?.tenthPercentage ?? null,
    interOrDiplomaPercentage: profile?.academics?.interOrDiplomaPercentage ?? null,
    attendancePercentage,
    attendanceWorkingDays,
    skillCount,
    avgSkillProficiency,
    topSkills,
    skillNames,
    skillCategories,
    participationCount,
    avgParticipationRating,
    positiveObsCount,
    neutralObsCount,
    concernObsCount,
    assessmentCount,
    avgAssessmentPercentage,
    latestAssessmentDate,
    overallReadinessScore: career?.overallReadinessScore ?? null,
    communicationScore: career?.englishCommunication ?? latestEval?.communication ?? null,
    readinessTier: career?.readinessTier || 'not_assessed',
    placementStatus: career?.placementStatus || 'preparing',
    internshipStatus: career?.internshipStatus || 'none',
    projectCount: (profile?.projects || []).length,
    achievementCount: (profile?.achievements || []).length,
    latestEvaluationDate: latestEval?.evaluationDate || null,
    latestEvaluationPeriod: latestEval?.periodLabel || '',
    latestEvaluationScore: latestEval?.overallScore ?? null,
    latestSupportFlag: latestEval?.supportFlag || 'none',
    latestLeadershipScore: null,
    latestCommunicationEvalScore: latestEval?.communication ?? null,
    completionPercentage: completion.completionPercentage,
    completedSections: completion.completedSections,
    incompleteSections: completion.incompleteSections,
    lastComputedAt: new Date(),
  };

  return await Student360Snapshot.findOneAndUpdate(
    { student: student._id },
    { $set: snapshotPayload },
    { upsert: true, new: true }
  );
};

module.exports = {
  computeProfileCompletion,
  refreshStudentSnapshot,
};
