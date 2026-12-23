const dashboardService = require('../services/dashboardService');
const asyncHandler = require('../utils/asyncHandler');
const { isSuperAdmin, isManager, hasUniversityAccess } = require('../middleware/tenantMiddleware');

/**
 * @desc    Get dashboard metrics (Role-aware for Super Admin, Manager, or Success Coach)
 * @route   GET /api/dashboard/stats
 * @access  Private
 */
const getDashboardStats = asyncHandler(async (req, res) => {
  let data;

  if (isSuperAdmin(req.user)) {
    data = await dashboardService.getSuperAdminMetrics(req.query);
  } else if (isManager(req.user)) {
    data = await dashboardService.getManagerMetrics(req.user, req.query);
  } else {
    data = await dashboardService.getCoachMetrics(req.user, req.query);
  }

  res.status(200).json({
    success: true,
    role: req.user.role,
    data,
  });
});

/**
 * @desc    Get detailed university-specific dashboard metrics
 * @route   GET /api/dashboard/university/:id
 * @access  Private (Super Admin OR assigned Manager / Coach)
 */
const getUniversityDashboard = asyncHandler(async (req, res) => {
  // Data isolation for Manager and Coach
  if (!isSuperAdmin(req.user) && !hasUniversityAccess(req.user, req.params.id)) {
    res.status(403);
    throw new Error('Access denied: You are not assigned to this university');
  }

  const data = await dashboardService.getUniversityDetailDashboard(
    req.params.id,
    req.query,
    req.user
  );

  res.status(200).json({
    success: true,
    data,
  });
});

module.exports = {
  getDashboardStats,
  getUniversityDashboard,
};
