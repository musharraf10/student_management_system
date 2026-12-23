import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import student360Service from '../../services/student360Service';
import {
  ArrowLeft,
  History,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  Loader2,
  AlertCircle,
  Award,
  RefreshCw,
} from 'lucide-react';

export default function RankingHistoryPage() {
  const [data, setData] = useState(null);
  const [period, setPeriod] = useState('');
  const [comparePeriod, setComparePeriod] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const params = {};
        if (period) params.period = period;
        if (comparePeriod) params.comparePeriod = comparePeriod;
        const res = await student360Service.getRankingHistory(params);
        if (!active) return;
        setData(res?.data && typeof res.data === 'object' ? res.data : null);
        setError('');
      } catch (err) {
        if (!active) return;
        setError(err.response?.data?.message || err.message || 'Failed to load ranking history');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [period, comparePeriod, retryTick]);

  const handleRetry = () => {
    setLoading(true);
    setError('');
    setRetryTick((t) => t + 1);
  };

  const periods = Array.isArray(data?.availablePeriods) ? data.availablePeriods : [];
  const comparisons = Array.isArray(data?.comparisons) ? data.comparisons : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/student360/rankings"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-700 hover:underline mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Rankings</span>
          </Link>
          <h1 className="text-xl font-bold text-brand-900 flex items-center gap-2">
            <History className="h-5 w-5 text-brand-700" />
            <span>Ranking History &amp; Movement</span>
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Compare genuine persisted evaluation snapshots over time to track rank movement and progress
          </p>
        </div>

        {periods.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={period || data?.currentPeriod || ''}
              onChange={(e) => setPeriod(e.target.value)}
              className="rounded-lg border border-brand-200 bg-white px-3 py-1.5 font-mono text-xs"
            >
              {periods.map((p) => (
                <option key={p} value={p}>Current: {p}</option>
              ))}
            </select>
            <span className="text-slate-400">vs</span>
            <select
              value={comparePeriod || data?.previousPeriod || ''}
              onChange={(e) => setComparePeriod(e.target.value)}
              className="rounded-lg border border-brand-200 bg-white px-3 py-1.5 font-mono text-xs"
            >
              <option value="">Previous Snapshot</option>
              {periods.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
        )}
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

      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-brand-700" />
        </div>
      ) : periods.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white p-12 text-center">
          <History className="mx-auto h-10 w-10 text-slate-300 mb-3" />
          <p className="text-sm font-semibold text-brand-900">No historical snapshots yet</p>
          <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
            Historical rankings are never fabricated from today&apos;s data. Super Admin can capture evaluation period snapshots in Ranking Settings.
          </p>
          <Link
            to="/student360/rankings/settings"
            className="mt-4 inline-flex items-center rounded-lg bg-brand-700 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-800"
          >
            Go to Ranking Settings
          </Link>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-brand-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-brand-200 bg-brand-50 font-semibold text-brand-800">
                <tr>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">University / Section</th>
                  <th className="py-3 px-4">Current Rank</th>
                  <th className="py-3 px-4">Prev Rank</th>
                  <th className="py-3 px-4">Movement</th>
                  <th className="py-3 px-4">Score Change</th>
                  <th className="py-3 px-4">Assessment Δ</th>
                  <th className="py-3 px-4">New Achievements</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {comparisons.map((row, idx) => (
                  <tr key={row.student?._id || `hist-${idx}`} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-brand-900">{row.student?.name || 'Unknown Student'}</p>
                      <p className="text-[10px] font-mono text-slate-500">{row.student?.rollNumber || '—'}</p>
                    </td>
                    <td className="py-3 px-4 text-[11px] text-slate-600">
                      {row.university?.code} &bull; {row.section?.name}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold">
                      {row.currentRank ? `#${row.currentRank}` : 'Unranked'}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-500">
                      {row.previousRank ? `#${row.previousRank}` : '—'}
                    </td>
                    <td className="py-3 px-4">
                      {row.rankMovement === null ? (
                        <span className="text-slate-400">—</span>
                      ) : row.rankMovement > 0 ? (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-700">
                          <ArrowUpRight className="h-3 w-3" /> +{row.rankMovement}
                        </span>
                      ) : row.rankMovement < 0 ? (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-red-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-red-700">
                          <ArrowDownRight className="h-3 w-3" /> {row.rankMovement}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5 text-slate-500 text-[11px]">
                          <Minus className="h-3 w-3" /> 0
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono">
                      <span className="font-semibold">{row.currentScore ?? '—'}</span>
                      {row.scoreDelta !== null && (
                        <span
                          className={`ml-1.5 text-[10px] font-semibold ${
                            row.scoreDelta > 0
                              ? 'text-emerald-700'
                              : row.scoreDelta < 0
                              ? 'text-red-600'
                              : 'text-slate-400'
                          }`}
                        >
                          ({row.scoreDelta > 0 ? `+${row.scoreDelta}` : row.scoreDelta})
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px]">
                      {row.assessmentDelta !== null
                        ? row.assessmentDelta > 0
                          ? `+${row.assessmentDelta}`
                          : row.assessmentDelta
                        : '—'}
                    </td>
                    <td className="py-3 px-4">
                      {row.newAchievements > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          <Award className="h-3 w-3" /> +{row.newAchievements}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
