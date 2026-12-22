const ExcelJS = require('exceljs');
const StudentProfile = require('../../models/student360/StudentProfile');
const StudentSkill = require('../../models/student360/StudentSkill');
const BehavioralObservation = require('../../models/student360/BehavioralObservation');
const ParticipationLog = require('../../models/student360/ParticipationLog');
const AssessmentResult = require('../../models/student360/AssessmentResult');
const CareerReadiness = require('../../models/student360/CareerReadiness');
const MentorEvaluation = require('../../models/student360/MentorEvaluation');
const Student360Snapshot = require('../../models/student360/Student360Snapshot');
const { sanitizeExcelCell } = require('../../utils/security');

const styleBanner = (sheet, rowNum, colCount, text, bg = 'FF1E3A8A') => {
  sheet.mergeCells(rowNum, 1, rowNum, colCount);
  const cell = sheet.getCell(rowNum, 1);
  cell.value = sanitizeExcelCell(text);
  cell.font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
  cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(rowNum).height = 26;
};

const styleTableHeader = (row, count) => {
  for (let c = 1; c <= count; c++) {
    const cell = row.getCell(c);
    cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  }
  row.height = 22;
};

/**
 * Generate a multi-sheet Student 360° Excel dossier.
 * Privacy rule: omits parent/student phone numbers unless includeContacts=true,
 * and omits management_only/concern observations unless canViewConcerns=true.
 */
