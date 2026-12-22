const mongoose = require('mongoose');

const OBSERVATION_CATEGORIES = [
  'Classroom Interaction',
  'Communication',
  'Teamwork',
  'Leadership',
  'Responsibility',
  'Learning Consistency',
  'Initiative',
  'Problem Solving',
  'Adaptability',
  'Professional Conduct',
];

const behavioralObservationSchema = new mongoose.Schema(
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
    category: {
      type: String,
      enum: OBSERVATION_CATEGORIES,
      required: [true, 'Observation category is required'],
    },
    sentiment: {
      type: String,
      enum: ['positive', 'neutral', 'concern'],
      default: 'neutral',
    },
    observation: {
      type: String,
      required: [true, 'Specific observable behavior description is required'],
      trim: true,
      maxlength: 2000,
    },
    evidence: {
      type: String,
      required: [true, 'Supporting evidence or specific example is required'],
      trim: true,
      maxlength: 2000,
    },
    observedDate: {
      type: Date,
      default: Date.now,
    },
    observer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    recommendedAction: {
      type: String,
      trim: true,
      default: '',
    },
    visibility: {
      type: String,
      enum: ['assigned_staff', 'management_only'],
      default: 'assigned_staff',
    },
    followUpDate: {
      type: Date,
      default: null,
    },
    // Append-only correction metadata (original entry is never silently overwritten)
    supersedes: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BehavioralObservation',
      default: null,
    },
    isSuperseded: {
      type: Boolean,
      default: false,
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

behavioralObservationSchema.index({ student: 1, observedDate: -1 });
behavioralObservationSchema.index({ university: 1, sentiment: 1, visibility: 1 });
behavioralObservationSchema.index({ section: 1, observedDate: -1 });

const BehavioralObservation = mongoose.model('BehavioralObservation', behavioralObservationSchema);
BehavioralObservation.OBSERVATION_CATEGORIES = OBSERVATION_CATEGORIES;

module.exports = BehavioralObservation;
