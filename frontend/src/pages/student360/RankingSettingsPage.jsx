import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import student360Service from '../../services/student360Service';
import {
  ArrowLeft,
  Save,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Settings,
  Camera,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';

const WEIGHT_FIELDS = [
  { key: 'technicalSkills', label: 'Technical Skills', desc: 'Verified StudentSkill proficiencies (1–5 normalized to 0–100).' },
  { key: 'academicPerformance', label: 'Academic Performance', desc: 'Current CGPA, semester records, or prior percentages.' },
  { key: 'assessments', label: 'Assessments & Test Scores', desc: 'Deduplicated AssessmentResult scores with recency weighting.' },
  { key: 'careerReadiness', label: 'Career Readiness', desc: 'Communication, interview, resume & presentation readiness.' },
  { key: 'projectsAndAchievements', label: 'Projects & Achievements', desc: 'Completed/deployed/verified projects & recognized achievements.' },
  { key: 'learningProgress', label: 'Learning Progress & Improvement', desc: 'Mentor evaluation rubric progress (excludes behavioural concerns).' },
];

export default function RankingSettingsPage() {
  const [weights, setWeights] = useState({
    technicalSkills: 25,
    academicPerformance: 20,
    assessments: 20,
    careerReadiness: 15,
    projectsAndAchievements: 10,
    learningProgress: 10,
  });
  const [minCoveragePercentage, setMinCoveragePercentage] = useState(50);
  const [minAssessedCategories, setMinAssessedCategories] = useState(3);
  const [recencyWindowDays, setRecencyWindowDays] = useState(180);
  const [version, setVersion] = useState(1);
  const [reason, setReason] = useState('');

  const [snapshotPeriod, setSnapshotPeriod] = useState(
    () => `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`
  );
  const [capturing, setCapturing] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    let active = true;
    student360Service
      .getRankingConfig()
      .then((res) => {
        if (!active) return;
        const cfg = res?.data;
        if (cfg?.weights && typeof cfg.weights === 'object') {
          setWeights((prev) => {
            const next = { ...prev };
            WEIGHT_FIELDS.forEach((f) => {
              const num = Number(cfg.weights[f.key]);
              if (Number.isFinite(num)) next[f.key] = num;
            });
            return next;
          });
        }
        if (cfg?.minCoveragePercentage !== undefined) setMinCoveragePercentage(cfg.minCoveragePercentage);
        if (cfg?.minAssessedCategories !== undefined) setMinAssessedCategories(cfg.minAssessedCategories);
        if (cfg?.recencyWindowDays !== undefined) setRecencyWindowDays(cfg.recencyWindowDays);
        if (cfg?.version) setVersion(cfg.version);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.response?.data?.message || err.message || 'Failed to load ranking settings');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [retryTick]);

  const handleRetry = () => {
    setLoading(true);
    setError('');
    setRetryTick((t) => t + 1);
  };

  const totalWeight = WEIGHT_FIELDS.reduce((sum, f) => sum + (Number(weights[f.key]) || 0), 0);
  const isTotalValid = Math.abs(Math.round(totalWeight * 100) / 100 - 100) <= 0.01;

  const handleSave = async (e) => {
    e.preventDefault();
    if (!isTotalValid) {
      setError(`Weights must total 100% (currently ${totalWeight}%)`);
      return;
    }
    try {
      setSaving(true);
      setError('');
      const res = await student360Service.updateRankingConfig({
        weights,
        minCoveragePercentage: Number(minCoveragePercentage),
        minAssessedCategories: Number(minAssessedCategories),
        recencyWindowDays: Number(recencyWindowDays),
        reason,
      });
      if (res.data?.version) setVersion(res.data.version);
      setReason('');
      setSuccess('Ranking configuration saved successfully (audit logged)');
      setTimeout(() => setSuccess(''), 4000);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to save configuration');
    } finally {
      setSaving(false);
    }
  };

  const handleCaptureSnapshot = async () => {
    try {
      setCapturing(true);
      setError('');
      const res = await student360Service.createRankingSnapshot(snapshotPeriod);
      setSuccess(
        `Snapshot '${snapshotPeriod}' captured: ${res.data?.rankedCount || 0} ranked, ${res.data?.unrankedCount || 0} unranked.`
      );
      setTimeout(() => setSuccess(''), 5000);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to capture snapshot');
    } finally {
      setCapturing(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-xl font-bold text-brand-900 flex items-center gap-2">
            <Settings className="h-5 w-5 text-brand-700" />
            <span>Ranking Weights &amp; Settings</span>
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Loading ranking configuration...
          </p>
        </div>
        <div className="flex h-48 items-center justify-center rounded-xl border border-brand-200 bg-white">
          <Loader2 className="h-8 w-8 animate-spin text-brand-700" />
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <Link
          to="/student360/rankings"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Student Rankings</span>
        </Link>
        <span className="rounded-full bg-brand-100 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-brand-800">
          Config v{version}
        </span>
      </div>

      <div>
        <h1 className="text-xl font-bold text-brand-900 flex items-center gap-2">
          <Settings className="h-5 w-5 text-brand-700" />
          <span>Ranking Weights &amp; Settings</span>
        </h1>
        <p className="mt-0.5 text-xs text-slate-500">
          Super Admin control for transparent Student 360° performance scoring. All category weights must total 100%.
        </p>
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
      {success && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="overflow-hidden rounded-xl border border-brand-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-brand-100 bg-brand-50/70 px-5 py-3.5">
          <span className="text-sm font-semibold text-brand-900">Category Weights</span>
          <span
            className={`rounded-full px-3 py-0.5 font-mono text-xs font-bold ${
              isTotalValid
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-red-100 text-red-700'
            }`}
          >
            Total: {totalWeight}%
          </span>
        </div>

        <div className="p-5 space-y-5">
          <div className="space-y-4">
            {WEIGHT_FIELDS.map((f) => (
              <div key={f.key} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 last:border-0">
                <div className="max-w-md">
                  <p className="text-xs font-semibold text-brand-900">{f.label}</p>
                  <p className="text-[11px] text-slate-500">{f.desc}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={weights[f.key] ?? 0}
                    onChange={(e) =>
                      setWeights((prev) => ({ ...prev, [f.key]: Number(e.target.value) }))
                    }
                    className="w-20 rounded-lg border border-brand-200 px-2.5 py-1.5 text-right font-mono text-xs font-bold text-brand-900 focus:border-brand-700 focus:outline-none"
                  />
                  <span className="text-xs font-semibold text-slate-500">%</span>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-slate-100 pt-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Min Coverage Threshold (%)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                value={minCoveragePercentage}
                onChange={(e) => setMinCoveragePercentage(e.target.value)}
                className="w-full rounded-lg border border-brand-200 px-3 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Min Assessed Categories
              </label>
              <input
                type="number"
                min="1"
                max="6"
                value={minAssessedCategories}
                onChange={(e) => setMinAssessedCategories(e.target.value)}
                className="w-full rounded-lg border border-brand-200 px-3 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Recency Window (days)
              </label>
              <input
                type="number"
                min="30"
                max="730"
                value={recencyWindowDays}
                onChange={(e) => setRecencyWindowDays(e.target.value)}
                className="w-full rounded-lg border border-brand-200 px-3 py-1.5 font-mono text-xs"
              />
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700 mt-0.5" />
            <span>
              <strong>Behavioural Concerns Excluded:</strong> Subjective behavioural concern entries remain available inside Student 360° for human review and are always excluded from automated ranking calculations.
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Change Reason (Audit Log)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Adjusted technical skills emphasis for placement season"
              className="w-full rounded-lg border border-brand-200 px-3 py-2 text-xs"
            />
          </div>
        </div>

        <div className="flex items-center justify-end border-t border-brand-100 bg-brand-50/60 px-5 py-3.5">
          <button
            type="submit"
            disabled={saving || !isTotalValid}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-5 py-2 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-50 cursor-pointer"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            <span>Save Ranking Settings</span>
          </button>
        </div>
      </form>

      {/* Capture Historical Snapshot */}
      <div className="rounded-xl border border-brand-200 bg-white p-5 shadow-xs space-y-3">
        <h2 className="text-sm font-semibold text-brand-900 flex items-center gap-2">
          <Camera className="h-4 w-4 text-amber-600" />
          <span>Capture Ranking Snapshot</span>
        </h2>
        <p className="text-xs text-slate-500">
          Record an immutable historical snapshot for the selected evaluation period so future comparisons reflect genuine past performance rather than retroactively recalculated scores.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={snapshotPeriod}
            onChange={(e) => setSnapshotPeriod(e.target.value)}
            placeholder="e.g. 2026-12"
            className="rounded-lg border border-brand-200 px-3 py-2 font-mono text-xs text-slate-900"
          />
          <button
            type="button"
            onClick={handleCaptureSnapshot}
            disabled={capturing || !snapshotPeriod.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-brand-950 hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
          >
            {capturing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
            <span>Capture Snapshot</span>
          </button>
        </div>
      </div>
    </div>
  );
}
