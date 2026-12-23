const ManagementAuditLog = require('../models/ManagementAuditLog');

/**
 * Record an immutable audit log entry for manager, coach assignment,
 * or ranking configuration changes.
 */
const logManagementAudit = async ({
  actor,
  actorRole = 'super_admin',
  targetUser = null,
  targetEntity,
  targetId = null,
  action,
  universities = [],
  sections = [],
  previousValue = null,
  newValue = null,
  reason = '',
  req = null,
}) => {
  try {
    const metadata = req
      ? {
          method: req.method,
          path: req.originalUrl,
          userAgent: String(req.headers['user-agent'] || '').slice(0, 200),
        }
      : null;

    await ManagementAuditLog.create({
      actor,
      actorRole,
      targetUser,
      targetEntity,
      targetId: targetId || targetUser,
      action,
      universities,
      sections,
      previousValue,
      newValue,
      reason,
      metadata,
    });
  } catch (err) {
    console.error('ManagementAuditLog write error:', err.message);
  }
};

module.exports = {
  logManagementAudit,
};
