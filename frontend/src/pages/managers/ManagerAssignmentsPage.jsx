import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import managerService from '../../services/managerService';
import UniversitySectionSelector from '../../components/common/UniversitySectionSelector';
import {
  ArrowLeft,
  Save,
  Loader2,
  AlertCircle,
  CheckCircle2,
  SlidersHorizontal,
} from 'lucide-react';

export default function ManagerAssignmentsPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [manager, setManager] = useState(null);
  const [assignedUniversities, setAssignedUniversities] = useState([]);
  const [assignedSections, setAssignedSections] = useState([]);
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [initialUniversities, setInitialUniversities] = useState([]);
  const [initialSectionUniversityMap, setInitialSectionUniversityMap] = useState({});

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const res = await managerService.getManagerAssignments(id);
        setManager(res.data);
        const secUniMap = {};
        (res.data.assignedSections || []).forEach((s) => {
          const sId = s?._id || s;
          const uId = s?.university?._id || s?.university;
          if (sId && uId) secUniMap[String(sId)] = String(uId);
        });
        setInitialSectionUniversityMap(secUniMap);
        setInitialUniversities(
          (res.data.assignedUniversities || []).filter((u) => u && typeof u === 'object' && u._id)
        );
        setAssignedUniversities((res.data.assignedUniversities || []).map((u) => u._id || u));
        setAssignedSections((res.data.assignedSections || []).map((s) => s._id || s));
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load assignments');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      setError('');
      await managerService.updateManagerAssignments(id, {
        assignedUniversities,
        assignedSections,
        reason,
      });
      setSuccess('University and section assignments saved successfully');
      setTimeout(() => navigate(`/managers/${id}`), 900);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update assignments');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-brand-700" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <Link
          to={`/managers/${id}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Manager Profile</span>
        </Link>
      </div>

      <div>
        <h1 className="text-xl font-bold text-brand-900">
          University &amp; Section Assignments
        </h1>
        <p className="mt-0.5 text-xs text-slate-500">
          Managing scope for <span className="font-semibold text-brand-900">{manager?.name}</span> ({manager?.email}). Shared management of universities across multiple Managers is supported.
        </p>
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

      <form
        onSubmit={handleSave}
        className="overflow-hidden rounded-xl border border-brand-200 bg-white shadow-xs"
      >
        <div className="border-b border-brand-100 bg-brand-50/70 px-5 py-3.5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-brand-900">
            <SlidersHorizontal className="h-4 w-4 text-brand-700" />
            <span>Cascading University &amp; Section Scope</span>
          </h2>
        </div>

        <div className="p-5 space-y-5">
          <UniversitySectionSelector
            selectedUniversities={assignedUniversities}
            selectedSections={assignedSections}
            initialUniversities={initialUniversities}
            initialSectionUniversityMap={initialSectionUniversityMap}
            onChange={({ assignedUniversities: nextU, assignedSections: nextS }) => {
              setAssignedUniversities(nextU);
              setAssignedSections(nextS);
            }}
            sectionOptionalHint="Leave sections unselected to grant access to all sections of the selected university."
          />

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Audit Reason (Optional)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Added Campus B for Spring semester oversight"
              className="w-full rounded-lg border border-brand-200 px-3 py-2 text-xs text-slate-900 focus:border-brand-700 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-brand-100 bg-brand-50/60 px-5 py-3.5">
          <Link
            to={`/managers/${id}`}
            className="rounded-lg border border-brand-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-5 py-2 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-60 cursor-pointer"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            <span>Save Assignments</span>
          </button>
        </div>
      </form>
    </div>
  );
}
