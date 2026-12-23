import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import managerService from '../../services/managerService';
import universityService from '../../services/universityService';
import {
  Shield,
  Plus,
  Search,
  Edit2,
  Eye,
  Building2,
  Layers,
  UserCheck,
  GraduationCap,
  CheckCircle2,
  XCircle,
  Archive,
  AlertCircle,
  Loader2,
  SlidersHorizontal,
} from 'lucide-react';

export default function ManagerListPage() {
  const [managers, setManagers] = useState([]);
  const [universities, setUniversities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [universityFilter, setUniversityFilter] = useState('');

  const fetchData = useCallback(async (searchOverride = search) => {
    try {
      setLoading(true);
      const params = {};
      if (searchOverride) params.search = searchOverride;
      if (statusFilter) params.status = statusFilter;
      if (statusFilter === 'archived') params.includeArchived = 'true';
      if (universityFilter) params.university = universityFilter;

      const [mgrRes, uniRes] = await Promise.all([
        managerService.getManagers(params),
        universityService.getUniversities(),
      ]);

      setManagers(mgrRes.data || []);
      setUniversities(uniRes.data || []);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load managers');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, universityFilter, search]);

  useEffect(() => {
    let active = true;
    const params = {};
    if (statusFilter) params.status = statusFilter;
    if (statusFilter === 'archived') params.includeArchived = 'true';
    if (universityFilter) params.university = universityFilter;

    Promise.all([
      managerService.getManagers(params),
      universityService.getUniversities(),
    ])
      .then(([mgrRes, uniRes]) => {
        if (!active) return;
        setManagers(mgrRes.data || []);
        setUniversities(uniRes.data || []);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.response?.data?.message || 'Failed to load managers');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [statusFilter, universityFilter]);

  const handleSearch = (e) => {
    e.preventDefault();
    fetchData();
  };

  const handleStatusChange = async (manager, nextStatus) => {
    try {
      await managerService.updateManagerStatus(manager._id, nextStatus);
      setSuccess(`${manager.name} marked as ${nextStatus}`);
      fetchData();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update status');
    }
  };

  const activeCount = managers.filter((m) => m.status === 'active').length;
  const totalAssignedCoaches = managers.reduce((sum, m) => sum + (m.metrics?.coachesCount || 0), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-brand-900">Manager Management</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Create and manage multiple regional/university Managers with scoped permissions and shared campus assignments
          </p>
        </div>
        <Link
          to="/managers/create"
          className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-brand-800 transition-colors"
        >
          <Plus className="h-4 w-4" />
          <span>Add Manager</span>
        </Link>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-brand-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Managers</span>
            <Shield className="h-4 w-4 text-brand-700" />
          </div>
          <p className="mt-1 text-2xl font-bold text-brand-900">{managers.length}</p>
        </div>
        <div className="rounded-xl border border-brand-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Active Managers</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-1 text-2xl font-bold text-emerald-700">{activeCount}</p>
        </div>
        <div className="rounded-xl border border-brand-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Coaches Under Scope</span>
            <UserCheck className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-1 text-2xl font-bold text-brand-900">{totalAssignedCoaches}</p>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-brand-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between shadow-xs">
        <form onSubmit={handleSearch} className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search manager name, email, phone..."
            className="w-full rounded-lg border border-brand-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-brand-700 focus:outline-none"
          />
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={universityFilter}
            onChange={(e) => setUniversityFilter(e.target.value)}
            className="rounded-lg border border-brand-200 bg-white py-1.5 px-3 text-xs text-slate-800 focus:border-brand-700 focus:outline-none"
          >
            <option value="">All Universities</option>
            {universities.map((u) => (
              <option key={u._id} value={u._id}>
                {u.name} ({u.code})
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-brand-200 bg-white py-1.5 px-3 text-xs text-slate-800 focus:border-brand-700 focus:outline-none"
          >
            <option value="">Active &amp; Inactive</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
            <option value="archived">Archived</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-brand-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-brand-200 bg-brand-50 font-semibold text-brand-800">
              <tr>
                <th className="py-3 px-4">Manager</th>
                <th className="py-3 px-4">Phone</th>
                <th className="py-3 px-4">Assigned Universities</th>
                <th className="py-3 px-4">Scope (Sec / Coaches / Students)</th>
                <th className="py-3 px-4">Created / Last Login</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    <Loader2 className="mx-auto h-6 w-6 animate-spin text-brand-700" />
                    <span className="mt-2 block text-xs">Loading managers...</span>
                  </td>
                </tr>
              ) : managers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    <Shield className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="mt-2 text-xs font-medium">No managers found</p>
                    <Link
                      to="/managers/create"
                      className="mt-2 inline-block text-xs font-semibold text-brand-700 hover:underline"
                    >
                      Create your first Manager account
                    </Link>
                  </td>
                </tr>
              ) : (
                managers.map((m) => (
                  <tr key={m._id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-brand-800 font-bold text-xs">
                          {(m.name || 'M').charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <Link
                            to={`/managers/${m._id}`}
                            className="font-semibold text-brand-900 hover:text-brand-700 hover:underline"
                          >
                            {m.name}
                          </Link>
                          <p className="text-[11px] font-mono text-slate-500">{m.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                      {m.phone || '—'}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {m.assignedUniversities?.length > 0 ? (
                          m.assignedUniversities.map((u) => (
                            <span
                              key={u._id || u}
                              className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-brand-800"
                            >
                              <Building2 className="h-3 w-3 text-slate-400" />
                              {u.code || u.name}
                            </span>
                          ))
                        ) : (
                          <span className="text-[11px] italic text-slate-400">Unassigned</span>
                        )}
                      </div>
                      {m.assignedSections?.length > 0 && (
                        <p className="mt-1 text-[10px] text-amber-700 font-medium">
                          Narrowed to {m.assignedSections.length} section(s)
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3 text-[11px] font-medium text-slate-700">
                        <span className="inline-flex items-center gap-1" title="Sections">
                          <Layers className="h-3 w-3 text-slate-400" />
                          {m.metrics?.sectionsCount || 0}
                        </span>
                        <span className="inline-flex items-center gap-1" title="Success Coaches">
                          <UserCheck className="h-3 w-3 text-brand-600" />
                          {m.metrics?.coachesCount || 0}
                        </span>
                        <span className="inline-flex items-center gap-1" title="Students">
                          <GraduationCap className="h-3 w-3 text-emerald-600" />
                          {m.metrics?.studentsCount || 0}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-[11px] text-slate-600">
                      <p>
                        Created:{' '}
                        {m.createdAt ? new Date(m.createdAt).toLocaleDateString() : '—'}
                      </p>
                      <p className="text-slate-400">
                        Last login:{' '}
                        {m.lastLoginAt ? new Date(m.lastLoginAt).toLocaleDateString() : 'Never'}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${
                          m.status === 'active'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : m.status === 'archived'
                            ? 'border-slate-300 bg-slate-100 text-slate-600'
                            : 'border-amber-200 bg-amber-50 text-amber-800'
                        }`}
                      >
                        {m.status === 'active' ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : m.status === 'archived' ? (
                          <Archive className="h-3 w-3" />
                        ) : (
                          <XCircle className="h-3 w-3" />
                        )}
                        {m.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          to={`/managers/${m._id}`}
                          className="rounded p-1.5 text-slate-600 hover:bg-slate-100"
                          title="View Manager Profile"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Link>
                        <Link
                          to={`/managers/${m._id}/assignments`}
                          className="rounded p-1.5 text-amber-700 hover:bg-amber-50"
                          title="Manage University Assignments"
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                        </Link>
                        <Link
                          to={`/managers/${m._id}/edit`}
                          className="rounded p-1.5 text-brand-700 hover:bg-brand-50"
                          title="Edit Manager"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </Link>
                        {m.status === 'active' ? (
                          <button
                            onClick={() => handleStatusChange(m, 'inactive')}
                            className="rounded px-2 py-1 text-[10px] font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            Deactivate
                          </button>
                        ) : m.status === 'inactive' ? (
                          <>
                            <button
                              onClick={() => handleStatusChange(m, 'active')}
                              className="rounded px-2 py-1 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                            >
                              Activate
                            </button>
                            <button
                              onClick={() => handleStatusChange(m, 'archived')}
                              className="rounded px-2 py-1 text-[10px] font-semibold text-slate-500 hover:bg-slate-100 cursor-pointer"
                            >
                              Archive
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() => handleStatusChange(m, 'active')}
                            className="rounded px-2 py-1 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                          >
                            Restore
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
