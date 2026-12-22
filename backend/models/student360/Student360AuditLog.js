const mongoose = require('mongoose');

const student360AuditLogSchema = new mongoose.Schema(
  {
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      default: null,
    },
    university: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'University',
      default: null,
    },
    section: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Section',
      default: null,
    },
    entityType: {
      type: String,
      required: true,
      enum: [
        'profile',
        'academics',
        'skill',
        'participation',
        'observation',
        'assessment',
        'assessment_result',
        'career',
        'evaluation',
        'shortlist',
        'report_export',
      ],
    },
    entityId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    action: {
      type: String,
      required: true,
      enum: ['create', 'update', 'delete', 'amend', 'export', 'add_student', 'remove_student'],
    },
    changedFields: [{ type: String }],
    previousValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    newValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  { timestamps: true }
);

student360AuditLogSchema.index({ student: 1, createdAt: -1 });
student360AuditLogSchema.index({ university: 1, createdAt: -1 });
student360AuditLogSchema.index({ actor: 1, createdAt: -1 });
student360AuditLogSchema.index({ entityType: 1, createdAt: -1 });

module.exports = mongoose.model('Student360AuditLog', student360AuditLogSchema);