const generateStudentDossierExcel = async ({
  student,
  canViewConcerns = false,
  includeContacts = false,
  res,
}) => {
  const obsFilter = { student: student._id, isSuperseded: false };
  if (!canViewConcerns) {
    obsFilter.visibility = 'assigned_staff';
    obsFilter.sentiment = { $ne: 'concern' };
  }

  const [profile, skills, observations, participation, results, career, evaluations, snapshot] =
    await Promise.all([
      StudentProfile.findOne({ student: student._id }).lean(),
      StudentSkill.find({ student: student._id, isLatest: true }).sort({ category: 1, proficiency: -1 }).lean(),
      BehavioralObservation.find(obsFilter).populate('observer', 'name').sort({ observedDate: -1 }).lean(),
      ParticipationLog.find({ student: student._id }).populate('recordedBy', 'name').sort({ date: -1 }).lean(),
      AssessmentResult.find({ student: student._id })
        .populate('assessment', 'title type subject conductedDate maxScore')
        .sort({ evaluationDate: -1 })
        .lean(),
      CareerReadiness.findOne({ student: student._id }).lean(),
      MentorEvaluation.find({ student: student._id }).populate('evaluator', 'name').sort({ evaluationDate: -1 }).lean(),
      Student360Snapshot.findOne({ student: student._id }).lean(),
    ]);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Student 360° Management Portal';

  // Sheet 1: Overview
  const overview = workbook.addWorksheet('Overview');
  overview.columns = [
    { width: 28 },
    { width: 42 },
  ];
  styleBanner(overview, 1, 2, `Student 360° Profile Report — ${student.name} (${student.rollNumber})`);

  const kv = [
    ['Full Name', student.name],
    ['Roll Number', student.rollNumber],
    ['NIAT ID', student.niatId],
    ['University', student.university?.name || ''],
    ['Section', student.section?.name || ''],
    ['Academic Year', student.academicYear || ''],
    ['Branch', profile?.branch || 'Not specified'],
    ['Year of Study', profile?.yearOfStudy ?? 'Not specified'],
    ['Profile Completion', `${snapshot?.completionPercentage ?? 0}%`],
    ['Attendance %', snapshot?.attendancePercentage !== null && snapshot?.attendancePercentage !== undefined ? `${snapshot.attendancePercentage}%` : 'No data'],
    ['Current CGPA', profile?.academics?.currentCgpa ?? 'Not recorded'],
    ['Active Backlogs', profile?.academics?.activeBacklogs ?? 0],
    ['10th Percentage', profile?.academics?.tenthPercentage ?? 'Not recorded'],
    ['Inter/Diploma %', profile?.academics?.interOrDiplomaPercentage ?? 'Not recorded'],
    ['Average Assessment %', snapshot?.avgAssessmentPercentage !== null && snapshot?.avgAssessmentPercentage !== undefined ? `${snapshot.avgAssessmentPercentage}%` : 'Not assessed'],
    ['Average Skill Level', snapshot?.avgSkillProficiency !== null && snapshot?.avgSkillProficiency !== undefined ? `${snapshot.avgSkillProficiency} / 5` : 'Not assessed'],
    ['Career Readiness Tier', career?.readinessTier || 'not_assessed'],
    ['Placement Status', career?.placementStatus || 'preparing'],
    ['LinkedIn', profile?.linkedinUrl || ''],
    ['GitHub', profile?.githubUrl || ''],
  ];

  if (includeContacts) {
    kv.push(['Personal Email', profile?.personalEmail || '']);
    kv.push(['Student Phone', student.studentPhone || '']);
    kv.push(['Parent Name', student.parentName || '']);
    kv.push(['Parent Phone', student.parentPhone || '']);
  }

  kv.forEach(([k, v], i) => {
    const r = overview.getRow(3 + i);
    r.getCell(1).value = sanitizeExcelCell(k);
    r.getCell(1).font = { bold: true };
    r.getCell(2).value = sanitizeExcelCell(v);
  });

  // Sheet 2: Technical Skills
  const skillSheet = workbook.addWorksheet('Technical Skills');
  skillSheet.columns = [
    { width: 24 },
    { width: 24 },
    { width: 14 },
    { width: 36 },
    { width: 28 },
    { width: 16 },
  ];
  const sh = skillSheet.getRow(1);
  sh.values = ['Skill Name', 'Category', 'Level (1-5)', 'Evidence', 'Reference URL', 'Assessed Date'];
  styleTableHeader(sh, 6);
  skills.forEach((sk) => {
    skillSheet.addRow([
      sanitizeExcelCell(sk.skillName),
      sanitizeExcelCell(sk.category),
      sk.proficiency,
      sanitizeExcelCell(sk.evidence),
      sanitizeExcelCell(sk.referenceUrl),
      sk.assessmentDate ? new Date(sk.assessmentDate).toISOString().split('T')[0] : '',
    ]);
  });

  // Sheet 3: Assessments
  const assessSheet = workbook.addWorksheet('Assessments');
  assessSheet.columns = [
    { width: 28 },
    { width: 20 },
    { width: 12 },
    { width: 12 },
    { width: 12 },
    { width: 10 },
    { width: 16 },
    { width: 32 },
  ];
  const ah = assessSheet.getRow(1);
  ah.values = ['Assessment', 'Type', 'Score', 'Max', 'Percent', 'Grade', 'Date', 'Remarks'];
  styleTableHeader(ah, 8);
  results.forEach((r) => {
    assessSheet.addRow([
      sanitizeExcelCell(r.assessment?.title || 'Assessment'),
      sanitizeExcelCell(r.assessment?.type || ''),
      r.score,
      r.maxScore,
      `${r.percentage}%`,
      sanitizeExcelCell(r.grade),
      r.evaluationDate ? new Date(r.evaluationDate).toISOString().split('T')[0] : '',
      sanitizeExcelCell(r.remarks),
    ]);
  });

  // Sheet 4: Observations & Participation
  const obsSheet = workbook.addWorksheet('Observations');
  obsSheet.columns = [
    { width: 14 },
    { width: 22 },
    { width: 12 },
    { width: 36 },
    { width: 36 },
    { width: 20 },
  ];
  const oh = obsSheet.getRow(1);
  oh.values = ['Date', 'Category', 'Sentiment', 'Observation', 'Evidence', 'Observer'];
  styleTableHeader(oh, 6);
  observations.forEach((o) => {
    obsSheet.addRow([
      o.observedDate ? new Date(o.observedDate).toISOString().split('T')[0] : '',
      sanitizeExcelCell(o.category),
      sanitizeExcelCell(o.sentiment),
      sanitizeExcelCell(o.observation),
      sanitizeExcelCell(o.evidence),
      sanitizeExcelCell(o.observer?.name || ''),
    ]);
  });

  // Sheet 5: Participation
  const partSheet = workbook.addWorksheet('Participation');
  partSheet.columns = [
    { width: 14 },
    { width: 28 },
    { width: 18 },
    { width: 12 },
    { width: 32 },
    { width: 20 },
  ];
  const ph = partSheet.getRow(1);
  ph.values = ['Date', 'Session Topic', 'Type', 'Rating (1-5)', 'Observation', 'Recorded By'];
  styleTableHeader(ph, 6);
  participation.forEach((p) => {
    partSheet.addRow([
      p.date ? new Date(p.date).toISOString().split('T')[0] : '',
      sanitizeExcelCell(p.sessionTopic),
      sanitizeExcelCell(p.participationType),
      p.rating,
      sanitizeExcelCell(p.observation),
      sanitizeExcelCell(p.recordedBy?.name || ''),
    ]);
  });

  // Sheet 6: Mentor Evaluations
  const evalSheet = workbook.addWorksheet('Mentor Evaluations');
  evalSheet.columns = [
    { width: 14 },
    { width: 14 },
    { width: 12 },
    { width: 28 },
    { width: 28 },
    { width: 28 },
    { width: 20 },
  ];
  const eh = evalSheet.getRow(1);
  eh.values = ['Period', 'Date', 'Overall (1-5)', 'Strengths', 'Improvement Areas', 'Next Goals', 'Evaluator'];
  styleTableHeader(eh, 7);
  evaluations.forEach((ev) => {
    evalSheet.addRow([
      sanitizeExcelCell(ev.periodLabel),
      ev.evaluationDate ? new Date(ev.evaluationDate).toISOString().split('T')[0] : '',
      ev.overallScore,
      sanitizeExcelCell(ev.strengths),
      sanitizeExcelCell(ev.improvementAreas),
      sanitizeExcelCell(ev.nextMonthGoals),
      sanitizeExcelCell(ev.evaluator?.name || ''),
    ]);
  });

  const safeRoll = String(student.rollNumber || 'student').replace(/[^a-zA-Z0-9_-]/g, '_');
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader(
    'Content-Disposition',
    `attachment; filename=Student360_${safeRoll}.xlsx`
  );
  await workbook.xlsx.write(res);
  res.end();
};

