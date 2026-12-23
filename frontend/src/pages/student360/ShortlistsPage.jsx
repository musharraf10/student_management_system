import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import student360Service from '../../services/student360Service';
import universityService from '../../services/universityService';
import { ReadinessBadge } from '../../components/student360/SharedUI';
import { ListChecks, Plus, Download, Trash2, Loader2, AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';

export default function ShortlistsPage() {
  const [shortlists, setShortlists] = useState([]);
  const [selected, setSelected] = useState(null);
  const [universities, setUniversities] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [createForm, setCreateForm] = useState({
    name: '',
    meetingPurpose: 'CEO Review Meeting',
    meetingDate: '',
    university: '',
    requiredSkills: '',
    minAssessmentScore: '',
    minCgpa: '',
    minAttendancePct: '',
  });

  const loadShortlists = async () => {
    try {
      setLoading(true);
      const [sRes, uRes] = await Promise.all([
        student360Service.getShortlists(),
        universityService.getUniversities(),
      ]);
      setShortlists(sRes.data || []);
      setUniversities(uRes.data || []);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load shortlists');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const [sRes, uRes] = await Promise.all([
          student360Service.getShortlists(),
          universityService.getUniversities(),
        ]);
        if (!active) return;
        setShortlists(sRes.data || []);
        setUniversities(uRes.data || []);
        setError('');
      } catch (err) {
        if (active) setError(err.response?.data?.message || 'Failed to load shortlists');
      } finally {
        if (active) setLoading(false);
      }
    };
    init();
    return () => { active = false; };
  }, []);

  const openShortlist = async (id) => {
    try {
      const res = await student360Service.getShortlistById(id);
      setSelected(res.data);
      const uniId = res.data?.university?._id || res.data?.university;
      const dirRes = await student360Service.getDirectory({
        ...(uniId ? { university: uniId } : {}),
        limit: 50,
      });
      setCandidates(dirRes.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load shortlist details');
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const res = await student360Service.createShortlist({
        name: createForm.name,
        meetingPurpose: createForm.meetingPurpose,
        meetingDate: createForm.meetingDate || null,
        university: createForm.university || null,
        criteria: {
          requiredSkills: createForm.requiredSkills.split(',').map((s) => s.trim()).filter(Boolean),
          minAssessmentScore: createForm.minAssessmentScore === '' ? null : Number(createForm.minAssessmentScore),
          minCgpa: createForm.minCgpa === '' ? null : Number(createForm.minCgpa),
          minAttendancePct: createForm.minAttendancePct === '' ? null : Number(createForm.minAttendancePct),
        },
      });
      setCreateForm({ name: '', meetingPurpose: 'CEO Review Meeting', meetingDate: '', university: '', requiredSkills: '', minAssessmentScore: '', minCgpa: '', minAttendancePct: '' });
      setSuccess('Shortlist created');
      await loadShortlists();
      await openShortlist(res.data._id);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create shortlist');
    }
  };

  const handleAddStudent = async (studentId) => {
    if (!selected) return;
    try {
      await student360Service.addStudentToShortlist(selected._id, { studentId });
      await openShortlist(selected._id);
      setSuccess('Student added to shortlist');
      setTimeout(() => setSuccess(''), 2500);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not add student');
    }
  };

  const handleRemoveStudent = async (studentId) => {
    if (!selected) return;
    try {
      await student360Service.removeStudentFromShortlist(selected._id, studentId);
      await openShortlist(selected._id);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not remove student');
    }
  };

  const shortlistedIds = new Set((selected?.entries || []).map((e) => e.student?._id || e.student));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-brand-900 flex items-center gap-2">
          <ListChecks className="h-5 w-5 text-brand-700" />
          <span>CEO Meeting Student Shortlisting</span>
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Transparent criteria matching without auto-excluding incomplete profiles. All decisions remain manual.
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
            onClick={loadShortlists}
            className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Retry</span>
          </button>
        </div>
      )}
      {success && <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"><CheckCircle2 className="h-4 w-4 shrink-0" /><span>{success}</span></div>}

      <form onSubmit={handleCreate} className="rounded-xl border border-brand-200 bg-white p-5 shadow-xs space-y-3">
        <h2 className="text-sm font-bold text-brand-900">Create New Shortlist</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <input required placeholder="Shortlist name" value={createForm.name} onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2" />
          <input placeholder="Meeting purpose" value={createForm.meetingPurpose} onChange={(e) => setCreateForm({ ...createForm, meetingPurpose: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2" />
          <input type="date" value={createForm.meetingDate} onChange={(e) => setCreateForm({ ...createForm, meetingDate: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2" />
          <select value={createForm.university} onChange={(e) => setCreateForm({ ...createForm, university: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2">
            <option value="">All Universities (Admin)</option>
            {universities.map((u) => <option key={u._id} value={u._id}>{u.name} ({u.code})</option>)}
          </select>
          <input placeholder="Required skills (comma-separated)" value={createForm.requiredSkills} onChange={(e) => setCreateForm({ ...createForm, requiredSkills: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2" />
          <input type="number" placeholder="Min Assessment %" value={createForm.minAssessmentScore} onChange={(e) => setCreateForm({ ...createForm, minAssessmentScore: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2" />
          <input type="number" step="0.1" placeholder="Min CGPA" value={createForm.minCgpa} onChange={(e) => setCreateForm({ ...createForm, minCgpa: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2" />
          <button type="submit" className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 font-semibold text-white cursor-pointer"><Plus className="h-3.5 w-3.5" /> Create Shortlist</button>
        </div>
      </form>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Saved Shortlists List */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2 h-fit">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Saved Shortlists</h3>
          {loading ? <Loader2 className="h-5 w-5 animate-spin text-brand-700 mx-auto my-6" /> : shortlists.length === 0 ? (
            <p className="text-xs text-slate-400">No shortlists yet.</p>
          ) : shortlists.map((sl) => (
            <button
              key={sl._id}
              type="button"
              onClick={() => openShortlist(sl._id)}
              className={`w-full rounded-lg border p-3 text-left text-xs transition cursor-pointer ${
                selected?._id === sl._id ? 'border-brand-700 bg-brand-50' : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <p className="font-bold text-brand-900">{sl.name}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">{sl.meetingPurpose} • {sl.entries?.length || 0} student(s)</p>
            </button>
          ))}
        </div>

        {/* Active Shortlist Detail + Candidate Picker */}
        <div className="lg:col-span-2 space-y-5">
          {!selected ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-white p-10 text-center text-xs text-slate-400">
              Select a shortlist on the left to review students, compare criteria matches, and export.
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-brand-200 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-brand-900">{selected.name}</h2>
                    <p className="text-xs text-slate-500">{selected.meetingPurpose} {selected.meetingDate ? `• ${new Date(selected.meetingDate).toLocaleDateString()}` : ''}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => student360Service.exportShortlist(selected._id, selected.name)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" /> Export Excel
                  </button>
                </div>

                {(selected.entries || []).length === 0 ? (
                  <p className="text-xs text-slate-400">No students added yet. Pick candidates below.</p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {selected.entries.map((entry, idx) => (
                      <div key={entry._id || `entry-${idx}`} className="flex flex-wrap items-start justify-between gap-2 py-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            {entry.student?._id ? (
                              <Link to={`/student360/students/${entry.student._id}`} className="font-bold text-brand-900 hover:underline">
                                {entry.student?.name || 'Student'} ({entry.student?.rollNumber || '—'})
                              </Link>
                            ) : (
                              <span className="font-bold text-slate-600">Removed Student</span>
                            )}
                            <ReadinessBadge tier={entry.snapshot?.readinessTier} />
                          </div>
                          {entry.match?.matchReasons?.length > 0 && (
                            <p className="text-[11px] text-emerald-700">Matches: {entry.match.matchReasons.join(' • ')}</p>
                          )}
                          {entry.match?.missingData?.length > 0 && (
                            <p className="text-[11px] text-amber-700">Incomplete data (not penalized): {entry.match.missingData.join(' • ')}</p>
                          )}
                        </div>
                        <button type="button" onClick={() => handleRemoveStudent(entry.student?._id)} className="text-slate-400 hover:text-red-600 cursor-pointer">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <h3 className="text-sm font-bold text-brand-900">Add Students from Directory</h3>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 text-xs">
                  {candidates.map((snap) => {
                    const st = snap.student || {};
                    const added = shortlistedIds.has(st._id);
                    return (
                      <div key={snap._id} className="flex items-center justify-between py-2.5">
                        <div>
                          <p className="font-semibold text-slate-900">{st.name} <span className="font-mono text-[11px] text-slate-400">{st.rollNumber}</span></p>
                          <p className="text-[11px] text-slate-500">
                            Att: {snap.attendancePercentage ?? '—'}% • CGPA: {snap.currentCgpa ?? '—'} • Assess: {snap.avgAssessmentPercentage ?? '—'}% • Profile: {snap.completionPercentage}%
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={added}
                          onClick={() => handleAddStudent(st._id)}
                          className="rounded-lg bg-brand-700 px-3 py-1 text-[11px] font-semibold text-white disabled:bg-slate-200 disabled:text-slate-500 cursor-pointer"
                        >
                          {added ? 'Added' : 'Add'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
