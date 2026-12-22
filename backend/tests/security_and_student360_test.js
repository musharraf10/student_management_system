/**
 * Automated Verification Suite for Phase 0 Security Hardening & Student 360° System.
 * Imports actual backend modules (no copied mock logic).
 */
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const {
  escapeRegex,
  buildSafeSearchRegex,
  sanitizeExcelCell,
  getPagination,
  isSafeHttpUrl,
  isXlsxBuffer,
} = require('../utils/security');

const {
  hasUniversityAccess,
  hasSectionAccess,
  hasStudentAccess,
  applyCoachScope,
} = require('../middleware/tenantMiddleware');

const {
  ALL_PERMISSION_KEYS,
  pickPermissions,
  checkPermission,
  checkAnyPermission,
} = require('../middleware/permissionMiddleware');

const { computeStudentStats } = require('../utils/attendanceCalculator');
const { computeProfileCompletion } = require('../services/student360/snapshotService');
const { evaluateCriteriaMatch } = require('../controllers/student360/student360Controller');

// Load models to verify schema definitions & validators
const User = require('../models/User');
const StudentProfile = require('../models/student360/StudentProfile');
const BehavioralObservation = require('../models/student360/BehavioralObservation');
const AssessmentResult = require('../models/student360/AssessmentResult');
const CareerReadiness = require('../models/student360/CareerReadiness');
const MentorEvaluation = require('../models/student360/MentorEvaluation');
const StudentSkill = require('../models/student360/StudentSkill');

let passed = 0;
let failed = 0;

async function run(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`✓ PASS: ${name}`);
  } catch (err) {
    failed++;
    console.error(`✗ FAIL: ${name} -> ${err.message}`);
  }
}

