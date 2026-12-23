const mongoose = require('mongoose');
const University = require('../models/University');
const Section = require('../models/Section');
const Student = require('../models/Student');
const User = require('../models/User');
const AttendanceDay = require('../models/AttendanceDay');
const AttendanceRecord = require('../models/AttendanceRecord');
const Student360Snapshot = require('../models/student360/Student360Snapshot');
const StudentSkill = require('../models/student360/StudentSkill');
const { normalizeDate, calculateAttendanceStats } = require('../utils/attendanceCalculator');
const { isManager, getAssignedSectionIds } = require('../middleware/tenantMiddleware');
const { computeRankingsForScope } = require('./student360/rankingService');

const dashboardService = {
  /**
   * Super Admin Dashboard Overview Metrics
   */
  async getSuperAdminMetrics(filters = {}) {
    const { date, university, section, academicYear, semester, manager } = filters;
    const targetDate = date ? normalizeDate(date) : normalizeDate(new Date());

    // Optional filter by Manager scope for Super Admin
    let scopedUniIds = null;
    let scopedSecIds = null;
    if (manager) {
      const mgrDoc = await User.findOne({ _id: manager, role: 'manager' })
        .select('assignedUniversities assignedSections')
        .lean();
      if (mgrDoc) {
        scopedUniIds = (mgrDoc.assignedUniversities || []).map((u) => u.toString());
        scopedSecIds = (mgrDoc.assignedSections || []).map((s) => s.toString());
      } else {
        scopedUniIds = [];
        scopedSecIds = [];
      }
    }

    // 1. Base counts
    const universityQuery = { status: 'active' };
    if (university) {
      universityQuery._id = university;
    } else if (scopedUniIds) {
      universityQuery._id = { $in: scopedUniIds };
    }

    const sectionQuery = {};
    if (university) sectionQuery.university = university;
    else if (scopedUniIds) sectionQuery.university = { $in: scopedUniIds };
    if (section) sectionQuery._id = section;
    else if (scopedSecIds && scopedSecIds.length > 0) sectionQuery._id = { $in: scopedSecIds };
    if (academicYear) sectionQuery.academicYear = academicYear;
    if (semester) sectionQuery.semester = semester;

    const studentQuery = { status: 'active' };
    if (university) studentQuery.university = university;
    else if (scopedUniIds) studentQuery.university = { $in: scopedUniIds };
    if (section) studentQuery.section = section;
    else if (scopedSecIds && scopedSecIds.length > 0) studentQuery.section = { $in: scopedSecIds };
    if (academicYear) studentQuery.academicYear = academicYear;

    const [
      totalUniversities,
      totalSections,
      totalCoaches,
      totalStudents,
      totalManagers,
      activeManagers,
      allManagers,
    ] = await Promise.all([
      University.countDocuments(universityQuery),
      Section.countDocuments(sectionQuery),
      User.countDocuments({ role: 'coach', status: 'active' }),
      Student.countDocuments(studentQuery),
      User.countDocuments({ role: 'manager', status: { $ne: 'archived' } }),
      User.countDocuments({ role: 'manager', status: 'active' }),
      User.find({ role: 'manager', status: { $ne: 'archived' } })
        .select('name email status assignedUniversities assignedSections lastLoginAt')
        .populate('assignedUniversities', 'name code')
        .sort({ name: 1 })
        .lean(),
    ]);

    // 2. Attendance on target date
    const attendanceDayQuery = { date: targetDate };
    if (university) attendanceDayQuery.university = university;
    if (section) attendanceDayQuery.section = section;

    const daysOnDate = await AttendanceDay.find(attendanceDayQuery).populate('section', 'name code');

    let presentStudents = 0;
    let lateStudents = 0;
    let absentStudents = 0;
    let leaveStudents = 0;
    let onDutyStudents = 0;

    daysOnDate.forEach((d) => {
      presentStudents += d.presentCount || 0;
      lateStudents += d.lateCount || 0;
      absentStudents += d.absentCount || 0;
      leaveStudents += d.leaveCount || 0;
      onDutyStudents += d.onDutyCount || 0;
    });

    const totalMarkedStudents = presentStudents + lateStudents + absentStudents + leaveStudents + onDutyStudents;
    const workingDaysCount = presentStudents + lateStudents + absentStudents; // Denominator for student-day attendance
    const dayStats = calculateAttendanceStats({
      workingDays: workingDaysCount,
      presentDays: presentStudents,
      lateDays: lateStudents,
      absentDays: absentStudents,
      leaveDays: leaveStudents,
      onDutyDays: onDutyStudents,
    });

    // 3. University-wise comparison data
    const allUnis = await University.find({ status: 'active' }).sort({ name: 1 });
    const universityComparisons = await Promise.all(
      allUnis.map(async (u) => {
        const uSectionCount = await Section.countDocuments({ university: u._id, status: 'active' });
        const uStudentCount = await Student.countDocuments({ university: u._id, status: 'active' });

        // Today's attendance for this university
        const uDays = await AttendanceDay.find({ university: u._id, date: targetDate });
        let uPresent = 0;
        let uLate = 0;
        let uAbsent = 0;
        uDays.forEach((d) => {
          uPresent += d.presentCount || 0;
          uLate += d.lateCount || 0;
          uAbsent += d.absentCount || 0;
        });

        const uTotalMarked = uPresent + uLate + uAbsent;
        const uPercentage = calculateAttendanceStats({
          workingDays: uTotalMarked,
          presentDays: uPresent,
          lateDays: uLate,
          absentDays: uAbsent,
        }).percentage;

        return {
          id: u._id,
          name: u.name,
          code: u.code,
          location: u.location,
          sectionsCount: uSectionCount,
          studentsCount: uStudentCount,
          presentCount: uPresent,
          lateCount: uLate,
          absentCount: uAbsent,
          percentage: uPercentage,
          submittedSections: uDays.length,
        };
      })
    );

    // 4. Recent attendance submissions across system
    const recentSubmissions = await AttendanceDay.find()
      .populate('university', 'name code')
      .populate('section', 'name code semester')
      .populate('submittedBy', 'name email')
      .sort({ createdAt: -1 })
      .limit(6);

    // 5. Student 360° completion, Manager overview, & Top Performers (lightweight, real DB data)
    const snapMatch = { status: 'active' };
    if (studentQuery.university) {
      snapMatch.university =
        typeof studentQuery.university === 'string'
          ? new mongoose.Types.ObjectId(studentQuery.university)
          : studentQuery.university.$in
          ? { $in: studentQuery.university.$in.map((id) => new mongoose.Types.ObjectId(id)) }
          : studentQuery.university;
    }
    if (studentQuery.section) {
      snapMatch.section =
        typeof studentQuery.section === 'string'
          ? new mongoose.Types.ObjectId(studentQuery.section)
          : studentQuery.section.$in
          ? { $in: studentQuery.section.$in.map((id) => new mongoose.Types.ObjectId(id)) }
          : studentQuery.section;
    }
    if (studentQuery.academicYear) snapMatch.academicYear = studentQuery.academicYear;

    const snapStatsAgg = await Student360Snapshot.aggregate([
      { $match: snapMatch },
      {
        $group: {
          _id: null,
          avgCompletion: { $avg: '$completionPercentage' },
          completedProfiles: { $sum: { $cond: [{ $gte: ['$completionPercentage', 75] }, 1, 0] } },
          tracked: { $sum: 1 },
        },
      },
    ]);
    const snapStats = snapStatsAgg[0] || { avgCompletion: 0, completedProfiles: 0, tracked: 0 };

    const managerOverviews = await Promise.all(
      allManagers.map(async (m) => {
        const uIds = (m.assignedUniversities || []).map((u) => u._id || u);
        const sIds = (m.assignedSections || []).map((s) => s._id || s);
        const mStuQuery = uIds.length > 0 ? { status: 'active', university: { $in: uIds } } : null;
        if (mStuQuery && sIds.length > 0) mStuQuery.section = { $in: sIds };
        const stuCount = mStuQuery ? await Student.countDocuments(mStuQuery) : 0;
        const coachCount = uIds.length > 0
          ? await User.countDocuments({
              role: 'coach',
              status: 'active',
              assignedUniversities: { $in: uIds },
              ...(sIds.length > 0 ? { assignedSections: { $in: sIds } } : {}),
            })
          : 0;
        return {
          _id: m._id,
          name: m.name,
          email: m.email,
          status: m.status,
          universitiesCount: uIds.length,
          universities: m.assignedUniversities || [],
          coachesCount: coachCount,
          studentsCount: stuCount,
          lastLoginAt: m.lastLoginAt,
        };
      })
    );

    const rankingData = await computeRankingsForScope({ studentFilter: studentQuery, view: 'global' });
    const topStudents = rankingData.ranked.slice(0, 5).map((r) => ({
      rank: r.rank,
      studentId: r.student._id,
      name: r.student.name,
      rollNumber: r.student.rollNumber,
      university: r.university?.name || '',
      section: r.section?.name || '',
      overallScore: r.overallScore,
      evidenceCoveragePercentage: r.evidenceCoveragePercentage,
    }));

    const perfBuckets = { excellent: 0, strong: 0, developing: 0, needsSupport: 0, unranked: rankingData.unranked.length };
    rankingData.ranked.forEach((r) => {
      if (r.overallScore >= 85) perfBuckets.excellent++;
      else if (r.overallScore >= 70) perfBuckets.strong++;
      else if (r.overallScore >= 50) perfBuckets.developing++;
      else perfBuckets.needsSupport++;
    });

    const uniRankMap = new Map();
    rankingData.ranked.forEach((r) => {
      const key = r.university?._id?.toString();
      if (!key) return;
      if (!uniRankMap.has(key)) {
        uniRankMap.set(key, { name: r.university.name, code: r.university.code, scores: [] });
      }
      uniRankMap.get(key).scores.push(r.overallScore);
    });
    const universityRankings = [...uniRankMap.values()]
      .map((u) => ({
        name: u.name,
        code: u.code,
        rankedStudents: u.scores.length,
        avgPerformanceScore:
          u.scores.length > 0
            ? Math.round((u.scores.reduce((a, b) => a + b, 0) / u.scores.length) * 100) / 100
            : null,
      }))
      .sort((a, b) => (b.avgPerformanceScore ?? -1) - (a.avgPerformanceScore ?? -1));

    return {
      totals: {
        managers: totalManagers,
        activeManagers,
        universities: totalUniversities,
        sections: totalSections,
        coaches: totalCoaches,
        students: totalStudents,
        present: presentStudents,
        late: lateStudents,
        absent: absentStudents,
        leave: leaveStudents,
        onDuty: onDutyStudents,
        attendancePercentage: dayStats.percentage,
        student360AvgCompletion: Math.round((snapStats.avgCompletion || 0) * 10) / 10,
        student360CompletedProfiles: snapStats.completedProfiles || 0,
      },
      performanceDistribution: perfBuckets,
      topStudents,
      universityRankings,
      managerOverviews,
      universityComparisons,
      recentSubmissions,
      filterDate: targetDate,
    };
  },

  /**
   * Manager Dashboard Metrics (STRICTLY scoped to Manager's assigned universities & sections)
   */
  async getManagerMetrics(managerUser, filters = {}) {
    const { date, university, section } = filters;
    const targetDate = date ? normalizeDate(date) : normalizeDate(new Date());

    const assignedUniIds = (managerUser.assignedUniversities || []).map((u) => u.toString());
    const assignedSecIds = getAssignedSectionIds(managerUser);

    if (assignedUniIds.length === 0) {
      return {
        totals: {
          universities: 0,
          sections: 0,
          coaches: 0,
          students: 0,
          present: 0,
          late: 0,
          absent: 0,
          attendancePercentage: 0,
          avgCompletion: 0,
          evaluatedThisMonth: 0,
          needsSupport: 0,
        },
        universities: [],
        sections: [],
        skillDistribution: [],
        topStudents: [],
        studentsNeedingSupport: [],
        filterDate: targetDate,
      };
    }

    const effectiveUniIds =
      university && assignedUniIds.includes(university.toString()) ? [university] : assignedUniIds;

    const sectionQuery = { university: { $in: effectiveUniIds }, status: 'active' };
    if (assignedSecIds.length > 0) {
      sectionQuery._id = {
        $in: section && assignedSecIds.includes(section.toString()) ? [section] : assignedSecIds,
      };
    } else if (section) {
      sectionQuery._id = section;
    }

    const sections = await Section.find(sectionQuery)
      .populate('university', 'name code location')
      .populate('assignedCoaches', 'name email status')
      .sort({ name: 1 })
      .lean();

    const sectionIds = sections.map((s) => s._id);

    const studentQuery = {
      status: 'active',
      university: { $in: effectiveUniIds },
      section: { $in: sectionIds },
    };

    const currentPeriod = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

    const [
      universities,
      totalStudents,
      coachesCount,
      daysOnDate,
      snapAgg,
      skillDist,
      supportSnaps,
    ] = await Promise.all([
      University.find({ _id: { $in: effectiveUniIds } }).select('name code location status').lean(),
      Student.countDocuments(studentQuery),
      User.countDocuments({
        role: 'coach',
        status: 'active',
        assignedUniversities: { $in: effectiveUniIds },
        ...(assignedSecIds.length > 0 ? { assignedSections: { $in: assignedSecIds } } : {}),
      }),
      AttendanceDay.find({ section: { $in: sectionIds }, date: targetDate }).lean(),
      Student360Snapshot.aggregate([
        {
          $match: {
            status: 'active',
            university: { $in: effectiveUniIds.map((id) => new mongoose.Types.ObjectId(id)) },
            section: { $in: sectionIds },
          },
        },
        {
          $group: {
            _id: null,
            avgCompletion: { $avg: '$completionPercentage' },
            completedProfiles: { $sum: { $cond: [{ $gte: ['$completionPercentage', 75] }, 1, 0] } },
            evaluatedThisMonth: { $sum: { $cond: [{ $eq: ['$latestEvaluationPeriod', currentPeriod] }, 1, 0] } },
            needsSupport: { $sum: { $cond: [{ $eq: ['$latestSupportFlag', 'needs_support'] }, 1, 0] } },
            showingImprovement: { $sum: { $cond: [{ $eq: ['$latestSupportFlag', 'showing_improvement'] }, 1, 0] } },
          },
        },
      ]),
      StudentSkill.aggregate([
        { $match: { isLatest: true, section: { $in: sectionIds } } },
        { $group: { _id: '$category', count: { $sum: 1 }, avgProficiency: { $avg: '$proficiency' } } },
        { $project: { category: '$_id', count: 1, avgProficiency: { $round: ['$avgProficiency', 2] } } },
        { $sort: { count: -1 } },
      ]),
      Student360Snapshot.find({
        status: 'active',
        section: { $in: sectionIds },
        latestSupportFlag: 'needs_support',
      })
        .populate('student', 'name rollNumber')
        .populate('university', 'name code')
        .populate('section', 'name code')
        .limit(8)
        .lean(),
    ]);

    let present = 0;
    let late = 0;
    let absent = 0;
    daysOnDate.forEach((d) => {
      present += d.presentCount || 0;
      late += d.lateCount || 0;
      absent += d.absentCount || 0;
    });
    const attStats = calculateAttendanceStats({
      workingDays: present + late + absent,
      presentDays: present,
      lateDays: late,
      absentDays: absent,
    });

    const rankingData = await computeRankingsForScope({ studentFilter: studentQuery, view: 'global' });
    const topStudents = rankingData.ranked.slice(0, 5).map((r) => ({
      rank: r.rank,
      studentId: r.student._id,
      name: r.student.name,
      rollNumber: r.student.rollNumber,
      university: r.university?.name || '',
      section: r.section?.name || '',
      overallScore: r.overallScore,
      evidenceCoveragePercentage: r.evidenceCoveragePercentage,
    }));

    const snapKpi = snapAgg[0] || {};

    return {
      totals: {
        universities: universities.length,
        sections: sections.length,
        coaches: coachesCount,
        students: totalStudents,
        present,
        late,
        absent,
        attendancePercentage: attStats.percentage,
        avgCompletion: Math.round((snapKpi.avgCompletion || 0) * 10) / 10,
        completedProfiles: snapKpi.completedProfiles || 0,
        evaluatedThisMonth: snapKpi.evaluatedThisMonth || 0,
        needsSupport: snapKpi.needsSupport || 0,
        showingImprovement: snapKpi.showingImprovement || 0,
      },
      universities,
      sections: sections.map((s) => ({
        _id: s._id,
        name: s.name,
        code: s.code,
        university: s.university,
        academicYear: s.academicYear,
        semester: s.semester,
        coachesCount: (s.assignedCoaches || []).length,
      })),
      skillDistribution: skillDist,
      topStudents,
      studentsNeedingSupport: supportSnaps.map((sn) => ({
        studentId: sn.student?._id,
        name: sn.student?.name,
        rollNumber: sn.student?.rollNumber,
        university: sn.university?.code || sn.university?.name,
        section: sn.section?.name,
        avgAssessmentPercentage: sn.avgAssessmentPercentage,
        attendancePercentage: sn.attendancePercentage,
      })),
      filterDate: targetDate,
    };
  },

  /**
   * Success Coach Dashboard Metrics
   */
  async getCoachMetrics(coachUser, filters = {}) {
    const { date } = filters;
    const targetDate = date ? normalizeDate(date) : normalizeDate(new Date());

    const assignedSectionIds = coachUser.assignedSections || [];
    const assignedUniversityIds = coachUser.assignedUniversities || [];

    // 1. Assigned sections list & total students
    const sections = await Section.find({ _id: { $in: assignedSectionIds }, status: 'active' })
      .populate('university', 'name code')
      .sort({ name: 1 });

    const totalStudents = await Student.countDocuments({
      section: { $in: assignedSectionIds },
      status: 'active',
    });

    // 2. Today's attendance for assigned sections
    const daysOnDate = await AttendanceDay.find({
      section: { $in: assignedSectionIds },
      date: targetDate,
    }).populate('section', 'name code');

    const submittedSectionIds = new Set(daysOnDate.map((d) => d.section?._id?.toString()));

    let presentCount = 0;
    let lateCount = 0;
    let absentCount = 0;
    let leaveCount = 0;
    let onDutyCount = 0;

    daysOnDate.forEach((d) => {
      presentCount += d.presentCount || 0;
      lateCount += d.lateCount || 0;
      absentCount += d.absentCount || 0;
      leaveCount += d.leaveCount || 0;
      onDutyCount += d.onDutyCount || 0;
    });

    const workingDaysCount = presentCount + lateCount + absentCount;
    const stats = calculateAttendanceStats({
      workingDays: workingDaysCount,
      presentDays: presentCount,
      lateDays: lateCount,
      absentDays: absentCount,
      leaveDays: leaveCount,
      onDutyDays: onDutyCount,
    });

    // 3. Pending sections (assigned sections that have not submitted attendance for targetDate)
    const pendingSections = sections.filter(
      (sec) => !submittedSectionIds.has(sec._id.toString())
    );

    // 4. Recent attendance history for coach's sections
    const recentHistory = await AttendanceDay.find({
      section: { $in: assignedSectionIds },
    })
      .populate('section', 'name code')
      .populate('submittedBy', 'name')
      .sort({ date: -1 })
      .limit(6);

    return {
      totals: {
        assignedSectionsCount: sections.length,
        totalStudents,
        present: presentCount,
        late: lateCount,
        absent: absentCount,
        leave: leaveCount,
        onDuty: onDutyCount,
        attendancePercentage: stats.percentage,
        pendingCount: pendingSections.length,
      },
      assignedSections: sections,
      pendingSections,
      recentHistory,
      filterDate: targetDate,
    };
  },

  /**
   * Detailed University Dashboard Breakdown
   */
  async getUniversityDetailDashboard(universityId, filters = {}, user = null) {
    const { date } = filters;
    const targetDate = date ? normalizeDate(date) : normalizeDate(new Date());

    const university = await University.findById(universityId);
    if (!university) {
      throw new Error('University not found');
    }

    const sectionQuery = { university: universityId, status: 'active' };
    if (user && (user.role === 'coach' || (isManager(user) && getAssignedSectionIds(user).length > 0))) {
      sectionQuery._id = { $in: user.assignedSections || [] };
    }

    const sections = await Section.find(sectionQuery)
      .populate('assignedCoaches', 'name email phone')
      .sort({ name: 1 });

    const studentQuery = {
      university: universityId,
      status: 'active',
    };
    if (user && (user.role === 'coach' || (isManager(user) && getAssignedSectionIds(user).length > 0))) {
      studentQuery.section = { $in: user.assignedSections || [] };
    }

    const totalStudents = await Student.countDocuments(studentQuery);

    const totalCoaches = await User.countDocuments({
      role: 'coach',
      assignedUniversities: universityId,
      status: 'active',
    });

    // Section-wise breakdown for targetDate
    const sectionIds = sections.map((s) => s._id);
    const daysOnDate = await AttendanceDay.find({
      section: { $in: sectionIds },
      date: targetDate,
    });

    const daysMap = {};
    daysOnDate.forEach((d) => {
      daysMap[d.section.toString()] = d;
    });

    const sectionsBreakdown = await Promise.all(
      sections.map(async (sec) => {
        const studentCount = await Student.countDocuments({ section: sec._id, status: 'active' });
        const dayRecord = daysMap[sec._id.toString()];

        let status = 'pending';
        let present = 0;
        let late = 0;
        let absent = 0;
        let percentage = 0;

        if (dayRecord) {
          status = dayRecord.dayType;
          present = dayRecord.presentCount || 0;
          late = dayRecord.lateCount || 0;
          absent = dayRecord.absentCount || 0;
          const totalMarked = present + late + absent;
          if (totalMarked > 0) {
            percentage = Math.round(((present + late) / totalMarked) * 10000) / 100;
          }
        }

        return {
          id: sec._id,
          name: sec.name,
          code: sec.code,
          academicYear: sec.academicYear,
          semester: sec.semester,
          assignedCoaches: sec.assignedCoaches,
          studentCount,
          dayStatus: status,
          presentCount: present,
          lateCount: late,
          absentCount: absent,
          percentage,
          isSubmitted: !!dayRecord,
        };
      })
    );

    let uniPresent = 0;
    let uniLate = 0;
    let uniAbsent = 0;
    daysOnDate.forEach((d) => {
      uniPresent += d.presentCount || 0;
      uniLate += d.lateCount || 0;
      uniAbsent += d.absentCount || 0;
    });

    const uniTotalMarked = uniPresent + uniLate + uniAbsent;
    const overallPercentage = uniTotalMarked > 0 ? Math.round(((uniPresent + uniLate) / uniTotalMarked) * 10000) / 100 : 0;

    return {
      university,
      totals: {
        sectionsCount: sections.length,
        studentsCount: totalStudents,
        coachesCount: totalCoaches,
        presentCount: uniPresent,
        lateCount: uniLate,
        absentCount: uniAbsent,
        overallPercentage,
        submittedSectionsCount: daysOnDate.length,
      },
      sectionsBreakdown,
      filterDate: targetDate,
    };
  },
};

module.exports = dashboardService;
