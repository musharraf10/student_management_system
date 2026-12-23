/**
 * Comprehensive Automated Verification Suite for:
 * 1. Multiple Managers & Organizational Hierarchy
 * 2. University-First Coach Assignment Validation
 * 3. Student 360° Performance Ranking Engine
 *
 * Imports actual backend modules (no mock logic duplication).
 */
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const User = require('../models/User');
const ManagementAuditLog = require('../models/ManagementAuditLog');
const RankingConfig = require('../models/student360/RankingConfig');
const RankingSnapshot = require('../models/student360/RankingSnapshot');

const {
  MANAGER_PERMISSION_KEYS,
  pickManagerPermissions,
  hasUserPermission,
  hasManagerPermission,
  checkManagerPermission,
} = require('../middleware/permissionMiddleware');

const {
  isManager,
  isAdminOrManager,
  hasUniversityAccess,
  hasSectionAccess,
  hasStudentAccess,
  applyCoachScope,
} = require('../middleware/tenantMiddleware');

const {
  dedupeIds,
  validateAssignmentScopePure,
} = require('../services/assignmentValidationService');

const {
  calculateStudentRankingScore,
  assignRanks,
} = require('../services/student360/rankingService');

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
  console.log('=== MANAGERS + COACH ASSIGNMENT + STUDENT RANKING TEST SUITE ===\n');

  const uniA = new mongoose.Types.ObjectId().toString();
  const uniB = new mongoose.Types.ObjectId().toString();
  const uniC = new mongoose.Types.ObjectId().toString();
  const secA1 = new mongoose.Types.ObjectId().toString();
  const secA2 = new mongoose.Types.ObjectId().toString();
  const secB1 = new mongoose.Types.ObjectId().toString();
  const secC1 = new mongoose.Types.ObjectId().toString();

  const superAdmin = { role: 'super_admin', assignedUniversities: [], assignedSections: [] };

  // Manager 1: assigned Uni A & Uni B (university-wide, empty assignedSections)
  const manager1 = {
    role: 'manager',
    assignedUniversities: [uniA, uniB],
    assignedSections: [],
    managerPermissions: pickManagerPermissions({
      manageCoaches: true,
      assignCoachSections: true,
      viewRankings: true,
      exportReports: true,
    }),
    permissions: {},
  };

  // Manager 2: assigned Uni C, narrowed to Sec C1 only (also shares Uni B read/manage test)
  const manager2Narrowed = {
    role: 'manager',
    assignedUniversities: [uniB, uniC],
    assignedSections: [secB1, secC1],
    managerPermissions: pickManagerPermissions({
      viewRankings: true,
    }),
    permissions: {},
  };

  const coach = {
    role: 'coach',
    assignedUniversities: [uniA],
    assignedSections: [secA1],
    permissions: { viewStudent360: true },
    managerPermissions: { manageCoaches: true }, // Must still be denied for coach!
  };

  // --- 1. HIERARCHY & MULTI-MANAGER ISOLATION ---
  await run('User schema supports super_admin, manager, coach and archived status', () => {
    const m = new User({
      name: 'Manager One',
      email: 'm1@university.edu',
      password: 'password123',
      role: 'manager',
      status: 'active',
      assignedUniversities: [uniA, uniB],
    });
    assert.equal(m.validateSync(), undefined);
    assert.equal(m.role, 'manager');
    assert.equal(m.managerPermissions.manageCoaches, false);

    m.status = 'archived';
    assert.equal(m.validateSync(), undefined);
  });

  await run('Role helpers distinguish super_admin, manager, and coach', () => {
    assert.equal(isManager(manager1), true);
    assert.equal(isManager(superAdmin), false);
    assert.equal(isManager(coach), false);
    assert.equal(isAdminOrManager(superAdmin), true);
    assert.equal(isAdminOrManager(manager1), true);
    assert.equal(isAdminOrManager(coach), false);
  });

  await run('Manager 1 accesses assigned Uni A & B (all sections) and is DENIED Uni C', () => {
    assert.equal(hasUniversityAccess(manager1, uniA), true);
    assert.equal(hasUniversityAccess(manager1, uniB), true);
    assert.equal(hasUniversityAccess(manager1, uniC), false);

    assert.equal(hasSectionAccess(manager1, secA1, uniA), true);
    assert.equal(hasSectionAccess(manager1, secA2, uniA), true);
    assert.equal(hasSectionAccess(manager1, secC1, uniC), false);

    assert.equal(hasStudentAccess(manager1, { university: uniA, section: secA2 }), true);
    assert.equal(hasStudentAccess(manager1, { university: uniC, section: secC1 }), false);
  });

  await run('Shared university management works: both Manager 1 and Manager 2 access Uni B', () => {
    assert.equal(hasUniversityAccess(manager1, uniB), true);
    assert.equal(hasUniversityAccess(manager2Narrowed, uniB), true);
    assert.equal(hasStudentAccess(manager1, { university: uniB, section: secB1 }), true);
    assert.equal(hasStudentAccess(manager2Narrowed, { university: uniB, section: secB1 }), true);
    // Narrowed Manager 2 denied Uni A
    assert.equal(hasStudentAccess(manager2Narrowed, { university: uniA, section: secA1 }), false);
    // Narrowed Manager 2 denied unassigned section in Uni A/B
    assert.equal(hasStudentAccess(manager2Narrowed, { university: uniB, section: secA2 }), false);
  });

  await run('applyCoachScope respects university-wide Manager vs narrowed Manager vs Coach', () => {
    const q1 = applyCoachScope(manager1, {});
    assert.deepEqual(q1.university, { $in: [uniA, uniB] });
    assert.equal(q1.section, undefined); // University-wide manager

    assert.throws(() => applyCoachScope(manager1, {}, { universityParam: uniC }));

    const q2 = applyCoachScope(manager2Narrowed, {});
    assert.deepEqual(q2.university, { $in: [uniB, uniC] });
    assert.deepEqual(q2.section, { $in: [secB1, secC1] });
  });

  await run('Manager permissions map correctly and NEVER grant manager privileges to Coach', () => {
    assert.equal(MANAGER_PERMISSION_KEYS.length, 8);
    assert.equal(hasManagerPermission(superAdmin, 'manageCoaches'), true);
    assert.equal(hasManagerPermission(manager1, 'manageCoaches'), true);
    assert.equal(hasManagerPermission(manager1, 'viewBehavioralConcerns'), false);
    assert.equal(hasManagerPermission(coach, 'manageCoaches'), false); // Coach denied even if forged!
    assert.equal(hasUserPermission(manager1, 'viewStudent360'), true); // Mapped from viewRankings
    assert.equal(hasUserPermission(manager1, 'exportStudent360Reports'), true); // Mapped from exportReports

    let called = false;
    checkManagerPermission('manageCoaches')({ user: manager1 }, { status: () => {} }, () => { called = true; });
    assert.equal(called, true);

    assert.throws(() =>
      checkManagerPermission('manageCoaches')({ user: coach }, { status: () => {} }, () => {})
    );
  });

  // --- 2. CASCADING UNIVERSITY & SECTION ASSIGNMENT VALIDATION ---
  const uniDocs = [
    { _id: uniA, name: 'University A', code: 'UNIA', status: 'active' },
    { _id: uniB, name: 'University B', code: 'UNIB', status: 'active' },
    { _id: uniC, name: 'University C', code: 'UNIC', status: 'inactive' },
  ];
  const secDocs = [
    { _id: secA1, name: 'CSE-A', university: uniA },
    { _id: secA2, name: 'CSE-B', university: uniA },
    { _id: secB1, name: 'ECE-A', university: uniB },
    { _id: secC1, name: 'IT-A', university: uniC },
  ];

  await run('dedupeIds removes duplicate university/section IDs cleanly', () => {
    assert.deepEqual(dedupeIds([uniA, uniA, uniB, '']), [uniA, uniB]);
  });

  await run('Rejects assigning inactive university', () => {
    const res = validateAssignmentScopePure({
      actor: superAdmin,
      universityIds: [uniC],
      universityDocs: uniDocs,
      sectionDocs: [],
      requireActiveUniversities: true,
    });
    assert.equal(res.valid, false);
    assert.equal(res.status, 400);
  });

  await run('Rejects section that does not belong to selected university', () => {
    const res = validateAssignmentScopePure({
      actor: superAdmin,
      universityIds: [uniA],
      universityDocs: uniDocs,
      sectionDocs: [secDocs[0], secDocs[2]], // secB1 belongs to uniB, NOT uniA!
    });
    assert.equal(res.valid, false);
    assert.equal(res.status, 400);
  });

  await run('Blocks Manager from assigning universities outside their scope', () => {
    const res = validateAssignmentScopePure({
      actor: manager1,
      universityIds: [uniA, uniC],
      universityDocs: [{ ...uniDocs[0] }, { ...uniDocs[2], status: 'active' }],
      sectionDocs: [secDocs[0], secDocs[3]],
    });
    assert.equal(res.valid, false);
    assert.equal(res.status, 403);
  });

  await run('Allows Manager to assign multiple valid sections across authorized universities', () => {
    const res = validateAssignmentScopePure({
      actor: manager1,
      universityIds: [uniA, uniB, uniA],
      universityDocs: uniDocs,
      sectionDocs: [secDocs[0], secDocs[1], secDocs[2], secDocs[0]],
    });
    assert.equal(res.valid, true);
    assert.deepEqual(res.universityIds, [uniA, uniB]);
    assert.deepEqual(res.sectionIds, [secA1, secA2, secB1]);
  });

  await run('Blocks narrowed Manager from assigning unauthorized section inside shared university', () => {
    const res = validateAssignmentScopePure({
      actor: manager2Narrowed,
      universityIds: [uniB],
      universityDocs: uniDocs,
      sectionDocs: [secDocs[0]], // secA1 belongs to uniA
    });
    assert.equal(res.valid, false);
  });

  // --- 3. STUDENT PERFORMANCE RANKING ENGINE ---
  await run('RankingConfig validates weights must total exactly 100%', async () => {
    assert.equal(RankingConfig.validateWeightsTotal(RankingConfig.DEFAULT_WEIGHTS).valid, true);
    assert.equal(
      RankingConfig.validateWeightsTotal({
        technicalSkills: 30,
        academicPerformance: 20,
        assessments: 20,
        careerReadiness: 15,
        projectsAndAchievements: 10,
        learningProgress: 10,
      }).valid,
      false
    );
    const badCfg = new RankingConfig({
      weights: {
        technicalSkills: 10,
        academicPerformance: 10,
        assessments: 10,
        careerReadiness: 10,
        projectsAndAchievements: 10,
        learningProgress: 10,
      },
    });
    let errCaught = null;
    try {
      await badCfg.validate();
    } catch (e) {
      errCaught = e;
    }
    assert.ok(errCaught && errCaught.errors && errCaught.errors.weights);
  });

  await run('Complete student receives transparent normalized score with deduplicated assessments', () => {
    const assessId = new mongoose.Types.ObjectId().toString();
    const res = calculateStudentRankingScore({
      student: { _id: new mongoose.Types.ObjectId(), name: 'Aarav' },
      profile: {
        academics: { currentCgpa: 8.5 }, // 85
        projects: [{ title: 'Portal', status: 'deployed', verified: true }], // 27
        achievements: [{ title: 'Hackathon Winner', category: 'hackathon' }], // 15 => 42
        completionPercentage: 100,
      },
      skills: [
        { skillName: 'React', category: 'Frontend Development', proficiency: 4, isLatest: true, assessmentDate: new Date() },
        { skillName: 'React', category: 'Frontend Development', proficiency: 5, isLatest: true, assessmentDate: new Date(Date.now() + 1000) }, // latest wins = 5 (100)
      ],
      assessmentResults: [
        { assessment: assessId, percentage: 60, evaluationDate: new Date('2026-01-01') }, // duplicate older
        { assessment: assessId, percentage: 90, evaluationDate: new Date() }, // latest deduplicated = 90
      ],
      career: {
        overallReadinessScore: 4, // 80
        englishCommunication: 4,
        selfIntroduction: 4,
        presentationSkills: 4,
        groupDiscussion: 4,
      },
      evaluations: [
        { academicProgress: 4, technicalImprovement: 5, problemSolving: 4, learningConsistency: 5, evaluationDate: new Date() }, // avg 4.5 => 90
      ],
      config: { weights: RankingConfig.DEFAULT_WEIGHTS, minCoveragePercentage: 50, minAssessedCategories: 3 },
    });

    assert.equal(res.isRanked, true);
    assert.equal(res.rankStatus, 'ranked');
    assert.equal(res.categoryScores.technicalSkills, 100);
    assert.equal(res.categoryScores.academicPerformance, 85);
    assert.equal(res.categoryScores.assessments, 90);
    assert.equal(res.metadata.uniqueAssessmentsCount, 1); // deduplicated!
    assert.equal(res.categoryScores.careerReadiness, 80);
    assert.equal(res.categoryScores.projectsAndAchievements, 42);
    assert.equal(res.categoryScores.learningProgress, 90);
    assert.equal(res.categoryScores.communicationScore, 80);
    assert.equal(res.evidenceCoveragePercentage, 100);
    assert.equal(res.metadata.behavioralConcernsExcluded, true);
    // Expected weighted: 100*0.25 + 85*0.20 + 90*0.20 + 80*0.15 + 42*0.10 + 90*0.10 = 25+17+18+12+4.2+9 = 85.2
    assert.equal(res.overallScore, 85.2);
  });

  await run('Missing data is NEVER treated as zero and marks student as Insufficient assessment data', () => {
    const res = calculateStudentRankingScore({
      student: { _id: new mongoose.Types.ObjectId(), name: 'Diya' },
      skills: [{ skillName: 'Python', category: 'Programming Languages', proficiency: 4, isLatest: true }], // 80 (weight 25%)
      config: { weights: RankingConfig.DEFAULT_WEIGHTS, minCoveragePercentage: 50, minAssessedCategories: 3 },
    });

    assert.equal(res.isRanked, false);
    assert.equal(res.rankStatus, 'insufficient_data');
    assert.equal(res.statusLabel, 'Insufficient assessment data');
    assert.equal(res.overallScore, 80); // NOT dragged down to 20 by missing categories!
    assert.equal(res.evidenceCoveragePercentage, 25);
    assert.equal(res.assessedCategoriesCount, 1);
  });

  await run('assignRanks assigns ranks ONLY to eligible students and handles ties', () => {
    const rows = [
      { student: { name: 'B' }, university: uniA, section: secA1, isRanked: true, overallScore: 90, evidenceCoveragePercentage: 100, categoryScores: {} },
      { student: { name: 'A' }, university: uniA, section: secA1, isRanked: true, overallScore: 90, evidenceCoveragePercentage: 100, categoryScores: {} },
      { student: { name: 'C' }, university: uniB, section: secB1, isRanked: true, overallScore: 75, evidenceCoveragePercentage: 80, categoryScores: {} },
      { student: { name: 'D' }, university: uniA, section: secA1, isRanked: false, overallScore: 95, evidenceCoveragePercentage: 25, categoryScores: {} },
    ];
    const { ranked, unranked } = assignRanks(rows, 'global');
    assert.equal(ranked.length, 3);
    assert.equal(unranked.length, 1);
    assert.equal(ranked[0].rank, 1);
    assert.equal(ranked[1].rank, 1); // tie
    assert.equal(ranked[2].rank, 3);
    assert.equal(unranked[0].rank, null); // insufficient data stays unranked even with 95 in 1 category!
  });

  await run('ManagementAuditLog and RankingSnapshot schemas validate cleanly', () => {
    const log = new ManagementAuditLog({
      actor: new mongoose.Types.ObjectId(),
      actorRole: 'super_admin',
      targetEntity: 'ranking_config',
      action: 'ranking_config_update',
      newValue: { version: 2 },
    });
    assert.equal(log.validateSync(), undefined);

    const snap = new RankingSnapshot({
      periodLabel: '2026-12',
      student: new mongoose.Types.ObjectId(),
      university: new mongoose.Types.ObjectId(),
      section: new mongoose.Types.ObjectId(),
      isRanked: true,
      rankStatus: 'ranked',
      globalRank: 1,
      overallScore: 88.5,
      evidenceCoveragePercentage: 100,
    });
    assert.equal(snap.validateSync(), undefined);
  });

  await run('Express app.js loads cleanly with all new manager, coach assignment, and ranking routes', () => {
    const app = require('../app');
    assert.ok(typeof app === 'function');
  });

  console.log(`\n=== SUMMARY: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
