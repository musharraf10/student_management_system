import { useState, useEffect } from 'react';
import student360Service from '../../services/student360Service';
import universityService from '../../services/universityService';
import sectionService from '../../services/sectionService';
import studentService from '../../services/studentService';
import { useAuth } from '../../context/AuthContext';
import { ClipboardCheck, Plus, Loader2, AlertCircle, CheckCircle2, X } from 'lucide-react';

const ASSESSMENT_TYPES = [
  'coding_test',
  'technical_quiz',
  'mock_interview',
  'project_evaluation',
  'presentation',
  'communication_assessment',
  'academic_test',
];

export default function AssessmentsPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('manageAssessments');

  const [assessments, setAssessments] = useState([]);
  const [universities, setUniversities] = useState([]);
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [form, setForm] = useState({
    title: '',
    type: 'coding_test',
    subject: '',
    university: '',
    section: '',
    maxScore: 100,
    conductedDate: new Date().toISOString().split('T')[0],
  });

  const [activeAssessment, setActiveAssessment] = useState(null);
  const [roster, setRoster] = useState([]);
  const [scoreDraft, setScoreDraft] = useState({});
  const [savingScores, setSavingScores] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      const [aRes, uRes, sRes] = await Promise.all([
        student360Service.getAssessments(),
        universityService.getUniversities(),
        sectionService.getSections(),
      ]);
      setAssessments(aRes.data || []);
      setUniversities(uRes.data || []);
      setSections(sRes.data || []);
      if (!form.university && uRes.data?.length) {
        setForm((prev) => ({ ...prev, university: uRes.data[0]._id }));
      }
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load assessments');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const [aRes, uRes, sRes] = await Promise.all([
          student360Service.getAssessments(),
          universityService.getUniversities(),
          sectionService.getSections(),
        ]);
        if (!active) return;
        setAssessments(aRes.data || []);
        setUniversities(uRes.data || []);
        setSections(sRes.data || []);
        if (uRes.data?.length) {
          setForm((prev) => (prev.university ? prev : { ...prev, university: uRes.data[0]._id }));
        }
        setError('');
      } catch (err) {
        if (active) setError(err.response?.data?.message || 'Failed to load assessments');
      } finally {
        if (active) setLoading(false);
      }
    };
    init();
    return () => { active = false; };
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await student360Service.createAssessment({
        ...form,
        section: form.section || null,
        maxScore: Number(form.maxScore),
      });
      setSuccess('Assessment created successfully');
      setForm({ ...form, title: '', subject: '' });
      loadData();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create assessment');
    }
  };

  const openScoring = async (assessment) => {
    try {
      setActiveAssessment(assessment);
      const [detRes, stuRes] = await Promise.all([
        student360Service.getAssessmentById(assessment._id),
        studentService.getStudents({
          university: assessment.university?._id || assessment.university,
          section: assessment.section?._id || assessment.section || undefined,
          status: 'active',
        }),
      ]);
      const students = stuRes.data || [];
      setRoster(students);
      const draft = {};
      (detRes.data?.results || []).forEach((r) => {
        draft[r.student?._id || r.student] = { score: r.score, remarks: r.remarks || '' };
      });
      setScoreDraft(draft);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to open assessment scoring');
    }
  };

  const handleSaveScores = async () => {
    const results = Object.entries(scoreDraft)
      .filter(([, v]) => v.score !== '' && v.score !== undefined)
      .map(([studentId, v]) => ({
        studentId,
        score: Number(v.score),
        remarks: v.remarks || '',
      }));
    if (results.length === 0) return;

    try {
      setSavingScores(true);
      await student360Service.saveAssessmentResults(activeAssessment._id, results);
      setSuccess('Assessment scores saved and student snapshots updated');
      setActiveAssessment(null);
      loadData();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save scores');
    } finally {
      setSavingScores(false);
    }
  };

  const filteredSections = sections.filter((s) => (s.university?._id || s.university) === form.university);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-brand-900 flex items-center gap-2">
          <ClipboardCheck className="h-5 w-5 text-brand-700" />
          <span>Student 360° Assessments</span>
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Create technical quizzes, coding tests, mock interviews, and project evaluations with bulk score entry
        </p>
      </div>

      {error && <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700"><AlertCircle className="h-4 w-4 shrink-0" /><span>{error}</span></div>}
      {success && <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"><CheckCircle2 className="h-4 w-4 shrink-0" /><span>{success}</span></div>}

      {canManage && (
        <form onSubmit={handleCreate} className="rounded-xl border border-brand-200 bg-white p-5 shadow-xs space-y-3">
          <h2 className="text-sm font-bold text-brand-900">Create Assessment</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
            <input required placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2 lg:col-span-2" />
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2">
              {ASSESSMENT_TYPES.map((t) => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
            </select>
            <select required value={form.university} onChange={(e) => setForm({ ...form, university: e.target.value, section: '' })} className="rounded-lg border border-slate-200 px-3 py-2">
              {universities.map((u) => <option key={u._id} value={u._id}>{u.code}</option>)}
            </select>
            <select value={form.section} onChange={(e) => setForm({ ...form, section: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2">
              <option value="">All / Uni-wide</option>
              {filteredSections.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>
            <input type="number" min="1" required placeholder="Max Score" value={form.maxScore} onChange={(e) => setForm({ ...form, maxScore: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2" />
          </div>
          <div className="flex flex-wrap gap-3 text-xs">
            <input placeholder="Subject / Topic" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2" />
            <input type="date" value={form.conductedDate} onChange={(e) => setForm({ ...form, conductedDate: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2" />
            <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 font-semibold text-white hover:bg-brand-800 cursor-pointer"><Plus className="h-3.5 w-3.5" /> Create Assessment</button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-xl border border-brand-200 bg-white shadow-xs">
        {loading ? (
          <div className="py-12 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-brand-700" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-brand-50 border-b text-brand-700 font-semibold">
                <tr><th className="py-3 px-4">Title</th><th className="py-3 px-4">Type</th><th className="py-3 px-4">Scope</th><th className="py-3 px-4 text-center">Max</th><th className="py-3 px-4 text-center">Evaluated</th><th className="py-3 px-4 text-center">Avg %</th><th className="py-3 px-4 text-right">Action</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {assessments.length === 0 ? (
                  <tr><td colSpan={7} className="py-8 text-center text-slate-400">No assessments created yet.</td></tr>
                ) : assessments.map((a) => (
                  <tr key={a._id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-semibold text-brand-900">{a.title}</td>
                    <td className="py-3 px-4 capitalize text-slate-600">{a.type.replace(/_/g, ' ')}</td>
                    <td className="py-3 px-4 text-slate-600">{a.university?.code} • {a.section?.name || 'All sections'}</td>
                    <td className="py-3 px-4 text-center font-mono">{a.maxScore}</td>
                    <td className="py-3 px-4 text-center font-mono">{a.resultCount}</td>
                    <td className="py-3 px-4 text-center font-mono font-semibold">{a.avgPercentage !== null ? `${a.avgPercentage}%` : '—'}</td>
                    <td className="py-3 px-4 text-right">
                      {canManage && (
                        <button type="button" onClick={() => openScoring(a)} className="rounded-lg bg-brand-700 px-3 py-1.5 text-[11px] font-semibold text-white cursor-pointer">
                          Enter Scores
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bulk Score Entry Modal */}
      {activeAssessment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-xl border bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b p-4">
              <div>
                <h3 className="text-sm font-bold text-brand-900">Scores: {activeAssessment.title}</h3>
                <p className="text-[11px] text-slate-500">Max Score: {activeAssessment.maxScore}</p>
              </div>
              <button onClick={() => setActiveAssessment(null)} className="rounded p-1 hover:bg-slate-100 cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2 text-xs">
              {roster.map((st) => (
                <div key={st._id} className="grid grid-cols-12 items-center gap-2 border-b border-slate-100 pb-2">
                  <div className="col-span-5">
                    <p className="font-semibold text-slate-800">{st.name}</p>
                    <p className="font-mono text-[10px] text-slate-400">{st.rollNumber}</p>
                  </div>
                  <input
                    type="number"
                    min="0"
                    max={activeAssessment.maxScore}
                    placeholder={`0–${activeAssessment.maxScore}`}
                    value={scoreDraft[st._id]?.score ?? ''}
                    onChange={(e) => setScoreDraft((prev) => ({ ...prev, [st._id]: { ...prev[st._id], score: e.target.value } }))}
                    className="col-span-3 rounded border border-slate-200 px-2 py-1 font-mono"
                  />
                  <input
                    placeholder="Remarks"
                    value={scoreDraft[st._id]?.remarks ?? ''}
                    onChange={(e) => setScoreDraft((prev) => ({ ...prev, [st._id]: { ...prev[st._id], remarks: e.target.value } }))}
                    className="col-span-4 rounded border border-slate-200 px-2 py-1"
                  />
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 border-t p-4">
              <button onClick={() => setActiveAssessment(null)} className="rounded-lg border px-4 py-2 text-xs font-medium cursor-pointer">Cancel</button>
              <button onClick={handleSaveScores} disabled={savingScores} className="rounded-lg bg-brand-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50">
                {savingScores ? 'Saving...' : 'Save All Scores'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
