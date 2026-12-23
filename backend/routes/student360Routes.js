const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { superAdminOnly } = require('../middleware/roleMiddleware');
const { checkPermission, checkAnyPermission } = require('../middleware/permissionMiddleware');
const { requireStudentAccess } = require('../middleware/tenantMiddleware');
const ctrl = require('../controllers/student360/student360Controller');
const rankingCtrl = require('../controllers/student360/rankingController');

// All Student 360° endpoints require authentication
router.use(protect);

// Management Dashboard & Directory
router.get('/dashboard', checkAnyPermission('viewStudent360', 'manageShortlists'), ctrl.getStudent360Dashboard);
router.get('/dashboard/trends', checkAnyPermission('viewStudent360', 'manageShortlists'), ctrl.getStudent360Trends);
router.get('/students/directory', checkAnyPermission('viewStudent360', 'manageShortlists'), ctrl.getStudent360Directory);
router.get('/audit-logs', checkPermission('viewStudent360'), ctrl.getStudent360AuditLogs);

// Profile & Overview
router.get('/students/:studentId', checkPermission('viewStudent360'), requireStudentAccess('studentId'), ctrl.getStudent360Profile);
router.get('/students/:studentId/overview', checkPermission('viewStudent360'), requireStudentAccess('studentId'), ctrl.getStudent360Overview);
router.put('/students/:studentId/profile', checkPermission('editStudent360Profile'), requireStudentAccess('studentId'), ctrl.upsertStudent360Profile);

// Academics
router.get('/students/:studentId/academics', checkPermission('viewStudent360'), requireStudentAccess('studentId'), ctrl.getStudentAcademics);
router.post('/students/:studentId/academics', checkPermission('editStudent360Profile'), requireStudentAccess('studentId'), ctrl.addSemesterAcademicRecord);
router.put('/academics/:recordId', checkPermission('editStudent360Profile'), ctrl.updateSemesterAcademicRecord);

// Technical Skills
router.get('/students/:studentId/skills', checkPermission('viewStudent360'), requireStudentAccess('studentId'), ctrl.getStudentSkills);
router.post('/students/:studentId/skills', checkPermission('editStudent360Profile'), requireStudentAccess('studentId'), ctrl.addStudentSkill);
router.put('/skills/:skillId', checkPermission('editStudent360Profile'), ctrl.updateStudentSkill);
router.delete('/skills/:skillId', checkPermission('editStudent360Profile'), ctrl.deleteStudentSkill);

// Classroom Participation
router.get('/students/:studentId/participation', checkPermission('viewStudent360'), requireStudentAccess('studentId'), ctrl.getStudentParticipation);
router.post('/students/:studentId/participation', checkPermission('addStudent360Observations'), requireStudentAccess('studentId'), ctrl.addStudentParticipation);

// Behavioural Observations (append-only, visibility-restricted)
router.get('/students/:studentId/observations', checkPermission('viewStudent360'), requireStudentAccess('studentId'), ctrl.getStudentObservations);
router.post('/students/:studentId/observations', checkPermission('addStudent360Observations'), requireStudentAccess('studentId'), ctrl.addStudentObservation);
router.get('/observations/:observationId', checkPermission('viewStudent360'), ctrl.getObservationById);

// Assessments & Results
router.get('/assessments', checkAnyPermission('viewStudent360', 'manageAssessments'), ctrl.getAssessments);
router.post('/assessments', checkPermission('manageAssessments'), ctrl.createAssessment);
router.get('/assessments/:assessmentId', checkAnyPermission('viewStudent360', 'manageAssessments'), ctrl.getAssessmentById);
router.put('/assessments/:assessmentId', checkPermission('manageAssessments'), ctrl.updateAssessment);
router.post('/assessments/:assessmentId/results', checkPermission('manageAssessments'), ctrl.saveAssessmentResults);
router.get('/students/:studentId/assessments', checkPermission('viewStudent360'), requireStudentAccess('studentId'), ctrl.getStudentAssessmentResults);

// Career Readiness
router.get('/students/:studentId/career', checkPermission('viewStudent360'), requireStudentAccess('studentId'), ctrl.getStudentCareerReadiness);
router.put('/students/:studentId/career', checkPermission('editStudent360Profile'), requireStudentAccess('studentId'), ctrl.upsertStudentCareerReadiness);

// Mentor Evaluations (monthly immutable snapshots)
router.get('/students/:studentId/evaluations', checkPermission('viewStudent360'), requireStudentAccess('studentId'), ctrl.getStudentEvaluations);
router.post('/students/:studentId/evaluations', checkPermission('addStudent360Observations'), requireStudentAccess('studentId'), ctrl.addStudentEvaluation);

// CEO Meeting Shortlisting
router.get('/shortlists', checkPermission('manageShortlists'), ctrl.getShortlists);
router.post('/shortlists', checkPermission('manageShortlists'), ctrl.createShortlist);
router.get('/shortlists/:id', checkPermission('manageShortlists'), ctrl.getShortlistById);
router.put('/shortlists/:id', checkPermission('manageShortlists'), ctrl.updateShortlist);
router.post('/shortlists/:id/students', checkPermission('manageShortlists'), ctrl.addStudentToShortlist);
router.delete('/shortlists/:id/students/:studentId', checkPermission('manageShortlists'), ctrl.removeStudentFromShortlist);

// Reports & Exports
router.get('/reports/student/:studentId', checkPermission('exportStudent360Reports'), requireStudentAccess('studentId'), ctrl.exportStudent360Report);
router.get('/reports/shortlist/:id', checkPermission('exportStudent360Reports'), ctrl.exportShortlistExcel);
router.get('/reports/export', checkPermission('exportStudent360Reports'), ctrl.exportStudent360Cohort);

// Student Performance Ranking (static routes BEFORE :studentId)
router.get('/rankings/config', checkAnyPermission('viewRankings', 'viewStudent360', 'manageShortlists'), rankingCtrl.getRankingConfig);
router.put('/rankings/config', superAdminOnly, rankingCtrl.updateRankingConfig);
router.get('/rankings/history', checkAnyPermission('viewRankings', 'viewStudent360', 'manageShortlists'), rankingCtrl.getRankingHistory);
router.post('/rankings/snapshots', superAdminOnly, rankingCtrl.createRankingSnapshot);
router.get('/rankings', checkAnyPermission('viewRankings', 'viewStudent360', 'manageShortlists'), rankingCtrl.getStudentRankings);
router.get('/rankings/:studentId', checkAnyPermission('viewRankings', 'viewStudent360', 'manageShortlists'), rankingCtrl.getStudentRankingDetail);

module.exports = router;
