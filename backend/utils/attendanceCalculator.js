/**
 * Normalizes any Date or date string to midnight UTC (YYYY-MM-DD 00:00:00.000Z)
 * Ensures consistency across day lookups and prevents timezone offset collisions.
 * @param {string|Date} dateInput
 * @returns {Date} Normalized Date object
 */
const normalizeDate = (dateInput) => {
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) {
    throw new Error('Invalid date provided');
  }
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return new Date(`${year}-${month}-${day}T00:00:00.000Z`);
};

/**
 * Checks whether a given day type counts as an institutional working day.
 * - working_day: YES
 * - online_class: YES (counts as working day with student attendance)
 * - sunday: NO
 * - holiday: NO
 * @param {string} dayType
 * @returns {boolean}
 */
const isWorkingDayType = (dayType) => {
  return dayType === 'working_day' || dayType === 'online_class';
};

const VALID_ATTENDANCE_STATUSES = ['present', 'absent', 'late', 'leave', 'on_duty'];
const VALID_DAY_TYPES = ['working_day', 'online_class', 'sunday', 'holiday'];

/**
 * Reusable attendance metrics calculator.
 * Strictly adheres to institutional formula:
 * Attendance Percentage = ((Present Days + Late Days) / Working Days) * 100
 * Working Days = Total tracked working_day + online_class days (Sundays & Holidays excluded)
 * Late counts as attended but remains separately visible.
 * Leave & On-Duty are tracked distinctly.
 * 
 * @param {Object} counts
 * @returns {Object} Calculated metrics
 */
const calculateAttendanceStats = ({
  workingDays = 0,
  presentDays = 0,
  absentDays = 0,
  lateDays = 0,
  leaveDays = 0,
  onDutyDays = 0,
  holidays = 0,
  sundays = 0,
}) => {
  const effectiveWorkingDays = Number(workingDays) || 0;
  const effectivePresentDays = Number(presentDays) || 0;
  const effectiveLateDays = Number(lateDays) || 0;

  let percentage = 0;
  if (effectiveWorkingDays > 0) {
    const attendedDays = effectivePresentDays + effectiveLateDays;
    percentage = Math.round((attendedDays / effectiveWorkingDays) * 10000) / 100;
  }

  return {
    workingDays: effectiveWorkingDays,
    presentDays: effectivePresentDays,
    absentDays: Number(absentDays) || 0,
    lateDays: effectiveLateDays,
    leaveDays: Number(leaveDays) || 0,
    onDutyDays: Number(onDutyDays) || 0,
    holidays: Number(holidays) || 0,
    sundays: Number(sundays) || 0,
    percentage: Math.min(100, Math.max(0, percentage)),
  };
};

/**
 * Unified student attendance computation honoring attendanceStartDate and
 * explicit records (including transferred records prior to start date).
 * Unmarked working days on/after tracking start date count as absent (never silently present).
 */
const computeStudentStats = ({ student, attendanceDays = [], records = [] }) => {
  let trackingStartDate = student?.attendanceStartDate
    ? normalizeDate(student.attendanceStartDate)
    : student?.createdAt
    ? normalizeDate(student.createdAt)
    : null;

  const recordByDayId = new Map();
  const recordByDateKey = new Map();
  let earliestRecordDate = null;

  for (const r of records) {
    const rDate = normalizeDate(r.date);
    if (!earliestRecordDate || rDate < earliestRecordDate) {
      earliestRecordDate = rDate;
    }
    const dayId = r.attendanceDay?._id
      ? r.attendanceDay._id.toString()
      : r.attendanceDay?.toString();
    if (dayId) recordByDayId.set(dayId, r);
    const dKey = rDate.toISOString().split('T')[0];
    recordByDateKey.set(dKey, r);
  }

  if (earliestRecordDate && (!trackingStartDate || earliestRecordDate < trackingStartDate)) {
    trackingStartDate = earliestRecordDate;
  }

  // Deduplicate days by _id
  const dayMap = new Map();
  for (const d of attendanceDays) {
    if (d && d._id) dayMap.set(d._id.toString(), d);
  }

  let workingDays = 0;
  let presentDays = 0;
  let absentDays = 0;
  let lateDays = 0;
  let leaveDays = 0;
  let onDutyDays = 0;
  let holidays = 0;
  let sundays = 0;

  for (const day of dayMap.values()) {
    const dayDate = normalizeDate(day.date);
    const dateKey = dayDate.toISOString().split('T')[0];
    const rec = recordByDayId.get(day._id.toString()) || recordByDateKey.get(dateKey);

    if (trackingStartDate && dayDate < trackingStartDate && !rec) {
      continue;
    }

    if (day.dayType === 'sunday') {
      sundays++;
    } else if (day.dayType === 'holiday') {
      holidays++;
    } else if (isWorkingDayType(day.dayType)) {
      workingDays++;
      if (rec) {
        if (rec.status === 'present') presentDays++;
        else if (rec.status === 'absent') absentDays++;
        else if (rec.status === 'late') lateDays++;
        else if (rec.status === 'leave') leaveDays++;
        else if (rec.status === 'on_duty') onDutyDays++;
      } else {
        absentDays++;
      }
    }
  }

  return {
    trackingStartDate,
    ...calculateAttendanceStats({
      workingDays,
      presentDays,
      absentDays,
      lateDays,
      leaveDays,
      onDutyDays,
      holidays,
      sundays,
    }),
  };
};

module.exports = {
  VALID_ATTENDANCE_STATUSES,
  VALID_DAY_TYPES,
  normalizeDate,
  isWorkingDayType,
  calculateAttendanceStats,
  computeStudentStats,
};
