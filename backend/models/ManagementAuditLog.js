const mongoose = require('mongoose');

const managementAuditLogSchema = new mongoose.Schema(
  {
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    actorRole: {
      type: String,
      enum: ['super_admin', 'manager', 'coach'],
      default: 'super_admin',
    },
    targetUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    targetEntity: {
      type: String,
      required: true,
      enum: ['manager', 'coach', 'assignment', 'ranking_config', 'ranking_snapshot'],
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    action: {
      type: String,
      required: true,
      enum: [
        'create',
        'update',
        'status_change',
        'archive',
        'assign_universities',
        'assign_sections',
        'coach_assignment_update',
        'ranking_config_update',
        'ranking_snapshot_create',
      ],
    },
    universities: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'University',
      },
    ],
    sections: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Section',
      },
    ],
    previousValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    newValue: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    reason: {
      type: String,
      trim: true,
      default: '',
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  { timestamps: true }
);

managementAuditLogSchema.index({ targetEntity: 1, createdAt: -1 });
managementAuditLogSchema.index({ targetUser: 1, createdAt: -1 });
managementAuditLogSchema.index({ actor: 1, createdAt: -1 });
managementAuditLogSchema.index({ universities: 1, createdAt: -1 });

module.exports = mongoose.model('ManagementAuditLog', managementAuditLogSchema);
