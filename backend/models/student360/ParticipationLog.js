const mongoose = require('mongoose');

const PARTICIPATION_TYPES = [
  'question_asked',
  'answer_given',
  'presentation',
  'group_discussion',
  'peer_helping',
  'live_coding',
  'lab_engagement',
  'other',
];

const participationLogSchema = new mongoose.Schema(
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
    date: {
      type: Date,
      required: true,
      default: Date.now,
    },
    sessionTopic: {
      type: String,
      required: [true, 'Session or topic is required'],
      trim: true,
    },
    participationType: {
      type: String,
      enum: PARTICIPATION_TYPES,
      default: 'other',
    },
    rating: {
      type: Number,
      min: 1,
      max: 5,
      required: true,
    },
    observation: {
      type: String,
      trim: true,
      default: '',
    },
    evidence: {
      type: String,
      trim: true,
      default: '',
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

participationLogSchema.index({ student: 1, date: -1 });
participationLogSchema.index({ section: 1, date: -1 });
participationLogSchema.index({ university: 1, date: -1 });

const ParticipationLog = mongoose.model('ParticipationLog', participationLogSchema);
ParticipationLog.PARTICIPATION_TYPES = PARTICIPATION_TYPES;

module.exports = ParticipationLog;
