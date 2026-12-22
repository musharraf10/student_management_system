const mongoose = require('mongoose');

const ratingField = { type: Number, min: 1, max: 5, required: true };

const mentorEvaluationSchema = new mongoose.Schema(
  {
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
    periodLabel: {
      type: String,
      required: true,
      trim: true, // e.g. '2026-12' (monthly default)
    },
    evaluationDate: {
      type: Date,
      default: Date.now,
    },
    // Structured 1-5 evaluation rubric
    academicProgress: ratingField,
    technicalImprovement: ratingField,
    classroomInteraction: ratingField,
    communication: ratingField,
    problemSolving: ratingField,
    learningConsistency: ratingField,
    careerReadiness: ratingField,
    overallScore: { type: Number, min: 1, max: 5, default: 3 },
    strengths: { type: String, trim: true, default: '' },
    improvementAreas: { type: String, trim: true, default: '' },
    achievements: { type: String, trim: true, default: '' },
    recommendations: { type: String, trim: true, default: '' },
    nextMonthGoals: { type: String, trim: true, default: '' },
    supportFlag: {
      type: String,
      enum: ['none', 'needs_support', 'high_potential', 'showing_improvement'],
      default: 'none',
    },
    evaluator: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

mentorEvaluationSchema.pre('save', function () {
  const vals = [
    this.academicProgress,
    this.technicalImprovement,
    this.classroomInteraction,
    this.communication,
    this.problemSolving,
    this.learningConsistency,
    this.careerReadiness,
  ].filter((v) => typeof v === 'number');
  if (vals.length > 0) {
    this.overallScore = Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100;
  }
});

// Immutable historical snapshots — allow multiple cycles per student
mentorEvaluationSchema.index({ student: 1, evaluationDate: -1 });
mentorEvaluationSchema.index({ university: 1, periodLabel: 1 });
mentorEvaluationSchema.index({ section: 1, periodLabel: 1 });

module.exports = mongoose.model('MentorEvaluation', mentorEvaluationSchema);
