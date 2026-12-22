import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import student360Service from '../../services/student360Service';
import universityService from '../../services/universityService';
import { HorizontalBarList } from '../../components/student360/SharedUI';
import {
  BarChart3,
  ArrowLeft,
  Loader2,
  AlertCircle,
  Users,
  CheckCircle2,
  ClipboardCheck,
  TrendingUp,
  Briefcase,
  Award,
  ListChecks,
} from 'lucide-react';

export default function Student360DashboardPage() {
  const [universities, setUniversities] = useState([]);
  const [selectedUniversity, setSelectedUniversity] = useState('');
  const [dashboard, setDashboard] = useState(null);
  const [trends, setTrends] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    universityService.getUniversities().then((r) => setUniversities(r.data || [])).catch(() => {});
  }, []);

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const params = selectedUniversity ? { university: selectedUniversity } : {};
        const [dRes, tRes] = await Promise.all([
          student360Service.getDashboard(params),
          student360Service.getTrends(params),
        ]);
        setDashboard(dRes.data);
        setTrends(tRes.data);
        setError('');
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load Student 360° analytics');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [selectedUniversity]);

  const totals = dashboard?.totals || {};
  const charts = dashboard?.charts || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link to="/student360" className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline mb-1">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Student 360° Directory</span>
          </Link>
          <h1 className="text-xl font-bold text-brand-900 flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-brand-700" />
            <span>Student 360° Management Dashboard</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Live database-driven cohort metrics for period {dashboard?.period || '—'}
          </p>
        </div>

        <select
          value={selectedUniversity}
          onChange={(e) => setSelectedUniversity(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-brand-700 focus:outline-none"
        >
          <option value="">All Accessible Universities</option>
          {universities.map((u) => (
            <option key={u._id} value={u._id}>{u.name} ({u.code})</option>
          ))}
        </select>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center py-16 text-slate-500">
          <Loader2 className="h-7 w-7 animate-spin text-brand-700 mb-2" />
          <span className="text-xs">Computing analytics from live snapshots...</span>
        </div>
      ) : (
        <>
          {/* KPI Grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              { label: 'Total Students', value: totals.totalStudents ?? 0, icon: Users, color: 'text-brand-800' },
              { label: 'Completed Profiles (≥75%)', value: totals.completedProfiles ?? 0, icon: CheckCircle2, color: 'text-emerald-700' },
              { label: 'Incomplete Profiles', value: totals.incompleteProfiles ?? 0, icon: Users, color: 'text-amber-700' },
              { label: 'Evaluated This Month', value: totals.evaluatedThisMonth ?? 0, icon: ClipboardCheck, color: 'text-blue-700' },
              { label: 'Needs Support', value: totals.needsSupport ?? 0, icon: AlertCircle, color: 'text-rose-700' },
              { label: 'Showing Improvement', value: totals.showingImprovement ?? 0, icon: TrendingUp, color: 'text-emerald-700' },
              { label: 'Strong Assessments (≥75%)', value: totals.strongAssessments ?? 0, icon: Award, color: 'text-brand-800' },
              { label: 'With Projects', value: totals.withProjects ?? 0, icon: Briefcase, color: 'text-indigo-700' },
              { label: 'Shortlisted', value: totals.shortlisted ?? 0, icon: ListChecks, color: 'text-amber-700' },
              { label: 'Avg Profile Completion', value: `${totals.avgCompletion ?? 0}%`, icon: BarChart3, color: 'text-brand-800' },
            ].map((kpi) => {
              const Icon = kpi.icon;
              return (
                <div key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                  <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                    <span className="truncate">{kpi.label}</span>
                    <Icon className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  </div>
                  <p className={`mt-2 text-2xl font-bold ${kpi.color}`}>{kpi.value}</p>
                </div>
              );
            })}
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-brand-900 mb-4">University-Wise Student Distribution</h2>
              <HorizontalBarList
                items={(charts.universityDistribution || []).map((u) => ({
                  label: `${u.name || 'Unknown'} (${u.code || ''})`,
                  count: u.count,
                }))}
                barClass="bg-brand-700"
              />
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-brand-900 mb-4">Section Profile Completion (%)</h2>
              <HorizontalBarList
                items={(charts.sectionCompletion || []).map((s) => ({
                  label: `${s.name || 'Section'} (${s.code || ''})`,
                  count: s.avgCompletion || 0,
                }))}
                maxOverride={100}
                barClass="bg-emerald-600"
                suffix="%"
              />
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-brand-900 mb-4">Technical Skill Distribution</h2>
              <HorizontalBarList
                items={(charts.skillDistribution || []).map((s) => ({
                  label: `${s.category} (avg ${s.avgProficiency}/5)`,
                  count: s.count,
                }))}
                barClass="bg-amber-500"
              />
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-brand-900 mb-4">Career Readiness Breakdown</h2>
              <HorizontalBarList
                items={(charts.readinessDistribution || []).map((r) => ({
                  label: r.tier.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
                  count: r.count,
                }))}
                barClass="bg-indigo-600"
              />
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-brand-900 mb-4">Monthly Evaluation Completion Trend</h2>
              <HorizontalBarList
                items={(trends?.evaluationTrends || []).map((t) => ({
                  label: `${t.period} (avg ${t.avgOverall}/5)`,
                  count: t.evaluations,
                }))}
                barClass="bg-teal-600"
              />
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-brand-900 mb-4">Learning Progress (Avg Assessment %)</h2>
              <HorizontalBarList
                items={(trends?.assessmentTrends || []).map((t) => ({
                  label: `${t.period} (${t.count} results)`,
                  count: t.avgPercentage,
                }))}
                maxOverride={100}
                barClass="bg-blue-600"
                suffix="%"
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