/**
 * Generate Excel export for a cohort snapshot list or CEO meeting shortlist.
 * Omits parent/student phone numbers for data minimization.
 */
const generateCohortOrShortlistExcel = async ({
  title,
  rows,
  fileName,
  res,
}) => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Student 360 Export');

  const headers = [
    'Roll Number',
    'Student Name',
    'University',
    'Section',
    'Branch',
    'Year',
    'Attendance %',
    'CGPA',
    'Avg Assessment %',
    'Avg Skill (1-5)',
    'Top Skills',
    'Projects',
    'Readiness Tier',
    'Profile %',
    'Selection Reason / Status',
  ];

  styleBanner(sheet, 1, headers.length, title);
  const hRow = sheet.getRow(2);
  hRow.values = headers;
  styleTableHeader(hRow, headers.length);

  sheet.views = [{ state: 'frozen', xSplit: 2, ySplit: 2 }];
  const widths = [16, 24, 24, 16, 12, 8, 14, 10, 16, 14, 30, 10, 16, 12, 34];
  widths.forEach((w, i) => {
    sheet.getColumn(i + 1).width = w;
  });

  rows.forEach((r) => {
    sheet.addRow([
      sanitizeExcelCell(r.rollNumber || ''),
      sanitizeExcelCell(r.name || ''),
      sanitizeExcelCell(r.universityName || ''),
      sanitizeExcelCell(r.sectionName || ''),
      sanitizeExcelCell(r.branch || ''),
      r.yearOfStudy ?? '',
      r.attendancePercentage !== null && r.attendancePercentage !== undefined ? `${r.attendancePercentage}%` : '—',
      r.currentCgpa ?? '—',
      r.avgAssessmentPercentage !== null && r.avgAssessmentPercentage !== undefined ? `${r.avgAssessmentPercentage}%` : '—',
      r.avgSkillProficiency ?? '—',
      sanitizeExcelCell((r.topSkills || []).join(', ')),
      r.projectCount ?? 0,
      sanitizeExcelCell(r.readinessTier || 'not_assessed'),
      `${r.completionPercentage ?? 0}%`,
      sanitizeExcelCell(r.reason || r.decisionStatus || ''),
    ]);
  });

  const safeFile = String(fileName || 'Student360_Export').replace(/[^a-zA-Z0-9_-]/g, '_');
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader('Content-Disposition', `attachment; filename=${safeFile}.xlsx`);
  await workbook.xlsx.write(res);
  res.end();
};

module.exports = {
  generateStudentDossierExcel,
  generateCohortOrShortlistExcel,
};
