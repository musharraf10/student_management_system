const express = require('express');
const router = express.Router();
const {
  getManagers,
  getManagerById,
  createManager,
  updateManager,
  updateManagerStatus,
  archiveManager,
  getManagerAssignments,
  updateManagerAssignments,
  getManagementAuditLogs,
} = require('../controllers/managerController');
const { protect } = require('../middleware/authMiddleware');
const { superAdminOnly } = require('../middleware/roleMiddleware');

// All manager administration routes are strictly Super Admin only
router.use(protect, superAdminOnly);

router.get('/audit-logs', getManagementAuditLogs);

router.route('/').get(getManagers).post(createManager);

router
  .route('/:id')
  .get(getManagerById)
  .put(updateManager)
  .delete(archiveManager);

router.patch('/:id/status', updateManagerStatus);
router.route('/:id/assignments').get(getManagerAssignments).put(updateManagerAssignments);

module.exports = router;
