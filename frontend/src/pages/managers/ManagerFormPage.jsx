import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import managerService from '../../services/managerService';
import UniversitySectionSelector from '../../components/common/UniversitySectionSelector';
import {
  Shield,
  ArrowLeft,
  Save,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';

const MANAGER_PERMISSION_OPTIONS = [
  { key: 'manageCoaches', label: 'Manage Success Coaches', desc: 'Create and edit Success Coaches within assigned universities.' },
  { key: 'assignCoachSections', label: 'Assign Coach Sections', desc: 'Assign Success Coaches to authorized universities and sections.' },
  { key: 'manageStudents', label: 'Manage Students & Profiles', desc: 'Add, edit, or deactivate students and update Student 360° profiles in scope.' },
  { key: 'viewRankings', label: 'View Student Rankings', desc: 'Access university-wise and section-wise student performance rankings.' },
  { key: 'manageAssessments', label: 'Manage Assessments', desc: 'Create assessments and record scores for students under scope.' },
  { key: 'manageShortlists', label: 'Manage Student Shortlists', desc: 'Create and manage student shortlists for leadership meetings.' },
  { key: 'viewBehavioralConcerns', label: 'View Behavioural Concerns', desc: 'Access authorized management-only behavioural observations.' },
  { key: 'exportReports', label: 'Export Authorized Reports', desc: 'Export attendance and Student 360° Excel reports within scope.' },
];

export default function ManagerFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [initialUniversities, setInitialUniversities] = useState([]);
  const [initialSectionUniversityMap, setInitialSectionUniversityMap] = useState({});

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    status: 'active',
    assignedUniversities: [],
    assignedSections: [],
    managerPermissions: {
      manageCoaches: true,
      assignCoachSections: true,
      manageStudents: false,
      viewRankings: true,
      exportReports: true,
      viewBehavioralConcerns: false,
      manageAssessments: true,
      manageShortlists: true,
    },
  });

  useEffect(() => {
    if (!isEdit) return;
    const load = async () => {
      try {
        setLoading(true);
        const res = await managerService.getManagerById(id);
        const m = res.data;
        const secUniMap = {};
        (m.assignedSections || []).forEach((s) => {
          const sId = s?._id || s;
          const uId = s?.university?._id || s?.university;
          if (sId && uId) secUniMap[String(sId)] = String(uId);
        });
        setInitialSectionUniversityMap(secUniMap);
        setInitialUniversities(
          (m.assignedUniversities || []).filter((u) => u && typeof u === 'object' && u._id)
        );
        setFormData({
          name: m.name || '',
          email: m.email || '',
          phone: m.phone || '',
          password: '',
          status: m.status || 'active',
          assignedUniversities: (m.assignedUniversities || []).map((u) => u._id || u),
          assignedSections: (m.assignedSections || []).map((s) => s._id || s),
          managerPermissions: {
            manageCoaches: Boolean(m.managerPermissions?.manageCoaches),
            assignCoachSections: Boolean(m.managerPermissions?.assignCoachSections),
            manageStudents: Boolean(m.managerPermissions?.manageStudents),
            viewRankings: Boolean(m.managerPermissions?.viewRankings),
            exportReports: Boolean(m.managerPermissions?.exportReports),
            viewBehavioralConcerns: Boolean(m.managerPermissions?.viewBehavioralConcerns),
            manageAssessments: Boolean(m.managerPermissions?.manageAssessments),
            manageShortlists: Boolean(m.managerPermissions?.manageShortlists),
          },
        });
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load manager');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id, isEdit]);

  const togglePermission = (key) => {
    setFormData((prev) => ({
      ...prev,
      managerPermissions: {
        ...prev.managerPermissions,
        [key]: !prev.managerPermissions[key],
      },
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      setError('');
      const payload = { ...formData };
      if (isEdit && !payload.password) delete payload.password;

      if (isEdit) {
        await managerService.updateManager(id, payload);
        setSuccess('Manager updated successfully');
      } else {
        await managerService.createManager(payload);
        setSuccess('Manager account created successfully');
      }

      setTimeout(() => navigate('/managers'), 900);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save manager');
    } finally {
      setSubmitting(false);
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
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <nav className="flex items-center gap-2 text-xs text-slate-500">
          <Link to="/dashboard" className="hover:text-brand-900">Dashboard</Link>
          <span>/</span>
          <Link to="/managers" className="hover:text-brand-900">Managers</Link>
          <span>/</span>
          <span className="font-semibold text-brand-900">
            {isEdit ? `Edit ${formData.name || 'Manager'}` : 'Create Manager'}
          </span>
        </nav>

        <Link
          to="/managers"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Managers</span>
        </Link>
      </div>

      <div>
        <h1 className="text-xl font-bold text-brand-900">
          {isEdit ? 'Edit Manager Account' : 'Create New Manager'}
        </h1>
        <p className="mt-0.5 text-xs text-slate-500">
          Assign multiple universities (shared management supported), optionally narrow sections, and configure permissions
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
        onSubmit={handleSubmit}
        className="overflow-hidden rounded-xl border border-brand-200 bg-white shadow-xs"
      >
        <div className="border-b border-brand-100 bg-brand-50/70 px-5 py-3.5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-brand-900">
            <Shield className="h-4 w-4 text-brand-700" />
            <span>Manager Details, Scope &amp; Permissions</span>
          </h2>
        </div>

        <div className="p-5 space-y-6">
          {/* 1. Basic Information */}
          <section>
            <h3 className="text-xs font-bold uppercase tracking-wider text-brand-800 mb-3">
              1. Account Information
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g., Priya Nair"
                  className="w-full rounded-lg border border-brand-200 px-3 py-2 text-xs text-slate-900 focus:border-brand-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email Address *</label>
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="manager@portal.edu"
                  className="w-full rounded-lg border border-brand-200 px-3 py-2 text-xs text-slate-900 focus:border-brand-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {isEdit ? 'New Password (optional)' : 'Password *'}
                </label>
                <input
                  type="password"
                  required={!isEdit}
                  minLength={6}
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  placeholder={isEdit ? '••••••••' : 'Minimum 6 characters'}
                  className="w-full rounded-lg border border-brand-200 px-3 py-2 text-xs text-slate-900 focus:border-brand-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
                <input
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-lg border border-brand-200 px-3 py-2 text-xs font-mono text-slate-900 focus:border-brand-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Account Status *</label>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  className="w-full rounded-lg border border-brand-200 px-3 py-2 text-xs text-slate-900 focus:border-brand-700 focus:outline-none"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>
          </section>

          {/* 2. University & Section Assignments */}
          <section className="border-t border-slate-100 pt-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-brand-800 mb-3">
              2. University &amp; Section Assignments
            </h3>
            <UniversitySectionSelector
              selectedUniversities={formData.assignedUniversities}
              selectedSections={formData.assignedSections}
              initialUniversities={initialUniversities}
              initialSectionUniversityMap={initialSectionUniversityMap}
              onChange={({ assignedUniversities, assignedSections }) =>
                setFormData((prev) => ({ ...prev, assignedUniversities, assignedSections }))
              }
              sectionOptionalHint="Leave sections unselected for a university to grant full access to all sections inside that university. Select specific sections to narrow this Manager's scope."
            />
          </section>

          {/* 3. Manager Permissions */}
          <section className="border-t border-slate-100 pt-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-brand-800 mb-3">
              3. Manager Permissions
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {MANAGER_PERMISSION_OPTIONS.map((perm) => (
                <label
                  key={perm.key}
                  className={`flex items-start gap-3 rounded-xl border p-3 text-xs cursor-pointer transition-colors ${
                    formData.managerPermissions[perm.key]
                      ? 'border-brand-700 bg-brand-50/60'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(formData.managerPermissions[perm.key])}
                    onChange={() => togglePermission(perm.key)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-600"
                  />
                  <div>
                    <p className="font-semibold text-brand-900">{perm.label}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">{perm.desc}</p>
                  </div>
                </label>
              ))}
            </div>
          </section>
        </div>

        <div className="flex items-center justify-between border-t border-brand-100 bg-brand-50/60 px-5 py-3.5">
          <Link
            to="/managers"
            className="rounded-lg border border-brand-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-5 py-2 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            <span>{isEdit ? 'Save Manager' : 'Create Manager'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
