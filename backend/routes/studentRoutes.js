const express = require('express');
const multer = require('multer');
const router = express.Router();
const {
  getStudents,
  getStudentById,
  createStudent,
  updateStudent,
  transferStudent,
  deactivateStudent,
  restoreStudent,
  importStudentsExcel,
  previewStudentsExcel,
  exportStudentsExcel,
} = require('../controllers/studentController');
const { protect } = require('../middleware/authMiddleware');
const { superAdminOnly } = require('../middleware/roleMiddleware');
const { checkPermission } = require('../middleware/permissionMiddleware');

// Configure multer memory storage for secure in-memory Excel file handling
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    const nameOk = /\.(xlsx|xls)$/i.test(file.originalname || '');
    const mimeOk =
      file.mimetype.includes('spreadsheetml') ||
      file.mimetype.includes('excel') ||
      file.mimetype === 'application/octet-stream';
    if (nameOk || mimeOk) {
      cb(null, true);
    } else {
      cb(new Error('Only Excel (.xlsx, .xls) files are accepted'), false);
    }
  },
});

router
  .route('/')
  .get(protect, getStudents)
  .post(protect, checkPermission('addStudents'), createStudent);

router.get('/export-excel', protect, checkPermission('exportReports'), exportStudentsExcel);
router.post('/preview-excel', protect, checkPermission('addStudents'), upload.single('file'), previewStudentsExcel);
router.post('/import-excel', protect, checkPermission('addStudents'), upload.single('file'), importStudentsExcel);

router
  .route('/:id')
  .get(protect, getStudentById)
  .put(protect, checkPermission('editStudents'), updateStudent);
router.patch('/:id/transfer', protect, superAdminOnly, transferStudent);
router.patch('/:id/deactivate', protect, checkPermission('deleteStudents'), deactivateStudent);
router.patch('/:id/restore', protect, checkPermission('deleteStudents'), restoreStudent);

module.exports = router;
