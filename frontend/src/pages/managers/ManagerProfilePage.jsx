import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import managerService from '../../services/managerService';
import {
  ArrowLeft,
  Building2,
  Layers,
  UserCheck,
  GraduationCap,
  Edit2,
  SlidersHorizontal,
  Shield,
  Loader2,
  AlertCircle,
  Clock,
} from 'lucide-react';

export default function ManagerProfilePage() {
  const { id } = useParams();
  const [manager, setManager] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const res = await managerService.getManagerById(id);
        setManager(res.data);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load manager profile');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-brand-700" />
      </div>
    );
  }

  if (error || !manager) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-xs text-red-700 flex items-center gap-2">
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span>{error || 'Manager not found'}</span>
      </div>
    );
  }

  const perms = Object.entries(manager.managerPermissions || {}).filter(([, val]) => Boolean(val));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/managers"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Managers</span>
        </Link>
        <div className="flex items-center gap-2">
          <Link
            to={`/managers/${manager._id}/assignments`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Manage Assignments</span>
          </Link>
          <Link
            to={`/managers/${manager._id}/edit`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-800"
          >
            <Edit2 className="h-3.5 w-3.5" />
            <span>Edit Manager</span>
          </Link>
        </div>
      </div>

      {/* Header Card */}
      <div className="rounded-xl border border-brand-200 bg-white p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-700 text-amber-300 font-bold text-xl">
            {(manager.name || 'M').charAt(0).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-brand-900">{manager.name}</h1>
              <span className="rounded-full bg-brand-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-brand-800">
                Manager
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${
                  manager.status === 'active'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border border-slate-200'
                }`}
              >
                {manager.status}
              </span>
            </div>
            <p className="text-xs font-mono text-slate-500 mt-0.5">{manager.email}</p>
            <p className="text-xs text-slate-500 mt-0.5">
              Phone: {manager.phone || '—'} &bull; Last login:{' '}
              {manager.lastLoginAt ? new Date(manager.lastLoginAt).toLocaleString() : 'Never'}
            </p>
          </div>
        </div>
      </div>

      {/* Scope Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Universities', val: manager.metrics?.universitiesCount || 0, icon: Building2 },
          { label: 'Sections', val: manager.metrics?.sectionsCount || 0, icon: Layers },
          { label: 'Success Coaches', val: manager.metrics?.coachesCount || 0, icon: UserCheck },
          { label: 'Students in Scope', val: manager.metrics?.studentsCount || 0, icon: GraduationCap },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="rounded-xl border border-brand-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>{card.label}</span>
                <Icon className="h-4 w-4 text-brand-700" />
              </div>
              <p className="mt-1.5 text-2xl font-bold text-brand-900">{card.val}</p>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Assigned Universities & Permissions */}
        <div className="rounded-xl border border-brand-200 bg-white p-5 shadow-xs space-y-4">
          <h2 className="text-sm font-semibold text-brand-900 flex items-center gap-2">
            <Building2 className="h-4 w-4 text-brand-700" />
            <span>Assigned Universities</span>
          </h2>
          {manager.assignedUniversities?.length > 0 ? (
            <div className="space-y-2">
              {manager.assignedUniversities.map((u) => (
                <div
                  key={u._id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                >
                  <span className="font-semibold text-brand-900">{u.name}</span>
                  <span className="font-mono text-[11px] text-slate-500">{u.code}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400">No universities assigned yet.</p>
          )}

          <div className="border-t border-slate-100 pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2 flex items-center gap-1.5">
              <Shield className="h-3.5 w-3.5 text-brand-700" />
              <span>Enabled Manager Permissions</span>
            </h3>
            {perms.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {perms.map(([key]) => (
                  <span
                    key={key}
                    className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800"
                  >
                    {key}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">No permissions enabled.</p>
            )}
          </div>
        </div>

        {/* Success Coaches in Scope */}
        <div className="rounded-xl border border-brand-200 bg-white p-5 shadow-xs space-y-3">
          <h2 className="text-sm font-semibold text-brand-900 flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-brand-700" />
            <span>Success Coaches Under Scope ({manager.coaches?.length || 0})</span>
          </h2>
          {manager.coaches?.length > 0 ? (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {manager.coaches.map((c) => (
                <div
                  key={c._id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-xs hover:bg-slate-50"
                >
                  <div>
                    <p className="font-semibold text-brand-900">{c.name}</p>
                    <p className="text-[11px] text-slate-500 font-mono">{c.email}</p>
                  </div>
                  <Link
                    to={`/coaches/${c._id}/edit`}
                    className="text-[11px] font-semibold text-brand-700 hover:underline"
                  >
                    Manage
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400">No Success Coaches currently assigned within this Manager&apos;s universities.</p>
          )}
        </div>
      </div>

      {/* Audit History */}
      <div className="rounded-xl border border-brand-200 bg-white p-5 shadow-xs">
        <h2 className="text-sm font-semibold text-brand-900 flex items-center gap-2 mb-3">
          <Clock className="h-4 w-4 text-brand-700" />
          <span>Recent Audit History</span>
        </h2>
        {manager.auditLogs?.length > 0 ? (
          <div className="divide-y divide-slate-100 text-xs">
            {manager.auditLogs.map((log) => (
              <div key={log._id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <span className="font-semibold text-brand-900 capitalize">
                    {log.action.replace(/_/g, ' ')}
                  </span>
                  <span className="text-slate-500"> by {log.actor?.name || 'Admin'}</span>
                  {log.reason && <p className="text-[11px] text-slate-400 mt-0.5">{log.reason}</p>}
                </div>
                <span className="text-[11px] text-slate-400">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400">No audit entries recorded yet.</p>
        )}
      </div>
    </div>
  );
}
