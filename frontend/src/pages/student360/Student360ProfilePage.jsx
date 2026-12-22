import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import student360Service from '../../services/student360Service';
import attendanceService from '../../services/attendanceService';
import { useAuth } from '../../context/AuthContext';
import { ReadinessBadge, SupportFlagBadge, ProgressBar, RatingDots, EmptyState } from '../../components/student360/SharedUI';
import {
  ArrowLeft,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Download,
  Printer,
  Save,
  Plus,
  Trash2,
  ExternalLink,
  CalendarCheck,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'personal', label: 'Personal Info' },
  { id: 'academics', label: 'Academic Background' },
  { id: 'skills', label: 'Technical Skills' },
  { id: 'participation', label: 'Classroom Interaction' },
  { id: 'observations', label: 'Behavioural Observations' },
  { id: 'progress', label: 'Learning Progress' },
  { id: 'assessments', label: 'Assessments' },
  { id: 'career', label: 'Career Readiness' },
  { id: 'projects', label: 'Projects & Achievements' },
  { id: 'evaluations', label: 'Mentor Evaluations' },
  { id: 'attendance', label: 'Attendance' },
];

const SKILL_CATEGORIES = [
  'Programming Languages',
  'Frontend Development',
  'Backend Development',
  'Database',
  'DSA',
  'CS Fundamentals',
  'AI/ML',
  'Data Science',
  'Cloud and DevOps',
  'Tools and Technologies',
];

const OBS_CATEGORIES = [
  'Classroom Interaction',
  'Communication',
  'Teamwork',
  'Leadership',
  'Responsibility',
  'Learning Consistency',
  'Initiative',
  'Problem Solving',
  'Adaptability',
  'Professional Conduct',
];

const PARTICIPATION_TYPES = [
  'question_asked',
  'answer_given',
  'presentation',
  'group_discussion',
  'peer_helping',
  'live_coding',
  'lab_engagement',
  'other',
];

