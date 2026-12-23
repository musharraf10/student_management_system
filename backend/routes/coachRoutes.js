const express = require('express');
const router = express.Router();
const {
  getCoaches,
  getCoachById,
  createCoach,
  updateCoach,
  getCoachAssignments,
  updateCoachAssignments,
  updateCoachPermissions,
} = require('../controllers/coachController');
const { protect } = require('../middleware/authMiddleware');
const { superAdminOnly, adminOrManager } = require('../middleware/roleMiddleware');

router
  .route('/')
  .get(protect, adminOrManager, getCoaches)
  .post(protect, adminOrManager, createCoach);

router
  .route('/:id')
  .get(protect, adminOrManager, getCoachById)
  .put(protect, adminOrManager, updateCoach);

router
  .route('/:id/assignments')
  .get(protect, adminOrManager, getCoachAssignments)
  .put(protect, adminOrManager, updateCoachAssignments);

router.patch('/:id/permissions', protect, superAdminOnly, updateCoachPermissions);

module.exports = router;
