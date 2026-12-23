import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import dashboardService from '../../services/dashboardService';
import { HorizontalBarList, ProgressBar } from '../student360/SharedUI';
import {
  Building2,
  Layers,
  UserCheck,
  GraduationCap,
  Trophy,
  AlertCircle,
  Loader2,
  CalendarCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';

export default function ManagerDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedUniversity, setSelectedUniversity] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const params = {};
        if (selectedUniversity) params.university = selectedUniversity;
        const res = await dashboardService.getDashboardStats(params);
        setData(res.data);
        setError('');
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load Manager dashboard');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [selectedUniversity]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-brand-700" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  const t = data?.totals || {};
  const universities = data?.universities || [];
  const topStudents = data?.topStudents || [];
  const supportStudents = data?.studentsNeedingSupport || [];
  const skillDist = (data?.skillDistribution || []).map((s) => ({
    label: s.category,
    count: s.count,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-brand-900">Manager Overview Dashboard</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Showing metrics exclusively for your assigned universities and sections
          </p>
        </div>
        {universities.length > 1 && (
          <select
            value={selectedUniversity}
            onChange={(e) => setSelectedUniversity(e.target.value)}
            className="rounded-lg border border-brand-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-brand-700 focus:outline-none"
          >
            <option value="">All My Universities</option>
            {universities.map((u) => (
              <option key={u._id} value={u._id}>{u.name} ({u.code})</option>
            ))}
          </select>
        )}
      </div>

      {/* Primary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Assigned Universities', value: t.universities || 0, icon: Building2, color: 'text-brand-700' },
          { label: 'Assigned Sections', value: t.sections || 0, icon: Layers, color: 'text-brand-700' },
          { label: 'Success Coaches', value: t.coaches || 0, icon: UserCheck, color: 'text-amber-600' },
          { label: 'Total Students', value: t.students || 0, icon: GraduationCap, color: 'text-emerald-600' },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="rounded-xl border border-brand-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>{kpi.label}</span>
                <Icon className={`h-4 w-4 ${kpi.color}`} />
              </div>
              <p className="mt-1.5 text-2xl font-bold text-brand-900">{kpi.value}</p>
            </div>
          );
        })}
      </div>

      {/* Secondary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-brand-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Profile Completion</span>
            <Sparkles className="h-4 w-4 text-brand-700" />
          </div>
          <p className="mt-1.5 text-xl font-bold text-brand-900">{t.avgCompletion || 0}%</p>
          <div className="mt-2">
            <ProgressBar value={t.avgCompletion || 0} color="bg-brand-700" height="h-1.5" />
          </div>
        </div>
        <div className="rounded-xl border border-brand-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Monthly Evaluations</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-1.5 text-xl font-bold text-emerald-700">{t.evaluatedThisMonth || 0}</p>
        </div>
        <div className="rounded-xl border border-brand-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Today&apos;s Attendance</span>
            <CalendarCheck className="h-4 w-4 text-brand-700" />
          </div>
          <p className="mt-1.5 text-xl font-bold text-brand-900">{t.attendancePercentage || 0}%</p>
        </div>
        <div className="rounded-xl border border-brand-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Need Academic Support</span>
            <AlertCircle className="h-4 w-4 text-rose-500" />
          </div>
          <p className="mt-1.5 text-xl font-bold text-rose-600">{t.needsSupport || 0}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Ranked Students */}
        <div className="rounded-xl border border-brand-200 bg-white p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-brand-900 flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-500" />
              <span>Top-Ranked Students (In Scope)</span>
            </h2>
            <Link to="/student360/rankings" className="text-xs font-semibold text-brand-700 hover:underline">
              View All
            </Link>
          </div>
          {topStudents.length > 0 ? (
            <div className="divide-y divide-slate-100 text-xs">
              {topStudents.map((s) => (
                <div key={s.studentId} className="flex items-center justify-between py-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand-700 text-[10px] font-bold text-white">
                      #{s.rank}
                    </span>
                    <div>
                      <p className="font-semibold text-brand-900">{s.name}</p>
                      <p className="text-[10px] text-slate-500">{s.university} &bull; {s.section}</p>
                    </div>
                  </div>
                  <span className="font-mono font-bold text-brand-800">{s.overallScore}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-slate-400">
              No students meet the minimum assessment coverage yet.
            </p>
          )}
        </div>

        {/* Technical Skill Distribution */}
        <div className="rounded-xl border border-brand-200 bg-white p-5 shadow-xs space-y-3">
          <h2 className="text-sm font-semibold text-brand-900">Technical Skill Distribution</h2>
          <HorizontalBarList items={skillDist} valueKey="count" labelKey="label" barClass="bg-brand-700" />
        </div>
      </div>

      {/* Students Requiring Support */}
      {supportStudents.length > 0 && (
        <div className="rounded-xl border border-rose-200 bg-white p-5 shadow-xs space-y-3">
          <h2 className="text-sm font-semibold text-rose-800">Students Requiring Additional Academic Support</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {supportStudents.map((st) => (
              <Link
                key={st.studentId}
                to={`/student360/students/${st.studentId}`}
                className="rounded-lg border border-rose-100 bg-rose-50/50 p-3 hover:bg-rose-50 transition-colors"
              >
                <p className="font-semibold text-slate-900">{st.name}</p>
                <p className="text-[10px] text-slate-500">{st.university} &bull; {st.section}</p>
                <p className="mt-1 text-[10px] font-mono text-rose-700">
                  Assess: {st.avgAssessmentPercentage ?? '—'}% &bull; Attend: {st.attendancePercentage ?? '—'}%
                </p>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
