import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import student360Service from '../../services/student360Service';
import universityService from '../../services/universityService';
import sectionService from '../../services/sectionService';
import { useAuth } from '../../context/AuthContext';
import { ProgressBar } from '../../components/student360/SharedUI';
import {
  Trophy,
  Search,
  Settings,
  History,
  Loader2,
  AlertCircle,
  X,
  TrendingUp,
  Award,
  Info,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';

const RANKING_VIEWS = [
  { id: 'global', label: 'Global' },
  { id: 'university', label: 'University-wise' },
  { id: 'branch', label: 'Branch-wise' },
  { id: 'academic_year', label: 'Academic Year' },
  { id: 'section', label: 'Section-wise' },
  { id: 'coach', label: 'Coach-wise' },
  { id: 'technical', label: 'Technical Skills' },
  { id: 'communication', label: 'Communication' },
  { id: 'career', label: 'Career Readiness' },
  { id: 'academic', label: 'Academic Perf.' },
];

const SKILL_CATEGORIES = [
  'Programming Languages',
  'Frontend Development',
  'Backend Development',
  'Database',
  'DSA',
  'CS Fundamentals',
  'AI/ML',
  'Data Science',
  'Cloud and DevOps',
  'Tools and Technologies',
];

const CATEGORY_LABELS = {
  technicalSkills: 'Technical Skills',
  academicPerformance: 'Academic Performance',
  assessments: 'Assessments & Tests',
  careerReadiness: 'Career Readiness',
  projectsAndAchievements: 'Projects & Achievements',
  learningProgress: 'Learning Progress',
};

export default function StudentRankingsPage() {
  const { isSuperAdmin } = useAuth();
  const [data, setData] = useState(null);
  const [universities, setUniversities] = useState([]);
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // View & Filters
  const [view, setView] = useState('global');
  const [search, setSearch] = useState('');
  const [university, setUniversity] = useState('');
  const [section, setSection] = useState('');
  const [branch, setBranch] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [skillCategory, setSkillCategory] = useState('');
  const [minScore, setMinScore] = useState('');
  const [rankStatus, setRankStatus] = useState('all');
  const [sortBy, setSortBy] = useState('');
  const [page, setPage] = useState(1);
  const [retryTick, setRetryTick] = useState(0);

  // Detail Drawer
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Load filter refs
  useEffect(() => {
    universityService
      .getUniversities({ status: 'active' })
      .then((res) => setUniversities(res.data || []))
      .catch(() => {});
  }, []);

  // Dynamically load sections for selected university filter
  useEffect(() => {
    const params = university ? { universityId: university, status: 'active' } : { status: 'active' };
    sectionService
      .getSections(params)
      .then((res) => setSections(res.data || []))
      .catch(() => setSections([]));
  }, [university]);

  useEffect(() => {
    let active = true;
    const params = { view, page, limit: 25, rankStatus };
    if (university) params.university = university;
    if (section) params.section = section;
    if (branch) params.branch = branch;
    if (academicYear) params.academicYear = academicYear;
    if (skillCategory) params.skillCategory = skillCategory;
    if (minScore) params.minScore = minScore;
    if (search.trim()) params.search = search.trim();
    if (sortBy) params.sortBy = sortBy;

    student360Service
      .getRankings(params)
      .then((res) => {
        if (!active) return;
        const payload = res?.data && typeof res.data === 'object' ? res.data : null;
        setData(payload);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.response?.data?.message || err.message || 'Failed to load student rankings');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [view, page, rankStatus, university, section, branch, academicYear, skillCategory, minScore, search, sortBy, retryTick]);

  const handleRetry = () => {
    setLoading(true);
    setError('');
    setRetryTick((t) => t + 1);
  };

  const openExplanation = async (studentId) => {
    setSelectedStudentId(studentId);
    setDetail(null);
    setDetailLoading(true);
    try {
      const res = await student360Service.getStudentRanking(studentId);
      setDetail(res.data);
    } catch (err) {
      setDetail({ error: err.response?.data?.message || 'Failed to load explanation' });
    } finally {
      setDetailLoading(false);
    }
  };

  const summary = data?.summary && typeof data.summary === 'object' ? data.summary : {};
  const items = Array.isArray(data?.items) ? data.items : [];
  const pagination = data?.pagination && typeof data.pagination === 'object'
    ? data.pagination
    : { page: 1, totalPages: 1, total: 0 };
  const breakdownList =
    view === 'university'
      ? Array.isArray(data?.breakdowns?.byUniversity) ? data.breakdowns.byUniversity : []
      : view === 'section'
      ? Array.isArray(data?.breakdowns?.bySection) ? data.breakdowns.bySection : []
      : Array.isArray(data?.breakdowns?.byBranch) ? data.breakdowns.byBranch : [];

  const formatScore = (val) => (val !== null && val !== undefined ? `${val}` : '—');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-brand-900 flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-500" />
            <span>Student Performance Rankings</span>
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Evidence-based Student 360° ranking using verified skills, academics, assessments, career readiness, and projects
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/student360/rankings/history"
            className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-white px-3 py-2 text-xs font-semibold text-brand-800 hover:bg-slate-50"
          >
            <History className="h-3.5 w-3.5 text-brand-700" />
            <span>Ranking History</span>
          </Link>
          {isSuperAdmin && (
            <Link
              to="/student360/rankings/settings"
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-800"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Ranking Settings</span>
            </Link>
          )}
        </div>
      </div>

      {/* Transparency Policy Notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
        <Info className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
        <p>
          <strong>Fairness &amp; Evidence Policy:</strong> Missing categories are never treated as zero. Students below the minimum coverage threshold ({data?.config?.minCoveragePercentage ?? 50}% / {data?.config?.minAssessedCategories ?? 3} categories) are listed as <em>Insufficient assessment data</em>. Subjective behavioural concerns and sensitive personal details are excluded from the score.
        </p>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-brand-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-medium text-slate-500">Total Students in Scope</p>
          <p className="mt-1 text-2xl font-bold text-brand-900">{summary.total ?? 0}</p>
        </div>
        <div className="rounded-xl border border-brand-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-medium text-slate-500">Ranked (Sufficient Data)</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">{summary.rankedCount ?? 0}</p>
        </div>
        <div className="rounded-xl border border-brand-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-medium text-slate-500">Insufficient Data</p>
          <p className="mt-1 text-2xl font-bold text-amber-700">{summary.unrankedCount ?? 0}</p>
        </div>
        <div className="rounded-xl border border-brand-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-medium text-slate-500">Avg. Performance Score</p>
          <p className="mt-1 text-2xl font-bold text-brand-700">
            {summary.avgScore !== null && summary.avgScore !== undefined ? `${summary.avgScore}/100` : '—'}
          </p>
        </div>
      </div>

      {/* Ranking View Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {RANKING_VIEWS.map((v) => (
          <button
            key={v.id}
            onClick={() => {
              setView(v.id);
              setPage(1);
            }}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              view === v.id
                ? 'bg-brand-700 text-white shadow-xs'
                : 'border border-brand-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-brand-900'
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      {/* Breakdown Strip for Group Views */}
      {(view === 'university' || view === 'section' || view === 'branch') && breakdownList.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {breakdownList.map((grp) => (
            <div key={grp.key} className="rounded-xl border border-brand-200 bg-white p-3.5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-brand-900 truncate">{grp.label}</p>
                <span className="font-mono text-xs font-bold text-brand-700">
                  {grp.avgScore !== null ? `${grp.avgScore}` : '—'}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                {grp.rankedCount} ranked / {grp.total} total students
              </p>
              <div className="mt-2">
                <ProgressBar value={grp.avgScore || 0} color="bg-brand-700" height="h-1.5" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Filters */}
      <div className="rounded-xl border border-brand-200 bg-white p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, roll no, NIAT ID..."
              className="w-full rounded-lg border border-brand-200 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-brand-700 focus:outline-none"
            />
          </div>

          <select
            value={university}
            onChange={(e) => {
              setUniversity(e.target.value);
              setSection('');
              setPage(1);
            }}
            className="rounded-lg border border-brand-200 py-1.5 px-2.5 text-xs text-slate-800 focus:border-brand-700 focus:outline-none"
          >
            <option value="">All Universities</option>
            {universities.map((u) => (
              <option key={u._id} value={u._id}>{u.name} ({u.code})</option>
            ))}
          </select>

          <select
            value={section}
            onChange={(e) => {
              setSection(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-brand-200 py-1.5 px-2.5 text-xs text-slate-800 focus:border-brand-700 focus:outline-none"
          >
            <option value="">All Sections</option>
            {sections.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name} ({s.university?.code || ''})
              </option>
            ))}
          </select>

          <select
            value={skillCategory}
            onChange={(e) => {
              setSkillCategory(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-brand-200 py-1.5 px-2.5 text-xs text-slate-800 focus:border-brand-700 focus:outline-none"
          >
            <option value="">All Skill Categories</option>
            {SKILL_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <input
            type="text"
            value={branch}
            onChange={(e) => {
              setBranch(e.target.value);
              setPage(1);
            }}
            placeholder="Branch (e.g. CSE)"
            className="rounded-lg border border-brand-200 py-1.5 px-2.5 text-xs text-slate-900 focus:border-brand-700 focus:outline-none"
          />
          <input
            type="text"
            value={academicYear}
            onChange={(e) => {
              setAcademicYear(e.target.value);
              setPage(1);
            }}
            placeholder="Academic Year (e.g. 2025-2026)"
            className="rounded-lg border border-brand-200 py-1.5 px-2.5 text-xs text-slate-900 focus:border-brand-700 focus:outline-none"
          />
          <input
            type="number"
            min="0"
            max="100"
            value={minScore}
            onChange={(e) => {
              setMinScore(e.target.value);
              setPage(1);
            }}
            placeholder="Min Score (0-100)"
            className="rounded-lg border border-brand-200 py-1.5 px-2.5 text-xs text-slate-900 focus:border-brand-700 focus:outline-none"
          />
          <select
            value={rankStatus}
            onChange={(e) => {
              setRankStatus(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-brand-200 py-1.5 px-2.5 text-xs text-slate-800 focus:border-brand-700 focus:outline-none"
          >
            <option value="all">Show All (Ranked + Unranked)</option>
            <option value="ranked">Ranked Only</option>
            <option value="unranked">Insufficient Data Only</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Ranking Table */}
      <div className="overflow-hidden rounded-xl border border-brand-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-brand-200 bg-brand-50 text-brand-800 font-semibold">
              <tr>
                <th className="py-3 px-3">Rank</th>
                <th className="py-3 px-3">Student</th>
                <th className="py-3 px-3">University / Section</th>
                <th className="py-3 px-3">Coach</th>
                <th className="py-3 px-3 cursor-pointer" onClick={() => setSortBy('overall')}>Overall</th>
                <th className="py-3 px-3 cursor-pointer" onClick={() => setSortBy('technical')}>Tech</th>
                <th className="py-3 px-3 cursor-pointer" onClick={() => setSortBy('academic')}>Acad</th>
                <th className="py-3 px-3 cursor-pointer" onClick={() => setSortBy('assessments')}>Assess.</th>
                <th className="py-3 px-3 cursor-pointer" onClick={() => setSortBy('career')}>Career</th>
                <th className="py-3 px-3 cursor-pointer" onClick={() => setSortBy('coverage')}>Coverage</th>
                <th className="py-3 px-3">Profile</th>
                <th className="py-3 px-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={12} className="py-10 text-center text-slate-500">
                    <Loader2 className="mx-auto h-6 w-6 animate-spin text-brand-700" />
                    <span className="mt-2 block text-xs">Calculating verified performance scores...</span>
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-10 text-center text-slate-500">
                    <Trophy className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="mt-2 text-xs font-medium text-slate-700">
                      {error
                        ? 'Unable to display ranking data due to an error.'
                        : 'No ranking data available yet. Generate your first ranking snapshot or record student assessments.'}
                    </p>
                    {isSuperAdmin && !error && (
                      <Link
                        to="/student360/rankings/settings"
                        className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-800"
                      >
                        <Settings className="h-3.5 w-3.5" />
                        <span>Open Ranking Settings</span>
                      </Link>
                    )}
                  </td>
                </tr>
              ) : (
                items.map((row, idx) => {
                  const stu = row?.student || {};
                  const stuId = stu._id || '';
                  return (
                  <tr
                    key={stuId || `row-${idx}`}
                    onClick={() => stuId && openExplanation(stuId)}
                    className="hover:bg-brand-50/50 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-3">
                      {row.rank !== null && row.rank !== undefined ? (
                        <span
                          className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 font-mono text-xs font-bold ${
                            row.rank === 1
                              ? 'bg-amber-400 text-brand-950'
                              : row.rank <= 3
                              ? 'bg-brand-700 text-white'
                              : 'bg-slate-100 text-slate-800'
                          }`}
                        >
                          #{row.rank}
                        </span>
                      ) : (
                        <span className="rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 whitespace-nowrap">
                          Insufficient data
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-semibold text-brand-900">{stu.name || 'Unknown Student'}</p>
                      <p className="text-[10px] font-mono text-slate-500">
                        {stu.rollNumber || '—'} {row.branch ? `• ${row.branch}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-medium text-slate-800">{row.university?.code || row.university?.name || '—'}</p>
                      <p className="text-[10px] text-slate-500">
                        {row.section?.name || '—'} {row.yearOfStudy ? `• Y${row.yearOfStudy}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-[11px] text-slate-600">
                      {Array.isArray(row.coaches) && row.coaches.length > 0 ? row.coaches.map((c) => c?.name).filter(Boolean).join(', ') : '—'}
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-brand-900">
                      {row.overallScore !== null && row.overallScore !== undefined ? row.overallScore : '—'}
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px]">{formatScore(row.categoryScores?.technicalSkills)}</td>
                    <td className="py-3 px-3 font-mono text-[11px]">{formatScore(row.categoryScores?.academicPerformance)}</td>
                    <td className="py-3 px-3 font-mono text-[11px]">{formatScore(row.categoryScores?.assessments)}</td>
                    <td className="py-3 px-3 font-mono text-[11px]">{formatScore(row.categoryScores?.careerReadiness)}</td>
                    <td className="py-3 px-3">
                      <div className="w-16 space-y-1">
                        <span className="font-mono text-[10px] text-slate-600">{row.evidenceCoveragePercentage ?? 0}%</span>
                        <ProgressBar
                          value={row.evidenceCoveragePercentage ?? 0}
                          color={row.isRanked ? 'bg-emerald-500' : 'bg-amber-500'}
                          height="h-1.5"
                        />
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-600">
                      {row.profileCompletionPercentage ?? 0}%
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        type="button"
                        disabled={!stuId}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (stuId) openExplanation(stuId);
                        }}
                        className="rounded px-2 py-1 text-[11px] font-semibold text-brand-700 hover:bg-brand-100 disabled:opacity-40 cursor-pointer"
                      >
                        Explain
                      </button>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/50 px-4 py-3 text-xs text-slate-600">
            <span>
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} students)
            </span>
            <div className="flex items-center gap-1">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded border border-brand-200 bg-white p-1.5 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded border border-brand-200 bg-white p-1.5 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Ranking Explanation Side Drawer */}
      {selectedStudentId && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setSelectedStudentId(null)}
          />
          <div className="relative z-10 flex h-full w-full max-w-lg flex-col bg-white shadow-2xl overflow-y-auto">
            <div className="flex items-center justify-between border-b border-brand-100 bg-brand-700 px-5 py-4 text-white sticky top-0">
              <div>
                <h2 className="text-sm font-bold">Ranking Score Explanation</h2>
                <p className="text-[11px] text-amber-200">
                  {detail?.student?.name || 'Loading...'} {detail?.student?.rollNumber ? `(${detail.student.rollNumber})` : ''}
                </p>
              </div>
              <button
                onClick={() => setSelectedStudentId(null)}
                className="rounded-lg p-1.5 text-white/80 hover:bg-white/10 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-5 flex-1 text-xs">
              {detailLoading ? (
                <div className="flex h-48 items-center justify-center">
                  <Loader2 className="h-7 w-7 animate-spin text-brand-700" />
                </div>
              ) : detail?.error ? (
                <p className="text-red-600">{detail.error}</p>
              ) : detail ? (
                <>
                  {/* Overall Score Box */}
                  <div className="rounded-xl border border-brand-200 bg-brand-50/70 p-4 flex items-center justify-between">
                    <div>
                      <p className="text-[11px] font-semibold uppercase text-slate-500">Overall Performance Score</p>
                      <p className="text-3xl font-bold text-brand-900 mt-0.5">
                        {detail.overallScore !== null ? detail.overallScore : '—'}
                        <span className="text-sm font-normal text-slate-500"> / 100</span>
                      </p>
                      <p className="mt-1 text-[11px] text-slate-600">
                        {detail.statusLabel} &bull; {detail.assessedCategoriesCount}/{detail.totalCategories} categories ({detail.evidenceCoveragePercentage}% coverage)
                      </p>
                    </div>
                    <Link
                      to={`/student360/students/${detail.student._id}`}
                      className="rounded-lg bg-brand-700 px-3 py-2 text-[11px] font-semibold text-white hover:bg-brand-800 shrink-0"
                    >
                      Open 360°
                    </Link>
                  </div>

                  {/* Category Breakdown */}
                  <div className="space-y-3">
                    <h3 className="font-bold text-brand-900 uppercase tracking-wider text-[11px]">
                      Category Breakdown &amp; Weighted Contribution
                    </h3>
                    {Object.entries(CATEGORY_LABELS).map(([key, label]) => {
                      const score = detail.categoryScores?.[key];
                      const weight = detail.weightsUsed?.[key] ?? 0;
                      const contrib = detail.weightedContributions?.[key] ?? 0;
                      return (
                        <div key={key} className="space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-slate-800">
                              {label} <span className="text-slate-400">({weight}%)</span>
                            </span>
                            <span className="font-mono font-semibold text-slate-900">
                              {score !== null && score !== undefined ? `${score}/100 (+${contrib})` : 'Not assessed'}
                            </span>
                          </div>
                          <ProgressBar
                            value={score || 0}
                            color={score === null ? 'bg-slate-200' : score >= 75 ? 'bg-emerald-500' : score >= 55 ? 'bg-brand-700' : 'bg-amber-500'}
                            height="h-1.5"
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* Strengths & Improvement */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                      <p className="font-bold text-emerald-900 flex items-center gap-1 mb-1.5">
                        <TrendingUp className="h-3.5 w-3.5" /> Strongest Areas
                      </p>
                      {detail.strongestAreas?.length > 0 ? (
                        <ul className="space-y-1 text-[11px] text-emerald-800">
                          {detail.strongestAreas.map((a) => (
                            <li key={a.key}>{a.label} ({a.score})</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[11px] text-emerald-700/70">Record more assessments to highlight strengths.</p>
                      )}
                    </div>
                    <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                      <p className="font-bold text-amber-900 mb-1.5">Growth Areas</p>
                      {detail.improvementAreas?.length > 0 ? (
                        <ul className="space-y-1 text-[11px] text-amber-800">
                          {detail.improvementAreas.map((a) => (
                            <li key={a.key}>{a.label} ({a.score})</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[11px] text-amber-700/70">No low-scoring areas flagged.</p>
                      )}
                    </div>
                  </div>

                  {/* Recent Achievements */}
                  {detail.evidence?.achievements?.length > 0 && (
                    <div>
                      <h3 className="font-bold text-brand-900 uppercase tracking-wider text-[11px] flex items-center gap-1.5 mb-2">
                        <Award className="h-3.5 w-3.5 text-amber-500" /> Recent Achievements
                      </h3>
                      <ul className="space-y-1.5">
                        {detail.evidence.achievements.map((a, i) => (
                          <li key={i} className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
                            <span className="font-semibold text-slate-900">{a.title}</span>
                            <span className="ml-2 text-[10px] text-slate-500 capitalize">({a.category})</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Assessment Evidence */}
                  {detail.evidence?.assessments?.length > 0 && (
                    <div>
                      <h3 className="font-bold text-brand-900 uppercase tracking-wider text-[11px] mb-2">
                        Verified Assessment Evidence
                      </h3>
                      <div className="divide-y divide-slate-100 rounded-lg border border-slate-100">
                        {detail.evidence.assessments.map((ev, i) => (
                          <div key={i} className="flex items-center justify-between px-3 py-2">
                            <div>
                              <p className="font-medium text-slate-800">{ev.title}</p>
                              <p className="text-[10px] text-slate-400">
                                {ev.score}/{ev.maxScore} &bull; {ev.grade}
                              </p>
                            </div>
                            <span className="font-mono font-semibold text-brand-800">{ev.percentage}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Historical Progress */}
                  {detail.history?.length > 0 && (
                    <div>
                      <h3 className="font-bold text-brand-900 uppercase tracking-wider text-[11px] mb-2">
                        Snapshot History
                      </h3>
                      <div className="space-y-1.5">
                        {detail.history.slice(0, 5).map((h) => (
                          <div key={h._id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-[11px]">
                            <span className="font-mono font-semibold text-slate-700">{h.periodLabel}</span>
                            <span className="text-slate-600">
                              Rank: {h.globalRank ? `#${h.globalRank}` : 'Unranked'} &bull; Score: {h.overallScore ?? '—'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-brand-700 mt-0.5" />
                    <p>{detail.notice}</p>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