async function main() {
  console.log('=== PHASE 0 SECURITY & STUDENT 360° AUTOMATED TEST SUITE ===\n');

  const uniA = new mongoose.Types.ObjectId().toString();
  const uniB = new mongoose.Types.ObjectId().toString();
  const secA1 = new mongoose.Types.ObjectId().toString();
  const secA2 = new mongoose.Types.ObjectId().toString();
  const secB1 = new mongoose.Types.ObjectId().toString();

  const coachUser = {
    role: 'coach',
    assignedUniversities: [uniA],
    assignedSections: [secA1],
    permissions: {
      addStudents: true,
      editStudents: false,
      viewStudent360: true,
      viewBehavioralConcerns: false,
    },
  };

  const adminUser = { role: 'super_admin', assignedUniversities: [], assignedSections: [] };

  // --- 1. TENANT ISOLATION ---
  await run('Super Admin accesses any university, section, and student', () => {
    assert.equal(hasUniversityAccess(adminUser, uniB), true);
    assert.equal(hasSectionAccess(adminUser, secB1, uniB), true);
    assert.equal(hasStudentAccess(adminUser, { university: uniB, section: secB1 }), true);
  });

  await run('Coach allowed ONLY for assigned university AND section', () => {
    assert.equal(hasStudentAccess(coachUser, { university: uniA, section: secA1 }), true);
    // Same university, DIFFERENT section -> DENIED (prevents OR bug!)
    assert.equal(hasStudentAccess(coachUser, { university: uniA, section: secA2 }), false);
    // Different university -> DENIED
    assert.equal(hasStudentAccess(coachUser, { university: uniB, section: secB1 }), false);
    // Assigned section paired with wrong university -> DENIED
    assert.equal(hasStudentAccess(coachUser, { university: uniB, section: secA1 }), false);
  });

  await run('applyCoachScope blocks query param overwrite (fixes Excel export IDOR)', () => {
    assert.throws(() =>
      applyCoachScope(coachUser, {}, { universityParam: uniB })
    );
    assert.throws(() =>
      applyCoachScope(coachUser, {}, { sectionParam: secA2 })
    );
    const scoped = applyCoachScope(coachUser, {});
    assert.deepEqual(scoped.university, { $in: [uniA] });
    assert.deepEqual(scoped.section, { $in: [secA1] });
  });

  // --- 2. PERMISSIONS ---
  await run('pickPermissions includes deleteStudents and all 7 Student 360° flags', () => {
    const picked = pickPermissions({ deleteStudents: true, viewStudent360: true });
    assert.equal(ALL_PERMISSION_KEYS.length, 12);
    assert.equal(picked.deleteStudents, true);
    assert.equal(picked.viewStudent360, true);
    assert.equal(picked.viewBehavioralConcerns, false);
    assert.equal(picked.manageShortlists, false);
  });

  await run('checkPermission enforces coach permissions and bypasses for super_admin', () => {
    let nextCalled = false;
    checkPermission('addStudents')({ user: coachUser }, { status() {} }, () => { nextCalled = true; });
    assert.equal(nextCalled, true);

    assert.throws(() =>
      checkPermission('editStudents')({ user: coachUser }, { status() {} }, () => {})
    );

    let adminNext = false;
    checkPermission('viewBehavioralConcerns')({ user: adminUser }, { status() {} }, () => { adminNext = true; });
    assert.equal(adminNext, true);
  });

  await run('checkAnyPermission allows when at least one matches', () => {
    let called = false;
    checkAnyPermission('manageShortlists', 'viewStudent360')({ user: coachUser }, { status() {} }, () => { called = true; });
    assert.equal(called, true);
    assert.throws(() =>
      checkAnyPermission('manageShortlists', 'manageAssessments')({ user: coachUser }, { status() {} }, () => {})
    );
  });

  // --- 3. SECURITY UTILITIES ---
  await run('escapeRegex and buildSafeSearchRegex neutralize regex injection', () => {
    assert.equal(escapeRegex('a+b(c)?.*'), 'a\\+b\\(c\\)\\?\\.\\*');
    const rx = buildSafeSearchRegex('Rohan (CSE)');
    assert.equal(rx.test('Rohan (CSE)'), true);
    assert.equal(rx.test('Rohan CSE'), false);
    assert.equal(buildSafeSearchRegex('   '), null);
  });

  await run('sanitizeExcelCell prevents spreadsheet formula injection', () => {
    assert.equal(sanitizeExcelCell('=CMD("calc")'), "'=CMD(\"calc\")");
    assert.equal(sanitizeExcelCell('+1+1'), "'+1+1");
    assert.equal(sanitizeExcelCell('@SUM(A1)'), "'@SUM(A1)");
    assert.equal(sanitizeExcelCell('Normal Name'), 'Normal Name');
    assert.equal(sanitizeExcelCell(95.5), 95.5);
  });

  await run('isSafeHttpUrl rejects javascript: and accepts http/https', () => {
    assert.equal(isSafeHttpUrl('https://github.com/user'), true);
    assert.equal(isSafeHttpUrl('http://example.com'), true);
    assert.equal(isSafeHttpUrl(''), true);
    assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
    assert.equal(isSafeHttpUrl('data:text/html,<h1>x</h1>'), false);
  });

  await run('isXlsxBuffer validates ZIP PK magic bytes', () => {
    assert.equal(isXlsxBuffer(Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00])), true);
    assert.equal(isXlsxBuffer(Buffer.from('not an excel file')), false);
  });

  await run('getPagination clamps safely', () => {
    const p = getPagination({ page: '-5', limit: '9999' }, 20, 100);
    assert.equal(p.page, 1);
    assert.equal(p.limit, 100);
    assert.equal(p.skip, 0);
  });

  // --- 4. UNIFIED ATTENDANCE CALCULATOR ---
  await run('computeStudentStats honors attendanceStartDate and treats unmarked working day as absent', () => {
    const student = { attendanceStartDate: new Date('2026-10-10T00:00:00.000Z') };
    const days = [
      { _id: 'd1', date: new Date('2026-10-05T00:00:00.000Z'), dayType: 'working_day' }, // pre-enrollment -> excluded
      { _id: 'd2', date: new Date('2026-10-11T00:00:00.000Z'), dayType: 'sunday' }, // excluded from working days
      { _id: 'd3', date: new Date('2026-10-12T00:00:00.000Z'), dayType: 'working_day' }, // present
      { _id: 'd4', date: new Date('2026-10-13T00:00:00.000Z'), dayType: 'online_class' }, // late (counts in attended)
      { _id: 'd5', date: new Date('2026-10-14T00:00:00.000Z'), dayType: 'holiday' }, // excluded
      { _id: 'd6', date: new Date('2026-10-15T00:00:00.000Z'), dayType: 'working_day' }, // unmarked -> absent
    ];
    const records = [
      { attendanceDay: 'd3', date: new Date('2026-10-12T00:00:00.000Z'), status: 'present' },
      { attendanceDay: 'd4', date: new Date('2026-10-13T00:00:00.000Z'), status: 'late' },
    ];
    const stats = computeStudentStats({ student, attendanceDays: days, records });
    assert.equal(stats.workingDays, 3);
    assert.equal(stats.presentDays, 1);
    assert.equal(stats.lateDays, 1);
    assert.equal(stats.absentDays, 1);
    assert.equal(stats.sundays, 1);
    assert.equal(stats.holidays, 1);
    assert.equal(stats.percentage, 66.67);
  });

  // --- 5. PROFILE COMPLETION ---
  await run('computeProfileCompletion ignores empty placeholders', () => {
    const empty = computeProfileCompletion({
      profile: { branch: '   ', yearOfStudy: null, personalEmail: '', projects: [{ title: '  ' }] },
      skillCount: 0,
    });
    assert.equal(empty.completionPercentage, 0);
    assert.equal(empty.incompleteSections.length, 8);

    const partial = computeProfileCompletion({
      profile: {
        branch: 'CSE',
        yearOfStudy: 3,
        personalEmail: 'test@example.edu',
        academics: { currentCgpa: 8.6 },
        projects: [{ title: 'Portfolio App' }],
      },
      skillCount: 3,
      assessmentCount: 2,
    });
    // 5 of 8 sections completed (personal, academics, skills, learning_progress, projects) = 63%
    assert.equal(partial.completionPercentage, 63);
    assert.equal(partial.completedSections.length, 5);
  });

  // --- 6. CEO SHORTLIST TRANSPARENT MATCHING ---
  await run('evaluateCriteriaMatch reports matches and missing data without penalizing incomplete profiles', () => {
    const snap = {
      skillNames: ['python', 'react'],
      skillCount: 2,
      avgAssessmentPercentage: 82,
      currentCgpa: null,
      attendancePercentage: 90,
      readinessTier: 'almost_ready',
    };
    const match = evaluateCriteriaMatch(snap, {
      requiredSkills: ['Python', 'Docker'],
      minAssessmentScore: 75,
      minCgpa: 7.5,
      minAttendancePct: 80,
      minReadinessTier: 'almost_ready',
    });
    assert.equal(match.matchReasons.length, 4);
    assert.ok(match.missingData.some((m) => m.includes('CGPA')));
  });

  // --- 7. MONGOOSE SCHEMA VALIDATION ---
  await run('User schema defaults all new Student 360° permissions to false and supports 4+ char TLDs', () => {
    const u = new User({
      name: 'Coach Test',
      email: 'coach@campus.university',
      password: 'password123',
      role: 'coach',
    });
    assert.equal(u.validateSync(), undefined);
    assert.equal(u.permissions.viewStudent360, false);
    assert.equal(u.permissions.viewBehavioralConcerns, false);
    assert.equal(u.permissions.deleteStudents, false);
  });

  await run('BehavioralObservation requires supporting evidence', () => {
    const obs = new BehavioralObservation({
      student: new mongoose.Types.ObjectId(),
      university: new mongoose.Types.ObjectId(),
      section: new mongoose.Types.ObjectId(),
      category: 'Teamwork',
      observation: 'Helped peers debug code',
      observer: new mongoose.Types.ObjectId(),
    });
    const err = obs.validateSync();
    assert.ok(err && err.errors.evidence);
  });

  await run('StudentProfile rejects unsafe javascript: URLs', () => {
    const prof = new StudentProfile({
      student: new mongoose.Types.ObjectId(),
      university: new mongoose.Types.ObjectId(),
      section: new mongoose.Types.ObjectId(),
      githubUrl: 'javascript:alert(1)',
    });
    const err = prof.validateSync();
    assert.ok(err && err.errors.githubUrl);
  });

  await run('StudentSkill rejects proficiency outside 1-5', () => {
    const sk = new StudentSkill({
      student: new mongoose.Types.ObjectId(),
      university: new mongoose.Types.ObjectId(),
      section: new mongoose.Types.ObjectId(),
      skillName: 'Node.js',
      category: 'Backend Development',
      proficiency: 7,
      assessedBy: new mongoose.Types.ObjectId(),
    });
    assert.ok(sk.validateSync()?.errors?.proficiency);
  });

  await run('AssessmentResult, CareerReadiness, MentorEvaluation schemas load cleanly', () => {
    const ar = new AssessmentResult({
      assessment: new mongoose.Types.ObjectId(),
      student: new mongoose.Types.ObjectId(),
      university: new mongoose.Types.ObjectId(),
      section: new mongoose.Types.ObjectId(),
      score: 85,
      maxScore: 100,
      evaluator: new mongoose.Types.ObjectId(),
    });
    assert.equal(ar.validateSync(), undefined);

    const cr = new CareerReadiness({
      student: new mongoose.Types.ObjectId(),
      university: new mongoose.Types.ObjectId(),
      section: new mongoose.Types.ObjectId(),
      englishCommunication: 4,
      resumeReadiness: 5,
    });
    assert.equal(cr.validateSync(), undefined);

    const ev = new MentorEvaluation({
      student: new mongoose.Types.ObjectId(),
      university: new mongoose.Types.ObjectId(),
      section: new mongoose.Types.ObjectId(),
      periodLabel: '2026-12',
      academicProgress: 4,
      technicalImprovement: 5,
      classroomInteraction: 4,
      communication: 4,
      problemSolving: 4,
      learningConsistency: 5,
      careerReadiness: 4,
      evaluator: new mongoose.Types.ObjectId(),
    });
    assert.equal(ev.validateSync(), undefined);
  });

  // --- 8. EXPRESS APP MOUNT CHECK ---
  await run('Express app.js loads and mounts all routes without error', () => {
    const app = require('../app');
    assert.equal(typeof app, 'function');
  });

  console.log(`\n=== SUMMARY: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
