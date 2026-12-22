const mongoose = require('mongoose');

/**
 * Materialized Student 360° summary snapshot for fast server-side filtering,
 * management dashboards, analytics, and CEO meeting shortlisting (5k–10k+ students).
 */
const student360SnapshotSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
      unique: true,
    },
    university: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'University',
      required: true,
    },
    section: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Section',
      required: true,
    },
    academicYear: { type: String, trim: true, default: '' },
    branch: { type: String, trim: true, uppercase: true, default: '' },
    yearOfStudy: { type: Number, default: null },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },

    // Academic summary
    currentCgpa: { type: Number, default: null },
    activeBacklogs: { type: Number, default: 0 },
    tenthPercentage: { type: Number, default: null },
    interOrDiplomaPercentage: { type: Number, default: null },

    // Attendance summary (read-only mirror from existing AttendanceDay/AttendanceRecord)
    attendancePercentage: { type: Number, default: null },
    attendanceWorkingDays: { type: Number, default: 0 },

    // Skill summary
    skillCount: { type: Number, default: 0 },
    avgSkillProficiency: { type: Number, default: null },
    topSkills: [{ type: String }],
    skillNames: [{ type: String }], // normalized lowercase for indexed filtering
    skillCategories: [{ type: String }],

    // Classroom participation summary
    participationCount: { type: Number, default: 0 },
    avgParticipationRating: { type: Number, default: null },

    // Behavioural observation counts (non-sensitive aggregates only)
    positiveObsCount: { type: Number, default: 0 },
    neutralObsCount: { type: Number, default: 0 },
    concernObsCount: { type: Number, default: 0 },

    // Assessment summary
    assessmentCount: { type: Number, default: 0 },
    avgAssessmentPercentage: { type: Number, default: null },
    latestAssessmentDate: { type: Date, default: null },

    // Career readiness summary
    overallReadinessScore: { type: Number, default: null },
    communicationScore: { type: Number, default: null },
    readinessTier: {
      type: String,
      enum: ['not_assessed', 'developing', 'almost_ready', 'ready'],
      default: 'not_assessed',
    },
    placementStatus: { type: String, default: 'preparing' },
    internshipStatus: { type: String, default: 'none' },

    // Projects & Achievements
    projectCount: { type: Number, default: 0 },
    achievementCount: { type: Number, default: 0 },

    // Latest mentor evaluation
    latestEvaluationDate: { type: Date, default: null },
    latestEvaluationPeriod: { type: String, default: '' },
    latestEvaluationScore: { type: Number, default: null },
    latestSupportFlag: { type: String, default: 'none' },
    latestLeadershipScore: { type: Number, default: null },
    latestCommunicationEvalScore: { type: Number, default: null },

    // Profile completion
    completionPercentage: { type: Number, default: 0 },
    completedSections: [{ type: String }],
    incompleteSections: [{ type: String }],

    lastComputedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

student360SnapshotSchema.index({ university: 1, section: 1, status: 1 });
student360SnapshotSchema.index({ university: 1, branch: 1, yearOfStudy: 1 });
student360SnapshotSchema.index({ completionPercentage: 1 });
student360SnapshotSchema.index({ avgAssessmentPercentage: -1 });
student360SnapshotSchema.index({ avgSkillProficiency: -1 });
student360SnapshotSchema.index({ skillNames: 1 });
student360SnapshotSchema.index({ readinessTier: 1, placementStatus: 1 });
student360SnapshotSchema.index({ latestEvaluationPeriod: 1, latestSupportFlag: 1 });

module.exports = mongoose.model('Student360Snapshot', student360SnapshotSchema);
