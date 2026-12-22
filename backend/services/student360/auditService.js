const Student360AuditLog = require('../../models/student360/Student360AuditLog');

/**
 * Record an immutable Student 360° audit entry.
 * Accepts optional req to attach basic non-PII metadata.
 */
const logStudent360Audit = async ({
  actor,
  student = null,
  university = null,
  section = null,
  entityType,
  entityId = null,
  action,
  changedFields = [],
  previousValue = null,
  newValue = null,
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

    await Student360AuditLog.create({
      actor,
      student,
      university,
      section,
      entityType,
      entityId,
      action,
      changedFields,
      previousValue,
      newValue,
      metadata,
    });
  } catch (err) {
    // Never fail the primary business write because audit metadata failed,
    // but log loudly for monitoring.
    console.error('Student360AuditLog write error:', err.message);
  }
};

module.exports = {
  logStudent360Audit,
};
