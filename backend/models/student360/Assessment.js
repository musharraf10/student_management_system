const mongoose = require('mongoose');

const ASSESSMENT_TYPES = [
  'coding_test',
  'technical_quiz',
  'mock_interview',
  'project_evaluation',
  'presentation',
  'communication_assessment',
  'academic_test',
];

const assessmentSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Assessment title is required'],
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    type: {
      type: String,
      enum: ASSESSMENT_TYPES,
      required: [true, 'Assessment type is required'],
    },
    subject: {
      type: String,
      trim: true,
      default: '',
    },
    university: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'University',
      required: true,
    },
    section: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Section',
      default: null, // null = university-wide
    },
    academicYear: {
      type: String,
      trim: true,
      default: '',
    },
    maxScore: {
      type: Number,
      required: [true, 'Maximum score is required'],
      min: [1, 'Maximum score must be at least 1'],
    },
    passingScore: {
      type: Number,
      min: 0,
      default: null,
    },
    conductedDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    status: {
      type: String,
      enum: ['scheduled', 'completed', 'archived'],
      default: 'completed',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

assessmentSchema.index({ university: 1, section: 1, conductedDate: -1 });
assessmentSchema.index({ type: 1, status: 1 });

const Assessment = mongoose.model('Assessment', assessmentSchema);
Assessment.ASSESSMENT_TYPES = ASSESSMENT_TYPES;

module.exports = Assessment;
