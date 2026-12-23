import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import coachService from '../../services/coachService';
import UniversitySectionSelector from '../../components/common/UniversitySectionSelector';
import { useAuth } from '../../context/AuthContext';
import {
  Users,
  ArrowLeft,
  Save,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';

export default function CoachFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { isSuperAdmin, hasManagerPermission } = useAuth();
  const canManage = isSuperAdmin || hasManagerPermission('manageCoaches');
  const canAssign = isSuperAdmin || hasManagerPermission('assignCoachSections');

  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [initialUniversities, setInitialUniversities] = useState([]);
  const [initialSectionUniversityMap, setInitialSectionUniversityMap] = useState({});

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    status: 'active',
    assignedUniversities: [],
    assignedSections: [],
    permissions: {
      addStudents: false,
      editStudents: false,
      deleteStudents: false,
      editAttendance: false,
      exportReports: false,
      viewStudent360: false,
      editStudent360Profile: false,
      addStudent360Observations: false,
      viewBehavioralConcerns: false,
      manageAssessments: false,
      manageShortlists: false,
      exportStudent360Reports: false,
    },
  });

  // Load existing coach if editing
  useEffect(() => {
    if (!isEdit) return;
    const loadCoach = async () => {
      try {
        setLoading(true);
        const res = await coachService.getCoachById(id);
        const c = res.data;
        const secUniMap = {};
        (c.assignedSections || []).forEach((s) => {
          const sId = s?._id || s;
          const uId = s?.university?._id || s?.university;
          if (sId && uId) secUniMap[String(sId)] = String(uId);
        });
        setInitialSectionUniversityMap(secUniMap);
        setInitialUniversities(
          (c.assignedUniversities || []).filter((u) => u && typeof u === 'object' && u._id)
        );
        setFormData({
          name: c.name || '',
          email: c.email || '',
          password: '',
          phone: c.phone || '',
          status: c.status || 'active',
          assignedUniversities: (c.assignedUniversities || []).map((u) => u._id || u),
          assignedSections: (c.assignedSections || []).map((s) => s._id || s),
          permissions: {
            addStudents: Boolean(c.permissions?.addStudents),
            editStudents: Boolean(c.permissions?.editStudents),
            deleteStudents: Boolean(c.permissions?.deleteStudents),
            editAttendance: Boolean(c.permissions?.editAttendance),
            exportReports: Boolean(c.permissions?.exportReports),
            viewStudent360: Boolean(c.permissions?.viewStudent360),
            editStudent360Profile: Boolean(c.permissions?.editStudent360Profile),
            addStudent360Observations: Boolean(c.permissions?.addStudent360Observations),
            viewBehavioralConcerns: Boolean(c.permissions?.viewBehavioralConcerns),
            manageAssessments: Boolean(c.permissions?.manageAssessments),
            manageShortlists: Boolean(c.permissions?.manageShortlists),
            exportStudent360Reports: Boolean(c.permissions?.exportStudent360Reports),
          },
        });
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load coach details');
      } finally {
        setLoading(false);
      }
    };
    loadCoach();
  }, [id, isEdit]);

  const handlePermissionToggle = (permKey) => {
    setFormData((prev) => ({
      ...prev,
      permissions: {
        ...prev.permissions,
        [permKey]: !prev.permissions[permKey],
      },
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canManage && !canAssign) {
      setError('You do not have permission to manage Success Coach accounts');
      return;
    }

    try {
      setSubmitting(true);
      setError('');

      if (isEdit && !canManage && canAssign) {
        await coachService.updateCoachAssignments(id, {
          assignedUniversities: formData.assignedUniversities,
          assignedSections: formData.assignedSections,
        });
        setSuccess('Coach university and section assignments updated successfully');
      } else {
        const payload = { ...formData };
        if (isEdit && !payload.password) delete payload.password;

        if (isEdit) {
          await coachService.updateCoach(id, payload);
          setSuccess('Coach profile and assignments updated successfully');
        } else {
          await coachService.createCoach(payload);
          setSuccess('Success Coach registered successfully');
        }
      }

      setTimeout(() => navigate('/coaches'), 900);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save coach profile');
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
      {/* Breadcrumbs */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <nav className="flex items-center gap-2 text-xs text-slate-500">
          <Link to="/dashboard" className="hover:text-brand-900">Dashboard</Link>
          <span>/</span>
          <Link to="/coaches" className="hover:text-brand-900">Success Coaches</Link>
          <span>/</span>
          <span className="font-semibold text-brand-900">
            {isEdit ? `Edit ${formData.name || 'Coach'}` : 'Register Success Coach'}
          </span>
        </nav>

        <Link
          to="/coaches"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Coaches Directory</span>
        </Link>
      </div>

      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-brand-900">
          {isEdit ? 'Edit Success Coach Profile' : 'Register New Success Coach'}
        </h1>
        <p className="mt-0.5 text-xs text-slate-500">
          {isSuperAdmin
            ? 'Configure institutional assignments using university-first cascading selection and granular capabilities'
            : 'Assign authorized universities and sections within your Manager scope'}
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{success}</span>
        </div>
      )}

      {/* Form Card */}
      <form
        onSubmit={handleSubmit}
        className="overflow-hidden rounded-xl border border-brand-200 bg-white shadow-xs"
      >
        <div className="border-b border-brand-100 bg-brand-50/60 p-4">
          <h2 className="text-sm font-semibold text-brand-900 flex items-center gap-2">
            <Users className="h-4 w-4 text-brand-700" />
            <span>Success Coach Information &amp; Assignments</span>
          </h2>
        </div>

        <div className="p-5 space-y-6">
          {/* 1. Account Details */}
          <div>
            <h3 className="text-xs font-bold text-brand-900 uppercase tracking-wider mb-3">
              1. Basic Account Information
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  disabled={isEdit && !canManage}
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g., Prof. K. Ramesh"
                  className="block w-full rounded-lg border border-brand-200 bg-white py-2 px-3 text-xs text-brand-900 focus:border-brand-700 focus:outline-none disabled:bg-slate-50"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email Address (Login Username) *
                </label>
                <input
                  type="email"
                  required
                  disabled={isEdit && !canManage}
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="ramesh@portal.edu"
                  className="block w-full rounded-lg border border-brand-200 bg-white py-2 px-3 text-xs text-brand-900 focus:border-brand-700 focus:outline-none disabled:bg-slate-50"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {isEdit ? 'New Password (Leave blank to keep existing)' : 'Password *'}
                </label>
                <input
                  type="password"
                  required={!isEdit}
                  disabled={isEdit && !canManage}
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  placeholder={isEdit ? '••••••••' : 'Minimum 6 characters'}
                  className="block w-full rounded-lg border border-brand-200 bg-white py-2 px-3 text-xs text-brand-900 focus:border-brand-700 focus:outline-none disabled:bg-slate-50"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
                <input
                  type="tel"
                  disabled={isEdit && !canManage}
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="e.g., 9876543210"
                  className="block w-full rounded-lg border border-brand-200 bg-white py-2 px-3 text-xs font-mono text-brand-900 focus:border-brand-700 focus:outline-none disabled:bg-slate-50"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Status *</label>
                <select
                  disabled={isEdit && !canManage}
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  className="block w-full rounded-lg border border-brand-200 bg-white py-2 px-3 text-xs text-brand-900 focus:border-brand-700 focus:outline-none disabled:bg-slate-50"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>
          </div>

          {/* 2. Data Isolation & University-First Cascading Assignments */}
          <div className="border-t border-slate-100 pt-5">
            <h3 className="text-xs font-bold text-brand-900 uppercase tracking-wider mb-1">
              2. Data Isolation &amp; Institutional Assignments
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Search and select universities first, then assign sections independently per university. Removing a university automatically removes its section assignments.
            </p>

            <UniversitySectionSelector
              selectedUniversities={formData.assignedUniversities}
              selectedSections={formData.assignedSections}
              initialUniversities={initialUniversities}
              initialSectionUniversityMap={initialSectionUniversityMap}
              disabled={!canAssign && !canManage}
              onChange={({ assignedUniversities, assignedSections }) =>
                setFormData((prev) => ({
                  ...prev,
                  assignedUniversities,
                  assignedSections,
                }))
              }
            />
          </div>

          {/* 3. Granular Role Permissions */}
          {canManage && (
            <div className="border-t border-slate-100 pt-5">
              <h3 className="text-xs font-bold text-brand-900 uppercase tracking-wider mb-3">
                3. Granular Capabilities &amp; Feature Permissions
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { key: 'addStudents', label: 'Add New Students', desc: 'Register single students or import Excel rosters.' },
                  { key: 'editStudents', label: 'Edit Student Profiles', desc: 'Modify contact details, phone numbers, and active status.' },
                  { key: 'editAttendance', label: 'Edit Submitted Attendance', desc: 'Modify submitted attendance with audit justification.' },
                  { key: 'exportReports', label: 'Export Excel Reports', desc: 'Download monthly attendance matrices and summaries.' },
                  { key: 'deleteStudents', label: 'Deactivate / Restore Students', desc: 'Soft-deactivate departing students while preserving history.' },
                ].map((perm) => (
                  <label
                    key={perm.key}
                    className={`flex items-start gap-3 p-3 rounded-xl border text-xs cursor-pointer transition-colors ${
                      formData.permissions[perm.key]
                        ? 'border-brand-700 bg-brand-50/60'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(formData.permissions[perm.key])}
                      onChange={() => handlePermissionToggle(perm.key)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-600"
                    />
                    <div>
                      <p className="font-semibold text-brand-900">{perm.label}</p>
                      <p className="text-slate-500 text-[11px] mt-0.5">{perm.desc}</p>
                    </div>
                  </label>
                ))}
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100">
                <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700 mb-2.5">
                  Student 360° Module Permissions
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { key: 'viewStudent360', label: 'View Student 360°', desc: 'Open Student 360° directory and student profiles.' },
                    { key: 'editStudent360Profile', label: 'Edit 360° Profile & Skills', desc: 'Update profile, academics, skills, projects, and career readiness.' },
                    { key: 'addStudent360Observations', label: 'Add Observations & Evaluations', desc: 'Log classroom participation, observations, and monthly mentor evaluations.' },
                    ...(isSuperAdmin || hasManagerPermission('viewBehavioralConcerns')
                      ? [{ key: 'viewBehavioralConcerns', label: 'View Sensitive Concerns', desc: 'Access restricted management-only behavioral concern entries.' }]
                      : []),
                    { key: 'manageAssessments', label: 'Manage Assessments', desc: 'Create assessments and record student evaluation scores.' },
                    { key: 'manageShortlists', label: 'Manage CEO Shortlists', desc: 'Create, compare, and curate student shortlists for leadership reviews.' },
                    { key: 'exportStudent360Reports', label: 'Export Student 360° Reports', desc: 'Export dossiers, cohort summaries, and shortlist Excel reports.' },
                  ].map((perm) => (
                    <label
                      key={perm.key}
                      className={`flex items-start gap-3 p-3 rounded-xl border text-xs cursor-pointer transition-colors ${
                        formData.permissions[perm.key]
                          ? 'border-brand-700 bg-brand-50/60'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(formData.permissions[perm.key])}
                        onChange={() => handlePermissionToggle(perm.key)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-600"
                      />
                      <div>
                        <p className="font-semibold text-brand-900">{perm.label}</p>
                        <p className="text-slate-500 text-[11px] mt-0.5">{perm.desc}</p>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-brand-100 bg-brand-50/60 p-4">
          <Link
            to="/coaches"
            className="rounded-lg border border-brand-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </Link>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-brand-800 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            <span>{isEdit ? 'Save Coach Profile' : 'Register Coach'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
