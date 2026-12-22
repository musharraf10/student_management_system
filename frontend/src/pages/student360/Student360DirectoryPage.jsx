import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import student360Service from '../../services/student360Service';
import universityService from '../../services/universityService';
import sectionService from '../../services/sectionService';
import { useAuth } from '../../context/AuthContext';
import { ReadinessBadge, SupportFlagBadge, ProgressBar, EmptyState } from '../../components/student360/SharedUI';
import {
  Search,
  Sparkles,
  BarChart3,
  ListChecks,
  Download,
  Loader2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  SlidersHorizontal,
} from 'lucide-react';

export default function Student360DirectoryPage() {
  const { hasPermission } = useAuth();
  const canExport = hasPermission('exportStudent360Reports');

  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [universities, setUniversities] = useState([]);
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const [filters, setFilters] = useState({
    search: '',
    university: '',
    section: '',
    branch: '',
    yearOfStudy: '',
    skill: '',
    minAssessment: '',
    minCgpa: '',
    minAttendance: '',
    readinessTier: '',
    sort: 'completion',
    page: 1,
    limit: 20,
  });

  useEffect(() => {
    Promise.all([
      universityService.getUniversities(),
      sectionService.getSections(),
    ])
      .then(([uRes, sRes]) => {
        setUniversities(uRes.data || []);
        setSections(sRes.data || []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    const run = async () => {
      try {
        const params = {};
        Object.entries(filters).forEach(([k, v]) => {
          if (v !== '' && v !== null && v !== undefined) params[k] = v;
        });
        const res = await student360Service.getDirectory(params);
        if (!active) return;
        setRows(res.data || []);
        setPagination(res.pagination || { page: 1, limit: 20, total: 0, totalPages: 1 });
        setError('');
      } catch (err) {
        if (!active) return;
        setError(err.response?.data?.message || 'Failed to load Student 360° directory');
      } finally {
        if (active) setLoading(false);
      }
    };
    run();
    return () => { active = false; };
  }, [filters]);

  const updateFilter = (key, value) => {
    setFilters((prev) => ({
      ...prev,
      [key]: value,
      page: key === 'page' ? value : 1,
      ...(key === 'university' ? { section: '' } : {}),
    }));
  };

  const handleExport = async () => {
    try {
      setExporting(true);
      const params = {};
      Object.entries(filters).forEach(([k, v]) => {
        if (v !== '' && k !== 'page' && k !== 'limit') params[k] = v;
      });
      await student360Service.exportCohort(params);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to export cohort');
    } finally {
      setExporting(false);
    }
  };

  const visibleSections = sections.filter(
    (s) => !filters.university || (s.university?._id || s.university) === filters.university
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-brand-900 flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-amber-500" />
            <span>Student 360° Directory</span>
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Holistic academic, skill, assessment, behavioural, and career readiness view across assigned cohorts
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/student360/dashboard"
            className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-white px-3 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-50"
          >
            <BarChart3 className="h-4 w-4" />
            <span>Management Dashboard</span>
          </Link>
          {hasPermission('manageShortlists') && (
            <Link
              to="/student360/shortlists"
              className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-white px-3 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-50"
            >
              <ListChecks className="h-4 w-4" />
              <span>CEO Shortlists</span>
            </Link>
          )}
          {canExport && (
            <button
              onClick={handleExport}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              <span>Export Excel</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Search & Filter Panel */}
      <div className="rounded-xl border border-brand-200 bg-white p-4 shadow-xs space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => updateFilter('search', e.target.value)}
              placeholder="Search student by name, roll number, or NIAT ID..."
              className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-xs focus:border-brand-700 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filters.university}
              onChange={(e) => updateFilter('university', e.target.value)}
              className="rounded-lg border border-slate-200 py-2 px-3 text-xs focus:border-brand-700 focus:outline-none"
            >
              <option value="">All Universities</option>
              {universities.map((u) => (
                <option key={u._id} value={u._id}>{u.name} ({u.code})</option>
              ))}
            </select>

            <select
              value={filters.section}
              onChange={(e) => updateFilter('section', e.target.value)}
              className="rounded-lg border border-slate-200 py-2 px-3 text-xs focus:border-brand-700 focus:outline-none"
            >
              <option value="">All Sections</option>
              {visibleSections.map((s) => (
                <option key={s._id} value={s._id}>{s.name} ({s.code})</option>
              ))}
            </select>

            <select
              value={filters.sort}
              onChange={(e) => updateFilter('sort', e.target.value)}
              className="rounded-lg border border-slate-200 py-2 px-3 text-xs focus:border-brand-700 focus:outline-none"
            >
              <option value="completion">Sort: Completion</option>
              <option value="assessment">Sort: Assessment %</option>
              <option value="cgpa">Sort: CGPA</option>
              <option value="attendance">Sort: Attendance %</option>
              <option value="skills">Sort: Skill Level</option>
              <option value="updated">Sort: Recently Updated</option>
            </select>

            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer ${
                showFilters ? 'border-brand-700 bg-brand-50 text-brand-800' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Filters</span>
            </button>
          </div>
        </div>

        {showFilters && (
          <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-3 lg:grid-cols-6">
            <input
              type="text"
              placeholder="Branch (e.g. CSE)"
              value={filters.branch}
              onChange={(e) => updateFilter('branch', e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <select
              value={filters.yearOfStudy}
              onChange={(e) => updateFilter('yearOfStudy', e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            >
              <option value="">Any Year</option>
              <option value="1">1st Year</option>
              <option value="2">2nd Year</option>
              <option value="3">3rd Year</option>
              <option value="4">4th Year</option>
            </select>
            <input
              type="text"
              placeholder="Skill (e.g. python)"
              value={filters.skill}
              onChange={(e) => updateFilter('skill', e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="number"
              min="0"
              max="100"
              placeholder="Min Assessment %"
              value={filters.minAssessment}
              onChange={(e) => updateFilter('minAssessment', e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="number"
              step="0.1"
              min="0"
              max="10"
              placeholder="Min CGPA"
              value={filters.minCgpa}
              onChange={(e) => updateFilter('minCgpa', e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <select
              value={filters.readinessTier}
              onChange={(e) => updateFilter('readinessTier', e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            >
              <option value="">Any Readiness</option>
              <option value="ready">Placement Ready</option>
              <option value="almost_ready">Almost Ready</option>
              <option value="developing">Developing</option>
              <option value="not_assessed">Not Assessed</option>
            </select>
          </div>
        )}
      </div>

      {/* Results Table */}
      <div className="overflow-hidden rounded-xl border border-brand-200 bg-white shadow-xs">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-14 text-slate-500">
            <Loader2 className="h-6 w-6 animate-spin text-brand-700 mb-2" />
            <span className="text-xs">Loading Student 360° directory...</span>
          </div>
        ) : rows.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={GraduationCap}
              title="No matching student profiles"
              description="Adjust your filters or open a student from the Students directory to initialize their 360° profile."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-brand-200 bg-brand-50 text-brand-700 font-semibold">
                <tr>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Cohort</th>
                  <th className="py-3 px-4 text-center">Attendance</th>
                  <th className="py-3 px-4 text-center">CGPA</th>
                  <th className="py-3 px-4 text-center">Assessment</th>
                  <th className="py-3 px-4">Top Skills</th>
                  <th className="py-3 px-4">Readiness</th>
                  <th className="py-3 px-4 w-32">Profile %</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((snap) => {
                  const st = snap.student || {};
                  return (
                    <tr key={snap._id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <Link
                          to={`/student360/students/${st._id}`}
                          className="font-semibold text-brand-900 hover:text-brand-700 hover:underline block"
                        >
                          {st.name || 'Unknown'}
                        </Link>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="font-mono text-[11px] text-slate-500">{st.rollNumber}</span>
                          <SupportFlagBadge flag={snap.latestSupportFlag} />
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800">{snap.section?.name || '—'}</div>
                        <div className="text-[11px] text-slate-500">
                          {snap.university?.code || ''}{snap.branch ? ` • ${snap.branch}` : ''}{snap.yearOfStudy ? ` • Y${snap.yearOfStudy}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-center font-mono font-semibold">
                        {snap.attendancePercentage !== null && snap.attendancePercentage !== undefined ? `${snap.attendancePercentage}%` : '—'}
                      </td>
                      <td className="py-3 px-4 text-center font-mono">
                        {snap.currentCgpa ?? '—'}
                      </td>
                      <td className="py-3 px-4 text-center font-mono">
                        {snap.avgAssessmentPercentage !== null && snap.avgAssessmentPercentage !== undefined ? `${snap.avgAssessmentPercentage}%` : '—'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1 max-w-[180px]">
                          {(snap.topSkills || []).slice(0, 3).map((sk) => (
                            <span key={sk} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                              {sk}
                            </span>
                          ))}
                          {(!snap.topSkills || snap.topSkills.length === 0) && (
                            <span className="text-[11px] text-slate-400">Not assessed</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <ReadinessBadge tier={snap.readinessTier} />
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="font-mono font-semibold text-slate-700">{snap.completionPercentage || 0}%</span>
                        </div>
                        <ProgressBar
                          value={snap.completionPercentage || 0}
                          color={
                            (snap.completionPercentage || 0) >= 75
                              ? 'bg-emerald-600'
                              : (snap.completionPercentage || 0) >= 40
                              ? 'bg-amber-500'
                              : 'bg-slate-400'
                          }
                        />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Link
                          to={`/student360/students/${st._id}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-brand-700 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-brand-800"
                        >
                          Open 360°
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
            <span>
              Page <strong>{pagination.page}</strong> of <strong>{pagination.totalPages}</strong> ({pagination.total} students)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => updateFilter('page', pagination.page - 1)}
                className="rounded-lg border border-slate-200 p-1.5 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => updateFilter('page', pagination.page + 1)}
                className="rounded-lg border border-slate-200 p-1.5 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
