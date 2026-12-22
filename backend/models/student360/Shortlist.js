const mongoose = require('mongoose');

const shortlistEntrySchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
    },
    addedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    addedAt: {
      type: Date,
      default: Date.now,
    },
    priority: {
      type: String,
      enum: ['high', 'medium', 'low'],
      default: 'medium',
    },
    decisionStatus: {
      type: String,
      enum: ['shortlisted', 'under_review', 'selected', 'deferred', 'removed'],
      default: 'shortlisted',
    },
    selectionReason: {
      type: String,
      trim: true,
      default: '',
    },
    matchSummary: [{ type: String }],
    notes: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: true }
);

const shortlistHistorySchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', default: null },
    note: { type: String, trim: true, default: '' },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    performedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const shortlistSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Shortlist name is required'],
      trim: true,
    },
    meetingPurpose: {
      type: String,
      trim: true,
      default: 'CEO Review Meeting',
    },
    meetingDate: {
      type: Date,
      default: null,
    },
    university: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'University',
      default: null, // null = cross-university (Super Admin only)
    },
    targetYear: {
      type: Number,
      default: null,
    },
    targetSection: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Section',
      default: null,
    },
    criteria: {
      requiredSkills: [{ type: String, trim: true }],
      requiredCompetencies: [{ type: String, trim: true }],
      minAssessmentScore: { type: Number, min: 0, max: 100, default: null },
      minCgpa: { type: Number, min: 0, max: 10, default: null },
      minAttendancePct: { type: Number, min: 0, max: 100, default: null },
      minReadinessTier: { type: String, default: '' },
    },
    selectionNotes: {
      type: String,
      trim: true,
      default: '',
    },
    entries: [shortlistEntrySchema],
    history: [shortlistHistorySchema],
    status: {
      type: String,
      enum: ['draft', 'finalized', 'archived'],
      default: 'draft',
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

shortlistSchema.index({ university: 1, status: 1, meetingDate: -1 });
shortlistSchema.index({ 'entries.student': 1 });

module.exports = mongoose.model('Shortlist', shortlistSchema);
