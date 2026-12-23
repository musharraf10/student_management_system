import { useState, useEffect, useMemo } from 'react';
import managerService from '../../services/managerService';
import student360Service from '../../services/student360Service';
import api from '../../services/api';
import {
  ScrollText,
  Search,
  RefreshCw,
  Loader2,
  AlertCircle,
  Shield,
  Sparkles,
  CalendarCheck,
} from 'lucide-react';

const TABS = [
  { id: 'management', label: 'Management & Assignments', icon: Shield },
  { id: 'student360', label: 'Student 360° Activity', icon: Sparkles },
  { id: 'attendance', label: 'Attendance Modifications', icon: CalendarCheck },
];

export default function AuditLogsPage() {
  const [activeTab, setActiveTab] = useState('management');
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        let data = [];
        if (activeTab === 'management') {
          const res = await managerService.getAuditLogs({ limit: 150 });
          data = res.data || [];
        } else if (activeTab === 'student360') {
          const res = await student360Service.getAuditLogs({ limit: 150 });
          data = res.data || [];
        } else {
          const res = await api.get('/attendance/audit-logs', { params: { limit: 150 } });
          data = res.data?.data || [];
        }
        if (active) {
          setLogs(data);
          setError('');
        }
      } catch (err) {
        if (active) {
          setError(err.response?.data?.message || 'Failed to load audit logs');
          setLogs([]);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [activeTab, refreshTick]);

  const handleTabChange = (tabId) => {
    if (tabId === activeTab) return;
    setLoading(true);
    setError('');
    setActiveTab(tabId);
  };

  const handleRefresh = () => {
    setLoading(true);
    setRefreshTick((t) => t + 1);
  };

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter((log) => {
      const text = [
        log.actor?.name,
        log.actor?.email,
        log.updatedBy?.name,
        log.targetUser?.name,
        log.targetUser?.email,
        log.student?.name,
        log.student?.rollNumber,
        log.targetEntity,
        log.entityType,
        log.action,
        log.actionType,
        log.reason,
        log.previousStatus,
        log.newStatus,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return text.includes(q);
    });
  }, [logs, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-brand-900 flex items-center gap-2">
            <ScrollText className="h-5 w-5 text-brand-700" />
            <span>System Audit Logs</span>
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Immutable audit trail across Manager administration, Coach assignments, Ranking settings, Student 360°, and Attendance updates
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-white px-3.5 py-2 text-xs font-semibold text-brand-800 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabChange(tab.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-brand-700 text-white shadow-xs'
                  : 'border border-brand-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-brand-900'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${active ? 'text-amber-300' : 'text-slate-400'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Search Bar */}
      <div className="rounded-xl border border-brand-200 bg-white p-3.5 shadow-xs flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by actor, target, action, student, or reason..."
            className="w-full rounded-lg border border-brand-200 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-brand-700 focus:outline-none"
          />
        </div>
        <span className="text-[11px] font-medium text-slate-500">
          {filteredLogs.length} record{filteredLogs.length === 1 ? '' : 's'}
        </span>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Logs Table */}
      <div className="overflow-hidden rounded-xl border border-brand-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-brand-200 bg-brand-50 font-semibold text-brand-800">
              <tr>
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Entity / Target</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Details / Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    <Loader2 className="mx-auto h-6 w-6 animate-spin text-brand-700" />
                    <span className="mt-2 block text-xs">Loading audit logs...</span>
                  </td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    <ScrollText className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="mt-2 text-xs">No audit log entries found.</p>
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const actor = log.actor || log.updatedBy;
                  const entity = log.targetEntity || log.entityType || 'attendance';
                  const action = log.action || log.actionType || 'update';
                  const targetLabel =
                    log.targetUser?.name ||
                    (log.student?.name
                      ? `${log.student.name}${log.student.rollNumber ? ` (${log.student.rollNumber})` : ''}`
                      : entity.replace(/_/g, ' '));
                  const details =
                    log.reason ||
                    (log.previousStatus || log.newStatus
                      ? `${log.previousStatus || 'none'} → ${log.newStatus || ''}`
                      : log.changedFields?.length > 0
                      ? `Changed: ${log.changedFields.join(', ')}`
                      : '—');

                  return (
                    <tr key={log._id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-brand-900">{actor?.name || 'System'}</p>
                        <p className="text-[10px] text-slate-500 font-mono">
                          {actor?.email || log.actorRole || ''}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900 capitalize">{targetLabel}</p>
                        <p className="text-[10px] uppercase tracking-wider text-slate-400">
                          {entity.replace(/_/g, ' ')}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex rounded-full border border-brand-200 bg-brand-50 px-2.5 py-0.5 text-[10px] font-semibold capitalize text-brand-800">
                          {action.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[11px] text-slate-600 max-w-sm">
                        {details}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