export default function Student360ProfilePage() {
  const { studentId } = useParams();
  const { hasPermission, isSuperAdmin } = useAuth();
  const canEdit = hasPermission('editStudent360Profile');
  const canObserve = hasPermission('addStudent360Observations');
  const canExport = hasPermission('exportStudent360Reports');

  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [overview, setOverview] = useState(null);
  const [skills, setSkills] = useState([]);
  const [participation, setParticipation] = useState([]);
  const [observations, setObservations] = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [evaluations, setEvaluations] = useState([]);
  const [attendanceData, setAttendanceData] = useState(null);

  // Forms state
  const [personalForm, setPersonalForm] = useState({});
  const [acadForm, setAcadForm] = useState({});
  const [semForm, setSemForm] = useState({ semester: '', cgpa: '', sgpa: '', backlogs: 0, remarks: '' });
  const [skillForm, setSkillForm] = useState({ skillName: '', category: SKILL_CATEGORIES[0], proficiency: 3, evidence: '', referenceUrl: '' });
  const [partForm, setPartForm] = useState({ sessionTopic: '', participationType: 'question_asked', rating: 4, observation: '', evidence: '' });
  const [obsForm, setObsForm] = useState({ category: OBS_CATEGORIES[0], sentiment: 'positive', observation: '', evidence: '', recommendedAction: '', visibility: 'assigned_staff', followUpDate: '' });
  const [careerForm, setCareerForm] = useState({});
  const [projectForm, setProjectForm] = useState({ title: '', description: '', techStack: '', projectUrl: '', status: 'completed' });
  const [achievementForm, setAchievementForm] = useState({ title: '', category: 'hackathon', issuer: '', evidenceUrl: '', description: '' });
  const [evalForm, setEvalForm] = useState({
    periodLabel: `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`,
    academicProgress: 3,
    technicalImprovement: 3,
    classroomInteraction: 3,
    communication: 3,
    problemSolving: 3,
    learningConsistency: 3,
    careerReadiness: 3,
    strengths: '',
    improvementAreas: '',
    achievements: '',
    recommendations: '',
    nextMonthGoals: '',
    supportFlag: 'none',
  });

  const notify = (msg) => {
    setSuccess(msg);
    setError('');
    setTimeout(() => setSuccess(''), 3500);
  };

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const [ovRes, skRes, ptRes, obRes, asRes, evRes, attRes] = await Promise.all([
        student360Service.getOverview(studentId),
        student360Service.getSkills(studentId, true),
        student360Service.getParticipation(studentId),
        student360Service.getObservations(studentId),
        student360Service.getStudentAssessments(studentId),
        student360Service.getEvaluations(studentId),
        attendanceService.getStudentAttendance(studentId).catch(() => null),
      ]);

      const ov = ovRes.data;
      setOverview(ov);
      setSkills(skRes.data || []);
      setParticipation(ptRes.data || []);
      setObservations(obRes.data || []);
      setAssessments(asRes.data || []);
      setEvaluations(evRes.data || []);
      setAttendanceData(attRes?.data || null);

      const p = ov.profile || {};
      setPersonalForm({
        branch: p.branch || '',
        yearOfStudy: p.yearOfStudy ?? '',
        profilePhotoUrl: p.profilePhotoUrl || '',
        dateOfBirth: p.dateOfBirth ? p.dateOfBirth.split('T')[0] : '',
        gender: p.gender || '',
        personalEmail: p.personalEmail || '',
        address: p.address || '',
        bio: p.bio || '',
        linkedinUrl: p.linkedinUrl || '',
        githubUrl: p.githubUrl || '',
        portfolioUrl: p.portfolioUrl || '',
        resumeUrl: p.resumeUrl || '',
        academicInterests: (p.academicInterests || []).join(', '),
        careerInterests: (p.careerInterests || []).join(', '),
      });

      const a = p.academics || {};
      setAcadForm({
        tenthPercentage: a.tenthPercentage ?? '',
        tenthBoard: a.tenthBoard || '',
        tenthYear: a.tenthYear ?? '',
        interOrDiplomaType: a.interOrDiplomaType || '',
        interOrDiplomaPercentage: a.interOrDiplomaPercentage ?? '',
        interOrDiplomaYear: a.interOrDiplomaYear ?? '',
        currentCgpa: a.currentCgpa ?? '',
        activeBacklogs: a.activeBacklogs ?? 0,
        strongSubjects: (a.strongSubjects || []).join(', '),
        improvementAreas: (a.improvementAreas || []).join(', '),
      });

      const c = ov.career || {};
      setCareerForm({
        englishCommunication: c.englishCommunication ?? '',
        selfIntroduction: c.selfIntroduction ?? '',
        presentationSkills: c.presentationSkills ?? '',
        resumeReadiness: c.resumeReadiness ?? '',
        technicalInterviewReadiness: c.technicalInterviewReadiness ?? '',
        hrInterviewReadiness: c.hrInterviewReadiness ?? '',
        groupDiscussion: c.groupDiscussion ?? '',
        preferredJobRoles: (c.preferredJobRoles || []).join(', '),
        careerInterests: (c.careerInterests || []).join(', '),
        placementStatus: c.placementStatus || 'preparing',
        internshipStatus: c.internshipStatus || 'none',
        notes: c.notes || '',
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load Student 360° profile');
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    if (!studentId) return undefined;
    let active = true;
    const init = async () => {
      try {
        await loadAll();
      } catch {
        // loadAll handles error state
      }
      if (!active) return;
    };
    init();
    return () => { active = false; };
  }, [studentId, loadAll]);

  const toList = (str) =>
    String(str || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const handleSavePersonal = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await student360Service.saveProfile(studentId, {
        ...personalForm,
        yearOfStudy: personalForm.yearOfStudy ? Number(personalForm.yearOfStudy) : null,
        dateOfBirth: personalForm.dateOfBirth || null,
        academicInterests: toList(personalForm.academicInterests),
        careerInterests: toList(personalForm.careerInterests),
      });
      await loadAll();
      notify('Personal profile saved');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save profile');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAcademics = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await student360Service.saveProfile(studentId, {
        academics: {
          tenthPercentage: acadForm.tenthPercentage === '' ? null : Number(acadForm.tenthPercentage),
          tenthBoard: acadForm.tenthBoard,
          tenthYear: acadForm.tenthYear === '' ? null : Number(acadForm.tenthYear),
          interOrDiplomaType: acadForm.interOrDiplomaType,
          interOrDiplomaPercentage: acadForm.interOrDiplomaPercentage === '' ? null : Number(acadForm.interOrDiplomaPercentage),
          interOrDiplomaYear: acadForm.interOrDiplomaYear === '' ? null : Number(acadForm.interOrDiplomaYear),
          currentCgpa: acadForm.currentCgpa === '' ? null : Number(acadForm.currentCgpa),
          activeBacklogs: Number(acadForm.activeBacklogs) || 0,
          strongSubjects: toList(acadForm.strongSubjects),
          improvementAreas: toList(acadForm.improvementAreas),
        },
      });
      await loadAll();
      notify('Academic background updated');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save academics');
    } finally {
      setSaving(false);
    }
  };

  const handleAddSemester = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await student360Service.addSemesterRecord(studentId, semForm);
      setSemForm({ semester: '', cgpa: '', sgpa: '', backlogs: 0, remarks: '' });
      await loadAll();
      notify('Semester academic record added');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add semester record');
    } finally {
      setSaving(false);
    }
  };

  const handleAddSkill = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await student360Service.addSkill(studentId, skillForm);
      setSkillForm({ skillName: '', category: skillForm.category, proficiency: 3, evidence: '', referenceUrl: '' });
      await loadAll();
      notify('Skill assessment recorded');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add skill');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSkill = async (skillId) => {
    try {
      await student360Service.deleteSkill(skillId);
      await loadAll();
      notify('Skill entry removed');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to remove skill');
    }
  };

  const handleAddParticipation = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await student360Service.addParticipation(studentId, partForm);
      setPartForm({ sessionTopic: '', participationType: 'question_asked', rating: 4, observation: '', evidence: '' });
      await loadAll();
      notify('Classroom interaction logged');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to log interaction');
    } finally {
      setSaving(false);
    }
  };

  const handleAddObservation = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await student360Service.addObservation(studentId, {
        ...obsForm,
        followUpDate: obsForm.followUpDate || null,
      });
      setObsForm({ category: OBS_CATEGORIES[0], sentiment: 'positive', observation: '', evidence: '', recommendedAction: '', visibility: 'assigned_staff', followUpDate: '' });
      await loadAll();
      notify('Behavioural observation recorded');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add observation');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCareer = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await student360Service.saveCareerReadiness(studentId, {
        ...careerForm,
        preferredJobRoles: toList(careerForm.preferredJobRoles),
        careerInterests: toList(careerForm.careerInterests),
      });
      await loadAll();
      notify('Career readiness updated');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save career readiness');
    } finally {
      setSaving(false);
    }
  };

  const handleAddProject = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const existing = overview?.profile?.projects || [];
      await student360Service.saveProfile(studentId, {
        projects: [
          ...existing,
          {
            ...projectForm,
            techStack: toList(projectForm.techStack),
          },
        ],
      });
      setProjectForm({ title: '', description: '', techStack: '', projectUrl: '', status: 'completed' });
      await loadAll();
      notify('Project added');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add project');
    } finally {
      setSaving(false);
    }
  };

  const handleAddAchievement = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const existing = overview?.profile?.achievements || [];
      await student360Service.saveProfile(studentId, {
        achievements: [...existing, achievementForm],
      });
      setAchievementForm({ title: '', category: 'hackathon', issuer: '', evidenceUrl: '', description: '' });
      await loadAll();
      notify('Achievement added');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add achievement');
    } finally {
      setSaving(false);
    }
  };

  const handleAddEvaluation = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await student360Service.addEvaluation(studentId, evalForm);
      await loadAll();
      notify('Monthly mentor evaluation saved (immutable snapshot)');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save evaluation');
    } finally {
      setSaving(false);
    }
  };

  if (loading && !overview) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-slate-500">
        <Loader2 className="h-8 w-8 animate-spin text-brand-700 mb-2" />
        <p className="text-xs">Loading Student 360° profile...</p>
      </div>
    );
  }

  if (error && !overview) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
        <Link to="/student360" className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-700 hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Student 360° Directory
        </Link>
      </div>
    );
  }

  const student = overview?.student || {};
  const profile = overview?.profile || {};
  const snapshot = overview?.snapshot || {};
  const completion = overview?.completion || { completionPercentage: 0, sectionDetails: [] };
  const coaches = student.section?.assignedCoaches || [];

  return (
    <div className="space-y-5">
      {/* Top actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link to="/student360" className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-700 hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Student 360° Directory</span>
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print / PDF</span>
          </button>
          {canExport && (
            <button
              type="button"
              onClick={() => student360Service.exportStudentReport(studentId, isSuperAdmin)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Excel Dossier</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" /> <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> <span>{success}</span>
        </div>
      )}

      {/* Profile Header */}
      <div className="rounded-xl border border-brand-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-700 text-white text-2xl font-bold shrink-0 overflow-hidden">
              {profile.profilePhotoUrl ? (
                <img src={profile.profilePhotoUrl} alt={student.name} className="h-full w-full object-cover" />
              ) : (
                (student.name || 'S').charAt(0).toUpperCase()
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-brand-900">{student.name}</h1>
                <ReadinessBadge tier={snapshot.readinessTier} />
                <SupportFlagBadge flag={snapshot.latestSupportFlag} />
              </div>
              <p className="text-xs text-slate-600 mt-1 font-mono">
                {student.rollNumber} • {student.niatId}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                {student.university?.name} • {student.section?.name}
                {profile.branch ? ` • ${profile.branch}` : ''}
                {profile.yearOfStudy ? ` • Year ${profile.yearOfStudy}` : ''}
                {coaches.length > 0 ? ` • Coach ID(s): ${coaches.length}` : ''}
              </p>
            </div>
          </div>

          <div className="w-full lg:w-64 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">Profile Completion</span>
              <span className="font-mono font-bold text-brand-800">{completion.completionPercentage}%</span>
            </div>
            <ProgressBar
              value={completion.completionPercentage}
              color={completion.completionPercentage >= 75 ? 'bg-emerald-600' : 'bg-amber-500'}
              height="h-2.5"
            />
            <p className="text-[11px] text-slate-400">
              Last updated: {snapshot.lastComputedAt ? new Date(snapshot.lastComputedAt).toLocaleString() : '—'}
            </p>
          </div>
        </div>
      </div>

      {/* 12 Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 print:hidden">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer ${
              activeTab === tab.id
                ? 'bg-brand-700 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5"><p className="text-[11px] text-slate-500">Attendance</p><p className="text-xl font-bold text-brand-900 mt-1">{snapshot.attendancePercentage !== null && snapshot.attendancePercentage !== undefined ? `${snapshot.attendancePercentage}%` : '—'}</p></div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5"><p className="text-[11px] text-slate-500">CGPA</p><p className="text-xl font-bold text-brand-900 mt-1">{snapshot.currentCgpa ?? '—'}</p></div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5"><p className="text-[11px] text-slate-500">Avg Assessment</p><p className="text-xl font-bold text-blue-700 mt-1">{snapshot.avgAssessmentPercentage !== null && snapshot.avgAssessmentPercentage !== undefined ? `${snapshot.avgAssessmentPercentage}%` : '—'}</p></div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5"><p className="text-[11px] text-slate-500">Skills Logged</p><p className="text-xl font-bold text-amber-700 mt-1">{snapshot.skillCount ?? 0}</p></div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5"><p className="text-[11px] text-slate-500">Projects</p><p className="text-xl font-bold text-indigo-700 mt-1">{snapshot.projectCount ?? 0}</p></div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5"><p className="text-[11px] text-slate-500">Latest Eval</p><p className="text-xl font-bold text-emerald-700 mt-1">{snapshot.latestEvaluationScore ? `${snapshot.latestEvaluationScore}/5` : '—'}</p></div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-bold text-brand-900 mb-3">Profile Section Checklist</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(completion.sectionDetails || []).map((sec) => (
                  <div key={sec.key} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${sec.done ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-slate-200 bg-slate-50 text-slate-500'}`}>
                    <CheckCircle2 className={`h-4 w-4 shrink-0 ${sec.done ? 'text-emerald-600' : 'text-slate-300'}`} />
                    <span className="font-medium">{sec.label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="text-sm font-bold text-brand-900">Technical Strengths & Focus Areas</h3>
              <div>
                <p className="text-[11px] font-semibold text-emerald-700 mb-1">Strengths (Level 4–5)</p>
                <div className="flex flex-wrap gap-1.5">
                  {(overview?.skills?.strengths || []).map((s) => (
                    <span key={s._id} className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                      {s.skillName} ({s.proficiency}/5)
                    </span>
                  ))}
                  {(overview?.skills?.strengths || []).length === 0 && <span className="text-xs text-slate-400">None recorded yet.</span>}
                </div>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-amber-700 mb-1">Needs Improvement (Level 1–2)</p>
                <div className="flex flex-wrap gap-1.5">
                  {(overview?.skills?.needsImprovement || []).map((s) => (
                    <span key={s._id} className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                      {s.skillName} ({s.proficiency}/5)
                    </span>
                  ))}
                  {(overview?.skills?.needsImprovement || []).length === 0 && <span className="text-xs text-slate-400">None flagged yet.</span>}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-bold text-brand-900 mb-3">Recent Assessments</h3>
              {(overview?.recentAssessments || []).length === 0 ? (
                <p className="text-xs text-slate-400">No assessment results recorded.</p>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {overview.recentAssessments.map((r) => (
                    <div key={r._id} className="flex items-center justify-between py-2">
                      <div>
                        <p className="font-semibold text-slate-800">{r.assessment?.title}</p>
                        <p className="text-[11px] text-slate-400">{r.assessment?.type?.replace(/_/g, ' ')}</p>
                      </div>
                      <span className="font-mono font-bold text-brand-800">{r.score}/{r.maxScore} ({r.percentage}%)</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-bold text-brand-900 mb-3">Recent Mentor Evaluations</h3>
              {(overview?.recentEvaluations || []).length === 0 ? (
                <p className="text-xs text-slate-400">No monthly evaluations recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {overview.recentEvaluations.map((ev) => (
                    <div key={ev._id} className="py-2 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">{ev.periodLabel}</span>
                        <RatingDots value={ev.overallScore} />
                      </div>
                      {ev.strengths && <p className="text-slate-600"><strong>Strengths:</strong> {ev.strengths}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'personal' && (
        <form onSubmit={handleSavePersonal} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="text-sm font-bold text-brand-900">Personal & Extended Profile Information</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div><label className="font-medium text-slate-700">Branch (e.g. CSE, ECE)</label><input disabled={!canEdit} value={personalForm.branch || ''} onChange={(e) => setPersonalForm({ ...personalForm, branch: e.target.value.toUpperCase() })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" /></div>
            <div><label className="font-medium text-slate-700">Year of Study</label><select disabled={!canEdit} value={personalForm.yearOfStudy || ''} onChange={(e) => setPersonalForm({ ...personalForm, yearOfStudy: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"><option value="">Select</option><option value="1">1st Year</option><option value="2">2nd Year</option><option value="3">3rd Year</option><option value="4">4th Year</option></select></div>
            <div><label className="font-medium text-slate-700">Personal Email</label><input type="email" disabled={!canEdit} value={personalForm.personalEmail || ''} onChange={(e) => setPersonalForm({ ...personalForm, personalEmail: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" /></div>
            <div><label className="font-medium text-slate-700">Date of Birth</label><input type="date" disabled={!canEdit} value={personalForm.dateOfBirth || ''} onChange={(e) => setPersonalForm({ ...personalForm, dateOfBirth: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" /></div>
            <div><label className="font-medium text-slate-700">Gender</label><select disabled={!canEdit} value={personalForm.gender || ''} onChange={(e) => setPersonalForm({ ...personalForm, gender: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"><option value="">Prefer not to specify</option><option value="male">Male</option><option value="female">Female</option><option value="non_binary">Non-binary</option><option value="prefer_not_to_say">Prefer not to say</option></select></div>
            <div><label className="font-medium text-slate-700">Photo URL</label><input disabled={!canEdit} placeholder="https://..." value={personalForm.profilePhotoUrl || ''} onChange={(e) => setPersonalForm({ ...personalForm, profilePhotoUrl: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" /></div>
            <div><label className="font-medium text-slate-700">LinkedIn URL</label><input disabled={!canEdit} placeholder="https://linkedin.com/in/..." value={personalForm.linkedinUrl || ''} onChange={(e) => setPersonalForm({ ...personalForm, linkedinUrl: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" /></div>
            <div><label className="font-medium text-slate-700">GitHub URL</label><input disabled={!canEdit} placeholder="https://github.com/..." value={personalForm.githubUrl || ''} onChange={(e) => setPersonalForm({ ...personalForm, githubUrl: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" /></div>
            <div><label className="font-medium text-slate-700">Portfolio / Resume URL</label><input disabled={!canEdit} placeholder="https://..." value={personalForm.resumeUrl || ''} onChange={(e) => setPersonalForm({ ...personalForm, resumeUrl: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" /></div>
            <div className="sm:col-span-2 lg:col-span-3"><label className="font-medium text-slate-700">Academic Interests (comma-separated)</label><input disabled={!canEdit} value={personalForm.academicInterests || ''} onChange={(e) => setPersonalForm({ ...personalForm, academicInterests: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" /></div>
            <div className="sm:col-span-2 lg:col-span-3"><label className="font-medium text-slate-700">Career Interests (comma-separated)</label><input disabled={!canEdit} value={personalForm.careerInterests || ''} onChange={(e) => setPersonalForm({ ...personalForm, careerInterests: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" /></div>
            <div className="sm:col-span-2 lg:col-span-3"><label className="font-medium text-slate-700">Short Bio</label><textarea disabled={!canEdit} rows={3} value={personalForm.bio || ''} onChange={(e) => setPersonalForm({ ...personalForm, bio: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" /></div>
          </div>
          {canEdit && (
            <button disabled={saving} type="submit" className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-50 cursor-pointer">
              <Save className="h-3.5 w-3.5" /> Save Personal Profile
            </button>
          )}
        </form>
      )}

      {activeTab === 'academics' && (
        <div className="space-y-5">
          <form onSubmit={handleSaveAcademics} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <h2 className="text-sm font-bold text-brand-900">Academic Background Summary</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div><label className="font-medium text-slate-700">10th Percentage</label><input type="number" step="0.01" disabled={!canEdit} value={acadForm.tenthPercentage ?? ''} onChange={(e) => setAcadForm({ ...acadForm, tenthPercentage: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" /></div>
              <div><label className="font-medium text-slate-700">Inter / Diploma %</label><input type="number" step="0.01" disabled={!canEdit} value={acadForm.interOrDiplomaPercentage ?? ''} onChange={(e) => setAcadForm({ ...acadForm, interOrDiplomaPercentage: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" /></div>
              <div><label className="font-medium text-slate-700">Current CGPA (0–10)</label><input type="number" step="0.01" disabled={!canEdit} value={acadForm.currentCgpa ?? ''} onChange={(e) => setAcadForm({ ...acadForm, currentCgpa: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" /></div>
              <div><label className="font-medium text-slate-700">Active Backlogs</label><input type="number" disabled={!canEdit} value={acadForm.activeBacklogs ?? 0} onChange={(e) => setAcadForm({ ...acadForm, activeBacklogs: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" /></div>
              <div className="sm:col-span-2"><label className="font-medium text-slate-700">Strong Subjects (comma-separated)</label><input disabled={!canEdit} value={acadForm.strongSubjects || ''} onChange={(e) => setAcadForm({ ...acadForm, strongSubjects: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" /></div>
              <div className="sm:col-span-2"><label className="font-medium text-slate-700">Improvement Areas (comma-separated)</label><input disabled={!canEdit} value={acadForm.improvementAreas || ''} onChange={(e) => setAcadForm({ ...acadForm, improvementAreas: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" /></div>
            </div>
            {canEdit && (
              <button disabled={saving} type="submit" className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-800 cursor-pointer">
                <Save className="h-3.5 w-3.5" /> Save Academic Summary
              </button>
            )}
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <h3 className="text-sm font-bold text-brand-900">Semester-Wise History</h3>
            {canEdit && (
              <form onSubmit={handleAddSemester} className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
                <input required placeholder="Semester (e.g. Sem 3)" value={semForm.semester} onChange={(e) => setSemForm({ ...semForm, semester: e.target.value })} className="rounded-lg border border-slate-200 px-2.5 py-2" />
                <input type="number" step="0.01" placeholder="SGPA" value={semForm.sgpa} onChange={(e) => setSemForm({ ...semForm, sgpa: e.target.value })} className="rounded-lg border border-slate-200 px-2.5 py-2" />
                <input type="number" step="0.01" placeholder="CGPA" value={semForm.cgpa} onChange={(e) => setSemForm({ ...semForm, cgpa: e.target.value })} className="rounded-lg border border-slate-200 px-2.5 py-2" />
                <input type="number" placeholder="Backlogs" value={semForm.backlogs} onChange={(e) => setSemForm({ ...semForm, backlogs: e.target.value })} className="rounded-lg border border-slate-200 px-2.5 py-2" />
                <input placeholder="Remarks" value={semForm.remarks} onChange={(e) => setSemForm({ ...semForm, remarks: e.target.value })} className="rounded-lg border border-slate-200 px-2.5 py-2" />
                <button type="submit" disabled={saving} className="inline-flex items-center justify-center gap-1 rounded-lg bg-brand-700 px-3 py-2 font-semibold text-white cursor-pointer"><Plus className="h-3.5 w-3.5" /> Add</button>
              </form>
            )}
            {(profile.academics?.semesterRecords || []).length === 0 ? (
              <p className="text-xs text-slate-400">No semester records added yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b text-slate-600"><tr><th className="py-2 px-3">Semester</th><th className="py-2 px-3">SGPA</th><th className="py-2 px-3">CGPA</th><th className="py-2 px-3">Backlogs</th><th className="py-2 px-3">Remarks</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {profile.academics.semesterRecords.map((sr) => (
                      <tr key={sr._id}><td className="py-2 px-3 font-semibold">{sr.semester}</td><td className="py-2 px-3 font-mono">{sr.sgpa ?? '—'}</td><td className="py-2 px-3 font-mono">{sr.cgpa ?? '—'}</td><td className="py-2 px-3">{sr.backlogs}</td><td className="py-2 px-3 text-slate-500">{sr.remarks || '—'}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'skills' && (
        <div className="space-y-5">
          {canEdit && (
            <form onSubmit={handleAddSkill} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <h2 className="text-sm font-bold text-brand-900">Record Technical Skill Assessment</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                <input required placeholder="Skill (e.g. React, Python)" value={skillForm.skillName} onChange={(e) => setSkillForm({ ...skillForm, skillName: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2" />
                <select value={skillForm.category} onChange={(e) => setSkillForm({ ...skillForm, category: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2">
                  {SKILL_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <select value={skillForm.proficiency} onChange={(e) => setSkillForm({ ...skillForm, proficiency: Number(e.target.value) })} className="rounded-lg border border-slate-200 px-3 py-2">
                  {[1, 2, 3, 4, 5].map((l) => <option key={l} value={l}>Level {l} / 5</option>)}
                </select>
                <input placeholder="Evidence / observation" value={skillForm.evidence} onChange={(e) => setSkillForm({ ...skillForm, evidence: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2" />
                <button type="submit" disabled={saving} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand-700 px-3 py-2 font-semibold text-white cursor-pointer"><Plus className="h-3.5 w-3.5" /> Save Skill</button>
              </div>
            </form>
          )}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-bold text-brand-900 mb-3">Skill Assessments (Latest & History)</h3>
            {skills.length === 0 ? <EmptyState icon={Sparkles} title="No skills assessed yet" /> : (
              <div className="divide-y divide-slate-100 text-xs">
                {skills.map((sk) => (
                  <div key={sk._id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900">{sk.skillName}</span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">{sk.category}</span>
                        {!sk.isLatest && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-700">Historical</span>}
                      </div>
                      {sk.evidence && <p className="text-slate-500 mt-0.5">{sk.evidence}</p>}
                    </div>
                    <div className="flex items-center gap-3">
                      <RatingDots value={sk.proficiency} />
                      {canEdit && (
                        <button type="button" onClick={() => handleDeleteSkill(sk._id)} className="text-slate-400 hover:text-red-600 cursor-pointer" title="Delete">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'participation' && (
        <div className="space-y-5">
          {canObserve && (
            <form onSubmit={handleAddParticipation} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <h2 className="text-sm font-bold text-brand-900">Log Classroom Interaction</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <input required placeholder="Session / topic" value={partForm.sessionTopic} onChange={(e) => setPartForm({ ...partForm, sessionTopic: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2" />
                <select value={partForm.participationType} onChange={(e) => setPartForm({ ...partForm, participationType: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2">
                  {PARTICIPATION_TYPES.map((t) => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
                </select>
                <select value={partForm.rating} onChange={(e) => setPartForm({ ...partForm, rating: Number(e.target.value) })} className="rounded-lg border border-slate-200 px-3 py-2">
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>Rating {n}/5</option>)}
                </select>
                <input placeholder="Observation note" value={partForm.observation} onChange={(e) => setPartForm({ ...partForm, observation: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2" />
              </div>
              <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer"><Plus className="h-3.5 w-3.5" /> Log Participation</button>
            </form>
          )}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-bold text-brand-900 mb-3">Participation History</h3>
            {participation.length === 0 ? <p className="text-xs text-slate-400">No classroom interactions logged yet.</p> : (
              <div className="divide-y divide-slate-100 text-xs">
                {participation.map((p) => (
                  <div key={p._id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <p className="font-semibold text-slate-900">{p.sessionTopic}</p>
                      <p className="text-[11px] text-slate-500 capitalize">{p.participationType.replace(/_/g, ' ')} • {new Date(p.date).toLocaleDateString()} • by {p.recordedBy?.name || 'Mentor'}</p>
                      {p.observation && <p className="text-slate-600 mt-0.5">{p.observation}</p>}
                    </div>
                    <RatingDots value={p.rating} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'observations' && (
        <div className="space-y-5">
          {canObserve && (
            <form onSubmit={handleAddObservation} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-brand-900">Record Evidence-Based Observation</h2>
                <span className="text-[11px] text-slate-500">Append-only audit history</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <select value={obsForm.category} onChange={(e) => setObsForm({ ...obsForm, category: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2">
                  {OBS_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <select value={obsForm.sentiment} onChange={(e) => setObsForm({ ...obsForm, sentiment: e.target.value, visibility: e.target.value === 'concern' ? 'management_only' : obsForm.visibility })} className="rounded-lg border border-slate-200 px-3 py-2">
                  <option value="positive">Positive</option>
                  <option value="neutral">Neutral</option>
                  <option value="concern">Concern (Restricted)</option>
                </select>
                <select value={obsForm.visibility} onChange={(e) => setObsForm({ ...obsForm, visibility: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2">
                  <option value="assigned_staff">Assigned Staff</option>
                  <option value="management_only">Management Only</option>
                </select>
              </div>
              <textarea required rows={2} placeholder="Specific observable behaviour..." value={obsForm.observation} onChange={(e) => setObsForm({ ...obsForm, observation: e.target.value })} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" />
              <textarea required rows={2} placeholder="Supporting evidence / concrete example (required)..." value={obsForm.evidence} onChange={(e) => setObsForm({ ...obsForm, evidence: e.target.value })} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <input placeholder="Recommended action (optional)" value={obsForm.recommendedAction} onChange={(e) => setObsForm({ ...obsForm, recommendedAction: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2" />
                <input type="date" value={obsForm.followUpDate} onChange={(e) => setObsForm({ ...obsForm, followUpDate: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2" />
              </div>
              <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer"><Plus className="h-3.5 w-3.5" /> Record Observation</button>
            </form>
          )}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="text-sm font-bold text-brand-900">Documented Observations</h3>
            {observations.length === 0 ? <p className="text-xs text-slate-400">No observations recorded (or restricted by permissions).</p> : (
              <div className="space-y-3">
                {observations.map((o) => (
                  <div key={o._id} className={`rounded-lg border p-3.5 text-xs space-y-1 ${o.sentiment === 'concern' ? 'border-rose-200 bg-rose-50/50' : o.sentiment === 'positive' ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200 bg-slate-50/50'}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">{o.category}</span>
                      <div className="flex items-center gap-2">
                        {o.visibility === 'management_only' && (
                          <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-800">
                            <ShieldAlert className="h-3 w-3" /> Management Only
                          </span>
                        )}
                        <span className="text-[11px] text-slate-500">{new Date(o.observedDate).toLocaleDateString()} • {o.observer?.name}</span>
                      </div>
                    </div>
                    <p className="text-slate-800">{o.observation}</p>
                    <p className="text-slate-600"><strong>Evidence:</strong> {o.evidence}</p>
                    {o.recommendedAction && <p className="text-slate-600"><strong>Action:</strong> {o.recommendedAction}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {(activeTab === 'progress' || activeTab === 'assessments') && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-brand-900">
              {activeTab === 'progress' ? 'Learning Progress Summary' : 'Assessment Results'}
            </h2>
            {hasPermission('manageAssessments') && (
              <Link to="/student360/assessments" className="text-xs font-semibold text-brand-700 hover:underline">Manage Assessments →</Link>
            )}
          </div>
          {assessments.length === 0 ? <p className="text-xs text-slate-400">No assessment results recorded yet.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b text-slate-600"><tr><th className="py-2 px-3">Assessment</th><th className="py-2 px-3">Type</th><th className="py-2 px-3">Score</th><th className="py-2 px-3">%</th><th className="py-2 px-3">Grade</th><th className="py-2 px-3">Date</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {assessments.map((r) => (
                    <tr key={r._id}>
                      <td className="py-2 px-3 font-semibold">{r.assessment?.title}</td>
                      <td className="py-2 px-3 capitalize text-slate-500">{r.assessment?.type?.replace(/_/g, ' ')}</td>
                      <td className="py-2 px-3 font-mono">{r.score}/{r.maxScore}</td>
                      <td className="py-2 px-3 font-mono font-semibold">{r.percentage}%</td>
                      <td className="py-2 px-3 font-bold">{r.grade}</td>
                      <td className="py-2 px-3 text-slate-500">{new Date(r.evaluationDate).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'career' && (
        <form onSubmit={handleSaveCareer} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-brand-900">Communication & Career Readiness (1–5 Scale)</h2>
            <ReadinessBadge tier={snapshot.readinessTier} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            {[
              ['englishCommunication', 'English Communication'],
              ['selfIntroduction', 'Self-Introduction'],
              ['presentationSkills', 'Presentation Skills'],
              ['resumeReadiness', 'Resume Readiness'],
              ['technicalInterviewReadiness', 'Tech Interview'],
              ['hrInterviewReadiness', 'HR Interview'],
              ['groupDiscussion', 'Group Discussion'],
            ].map(([k, label]) => (
              <div key={k}>
                <label className="font-medium text-slate-700">{label}</label>
                <select disabled={!canEdit} value={careerForm[k] ?? ''} onChange={(e) => setCareerForm({ ...careerForm, [k]: e.target.value === '' ? '' : Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2">
                  <option value="">Not assessed</option>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} / 5</option>)}
                </select>
              </div>
            ))}
            <div>
              <label className="font-medium text-slate-700">Placement Status</label>
              <select disabled={!canEdit} value={careerForm.placementStatus || 'preparing'} onChange={(e) => setCareerForm({ ...careerForm, placementStatus: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2">
                {['preparing', 'eligible', 'shortlisted', 'interviewing', 'placed', 'higher_studies', 'not_seeking'].map((s) => (
                  <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-medium text-slate-700">Internship Status</label>
              <select disabled={!canEdit} value={careerForm.internshipStatus || 'none'} onChange={(e) => setCareerForm({ ...careerForm, internshipStatus: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2">
                {['none', 'searching', 'ongoing', 'completed'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2"><label className="font-medium text-slate-700">Preferred Job Roles (comma-separated)</label><input disabled={!canEdit} value={careerForm.preferredJobRoles || ''} onChange={(e) => setCareerForm({ ...careerForm, preferredJobRoles: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" /></div>
          </div>
          {canEdit && (
            <button disabled={saving} type="submit" className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer">
              <Save className="h-3.5 w-3.5" /> Save Career Readiness
            </button>
          )}
        </form>
      )}

      {activeTab === 'projects' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <h2 className="text-sm font-bold text-brand-900">Projects</h2>
            {canEdit && (
              <form onSubmit={handleAddProject} className="space-y-2 text-xs border-b border-slate-100 pb-4">
                <input required placeholder="Project title" value={projectForm.title} onChange={(e) => setProjectForm({ ...projectForm, title: e.target.value })} className="w-full rounded-lg border border-slate-200 px-3 py-2" />
                <input placeholder="Tech stack (comma-separated)" value={projectForm.techStack} onChange={(e) => setProjectForm({ ...projectForm, techStack: e.target.value })} className="w-full rounded-lg border border-slate-200 px-3 py-2" />
                <input placeholder="Project / GitHub URL (https://...)" value={projectForm.projectUrl} onChange={(e) => setProjectForm({ ...projectForm, projectUrl: e.target.value })} className="w-full rounded-lg border border-slate-200 px-3 py-2" />
                <textarea rows={2} placeholder="Brief description" value={projectForm.description} onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })} className="w-full rounded-lg border border-slate-200 px-3 py-2" />
                <button type="submit" disabled={saving} className="inline-flex items-center gap-1 rounded-lg bg-brand-700 px-3 py-1.5 font-semibold text-white cursor-pointer"><Plus className="h-3.5 w-3.5" /> Add Project</button>
              </form>
            )}
            {(profile.projects || []).length === 0 ? <p className="text-xs text-slate-400">No projects recorded yet.</p> : (
              <div className="space-y-2 text-xs">
                {profile.projects.map((pr) => (
                  <div key={pr._id} className="rounded-lg border border-slate-200 p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">{pr.title}</span>
                      {pr.projectUrl && <a href={pr.projectUrl} target="_blank" rel="noreferrer" className="text-brand-700"><ExternalLink className="h-3.5 w-3.5" /></a>}
                    </div>
                    {pr.description && <p className="text-slate-600 mt-1">{pr.description}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <h2 className="text-sm font-bold text-brand-900">Achievements</h2>
            {canEdit && (
              <form onSubmit={handleAddAchievement} className="space-y-2 text-xs border-b border-slate-100 pb-4">
                <input required placeholder="Achievement title" value={achievementForm.title} onChange={(e) => setAchievementForm({ ...achievementForm, title: e.target.value })} className="w-full rounded-lg border border-slate-200 px-3 py-2" />
                <div className="grid grid-cols-2 gap-2">
                  <select value={achievementForm.category} onChange={(e) => setAchievementForm({ ...achievementForm, category: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2">
                    {['academic', 'hackathon', 'certification', 'competition', 'leadership', 'sports', 'community', 'other'].map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <input placeholder="Issuer" value={achievementForm.issuer} onChange={(e) => setAchievementForm({ ...achievementForm, issuer: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2" />
                </div>
                <input placeholder="Description" value={achievementForm.description} onChange={(e) => setAchievementForm({ ...achievementForm, description: e.target.value })} className="w-full rounded-lg border border-slate-200 px-3 py-2" />
                <button type="submit" disabled={saving} className="inline-flex items-center gap-1 rounded-lg bg-brand-700 px-3 py-1.5 font-semibold text-white cursor-pointer"><Plus className="h-3.5 w-3.5" /> Add Achievement</button>
              </form>
            )}
            {(profile.achievements || []).length === 0 ? <p className="text-xs text-slate-400">No achievements recorded yet.</p> : (
              <div className="space-y-2 text-xs">
                {profile.achievements.map((ac) => (
                  <div key={ac._id} className="rounded-lg border border-slate-200 p-3">
                    <p className="font-bold text-slate-900">{ac.title}</p>
                    <p className="text-[11px] text-slate-500 capitalize">{ac.category}{ac.issuer ? ` • ${ac.issuer}` : ''}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'evaluations' && (
        <div className="space-y-5">
          {canObserve && (
            <form onSubmit={handleAddEvaluation} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <h2 className="text-sm font-bold text-brand-900">Submit Monthly Mentor Evaluation (Immutable Snapshot)</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div><label className="font-medium text-slate-700">Period (YYYY-MM)</label><input required value={evalForm.periodLabel} onChange={(e) => setEvalForm({ ...evalForm, periodLabel: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2" /></div>
                {[
                  ['academicProgress', 'Academic Progress'],
                  ['technicalImprovement', 'Technical Improvement'],
                  ['classroomInteraction', 'Classroom Interaction'],
                  ['communication', 'Communication'],
                  ['problemSolving', 'Problem Solving'],
                  ['learningConsistency', 'Learning Consistency'],
                  ['careerReadiness', 'Career Readiness'],
                ].map(([k, label]) => (
                  <div key={k}><label className="font-medium text-slate-700">{label}</label><select value={evalForm[k]} onChange={(e) => setEvalForm({ ...evalForm, [k]: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2">{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} / 5</option>)}</select></div>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <textarea rows={2} placeholder="Strengths" value={evalForm.strengths} onChange={(e) => setEvalForm({ ...evalForm, strengths: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2" />
                <textarea rows={2} placeholder="Improvement areas" value={evalForm.improvementAreas} onChange={(e) => setEvalForm({ ...evalForm, improvementAreas: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2" />
                <textarea rows={2} placeholder="Next month's goals" value={evalForm.nextMonthGoals} onChange={(e) => setEvalForm({ ...evalForm, nextMonthGoals: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2" />
                <select value={evalForm.supportFlag} onChange={(e) => setEvalForm({ ...evalForm, supportFlag: e.target.value })} className="rounded-lg border border-slate-200 px-3 py-2 h-fit">
                  <option value="none">Support Flag: None</option>
                  <option value="needs_support">Needs Academic Support</option>
                  <option value="showing_improvement">Showing Improvement</option>
                  <option value="high_potential">High Potential</option>
                </select>
              </div>
              <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer"><Save className="h-3.5 w-3.5" /> Save Monthly Evaluation</button>
            </form>
          )}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="text-sm font-bold text-brand-900">Evaluation History</h3>
            {evaluations.length === 0 ? <p className="text-xs text-slate-400">No evaluations submitted yet.</p> : evaluations.map((ev) => (
              <div key={ev._id} className="rounded-lg border border-slate-200 p-4 text-xs space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2"><span className="font-bold text-brand-900">{ev.periodLabel}</span><SupportFlagBadge flag={ev.supportFlag} /></div>
                  <div className="flex items-center gap-2"><RatingDots value={ev.overallScore} /><span className="text-slate-400">{ev.evaluator?.name}</span></div>
                </div>
                {ev.strengths && <p><strong>Strengths:</strong> {ev.strengths}</p>}
                {ev.improvementAreas && <p><strong>Improvement:</strong> {ev.improvementAreas}</p>}
                {ev.nextMonthGoals && <p><strong>Next Goals:</strong> {ev.nextMonthGoals}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'attendance' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-brand-900 flex items-center gap-2">
              <CalendarCheck className="h-4 w-4 text-brand-700" />
              <span>Attendance Summary (Live from Existing Attendance Module)</span>
            </h2>
            <Link to={`/students/${studentId}/attendance`} className="text-xs font-semibold text-brand-700 hover:underline">
              Open Full Attendance History →
            </Link>
          </div>
          {attendanceData?.summary ? (
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-xs">
              <div className="rounded-lg bg-slate-50 border p-3"><p className="text-slate-500">Attendance %</p><p className="text-xl font-bold text-brand-900">{attendanceData.summary.percentage}%</p></div>
              <div className="rounded-lg bg-slate-50 border p-3"><p className="text-slate-500">Working Days</p><p className="text-xl font-bold">{attendanceData.summary.workingDays}</p></div>
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3"><p className="text-emerald-700">Present</p><p className="text-xl font-bold text-emerald-800">{attendanceData.summary.presentDays}</p></div>
              <div className="rounded-lg bg-amber-50 border border-amber-200 p-3"><p className="text-amber-700">Late</p><p className="text-xl font-bold text-amber-800">{attendanceData.summary.lateDays}</p></div>
              <div className="rounded-lg bg-rose-50 border border-rose-200 p-3"><p className="text-rose-700">Absent</p><p className="text-xl font-bold text-rose-800">{attendanceData.summary.absentDays}</p></div>
              <div className="rounded-lg bg-purple-50 border border-purple-200 p-3"><p className="text-purple-700">Leave / OD</p><p className="text-xl font-bold text-purple-800">{attendanceData.summary.leaveDays + attendanceData.summary.onDutyDays}</p></div>
            </div>
          ) : (
            <p className="text-xs text-slate-400">No attendance summary available for this student yet.</p>
          )}
        </div>
      )}
    </div>
  );
}
