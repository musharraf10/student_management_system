const mongoose = require('mongoose');

const rankingSnapshotSchema = new mongoose.Schema(
  {
    periodLabel: {
      type: String,
      required: true,
      trim: true, // e.g., '2026-12' or '2026-Q4'
    },
    snapshotDate: {
      type: Date,
      default: Date.now,
    },
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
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
    isRanked: { type: Boolean, default: false },
    rankStatus: {
      type: String,
      enum: ['ranked', 'insufficient_data'],
      default: 'insufficient_data',
    },
    globalRank: { type: Number, default: null },
    universityRank: { type: Number, default: null },
    sectionRank: { type: Number, default: null },
    overallScore: { type: Number, min: 0, max: 100, default: null },
    categoryScores: {
      technicalSkills: { type: Number, min: 0, max: 100, default: null },
      academicPerformance: { type: Number, min: 0, max: 100, default: null },
      assessments: { type: Number, min: 0, max: 100, default: null },
      careerReadiness: { type: Number, min: 0, max: 100, default: null },
      projectsAndAchievements: { type: Number, min: 0, max: 100, default: null },
      learningProgress: { type: Number, min: 0, max: 100, default: null },
      communicationScore: { type: Number, min: 0, max: 100, default: null },
    },
    weightedContributions: {
      technicalSkills: { type: Number, default: 0 },
      academicPerformance: { type: Number, default: 0 },
      assessments: { type: Number, default: 0 },
      careerReadiness: { type: Number, default: 0 },
      projectsAndAchievements: { type: Number, default: 0 },
      learningProgress: { type: Number, default: 0 },
    },
    evidenceCoveragePercentage: { type: Number, min: 0, max: 100, default: 0 },
    profileCompletionPercentage: { type: Number, min: 0, max: 100, default: 0 },
    assessedCategoriesCount: { type: Number, min: 0, max: 6, default: 0 },
    lastAssessmentDate: { type: Date, default: null },
    skillsCount: { type: Number, default: 0 },
    skillsImproved: [{ type: String }],
    projectCount: { type: Number, default: 0 },
    achievementCount: { type: Number, default: 0 },
    configVersion: { type: Number, default: 1 },
    weightsUsed: { type: mongoose.Schema.Types.Mixed, default: null },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

rankingSnapshotSchema.index({ periodLabel: 1, student: 1 }, { unique: true });
rankingSnapshotSchema.index({ periodLabel: 1, university: 1, universityRank: 1 });
rankingSnapshotSchema.index({ periodLabel: 1, section: 1, sectionRank: 1 });
rankingSnapshotSchema.index({ student: 1, snapshotDate: -1 });

module.exports = mongoose.model('RankingSnapshot', rankingSnapshotSchema);
