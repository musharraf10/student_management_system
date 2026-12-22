const mongoose = require('mongoose');
const { isSafeHttpUrl } = require('../../utils/security');

const assessmentResultSchema = new mongoose.Schema(
  {
    assessment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Assessment',
      required: true,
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
    score: {
      type: Number,
      required: true,
      min: 0,
    },
    maxScore: {
      type: Number,
      required: true,
      min: 1,
    },
    percentage: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    grade: {
      type: String,
      trim: true,
      default: '',
    },
    evaluator: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    evaluationDate: {
      type: Date,
      default: Date.now,
    },
    remarks: {
      type: String,
      trim: true,
      default: '',
    },
    evidenceUrl: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator: isSafeHttpUrl,
        message: 'Evidence URL must start with http:// or https://',
      },
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

assessmentResultSchema.index({ assessment: 1, student: 1 }, { unique: true });
assessmentResultSchema.index({ student: 1, evaluationDate: -1 });
assessmentResultSchema.index({ university: 1, section: 1, percentage: -1 });

assessmentResultSchema.pre('save', function () {
  if (this.maxScore > 0) {
    const pct = Math.round((this.score / this.maxScore) * 10000) / 100;
    this.percentage = Math.min(100, Math.max(0, pct));
    if (!this.grade) {
      if (this.percentage >= 90) this.grade = 'A+';
      else if (this.percentage >= 80) this.grade = 'A';
      else if (this.percentage >= 70) this.grade = 'B+';
      else if (this.percentage >= 60) this.grade = 'B';
      else if (this.percentage >= 50) this.grade = 'C';
      else if (this.percentage >= 40) this.grade = 'D';
      else this.grade = 'F';
    }
  }
});

module.exports = mongoose.model('AssessmentResult', assessmentResultSchema);
