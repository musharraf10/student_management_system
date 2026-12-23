import api from './api';

const expectJsonObject = (res, endpointName) => {
  const payload = res?.data;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error(
      `Unexpected server response from ${endpointName} (expected JSON). Ensure the backend API server is running and up to date.`
    );
  }
  if (payload.success === false) {
    throw new Error(payload.message || `Request to ${endpointName} failed.`);
  }
  return payload;
};

const downloadExcelBlob = (data, fileName) => {
  const blob = new Blob([data], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};

export const student360Service = {
  // Dashboard & Directory
  getDashboard: async (params = {}) => (await api.get('/student360/dashboard', { params })).data,
  getTrends: async (params = {}) => (await api.get('/student360/dashboard/trends', { params })).data,
  getDirectory: async (params = {}) => (await api.get('/student360/students/directory', { params })).data,
  getAuditLogs: async (params = {}) => (await api.get('/student360/audit-logs', { params })).data,

  // Profile & Overview
  getProfile: async (studentId) => (await api.get(`/student360/students/${studentId}`)).data,
  getOverview: async (studentId) => (await api.get(`/student360/students/${studentId}/overview`)).data,
  saveProfile: async (studentId, payload) =>
    (await api.put(`/student360/students/${studentId}/profile`, payload)).data,

  // Academics
  getAcademics: async (studentId) => (await api.get(`/student360/students/${studentId}/academics`)).data,
  addSemesterRecord: async (studentId, payload) =>
    (await api.post(`/student360/students/${studentId}/academics`, payload)).data,
  updateSemesterRecord: async (recordId, payload) =>
    (await api.put(`/student360/academics/${recordId}`, payload)).data,

  // Skills
  getSkills: async (studentId, includeHistory = false) =>
    (await api.get(`/student360/students/${studentId}/skills`, { params: { includeHistory } })).data,
  addSkill: async (studentId, payload) =>
    (await api.post(`/student360/students/${studentId}/skills`, payload)).data,
  updateSkill: async (skillId, payload) => (await api.put(`/student360/skills/${skillId}`, payload)).data,
  deleteSkill: async (skillId) => (await api.delete(`/student360/skills/${skillId}`)).data,

  // Participation
  getParticipation: async (studentId, params = {}) =>
    (await api.get(`/student360/students/${studentId}/participation`, { params })).data,
  addParticipation: async (studentId, payload) =>
    (await api.post(`/student360/students/${studentId}/participation`, payload)).data,

  // Behavioural Observations
  getObservations: async (studentId, params = {}) =>
    (await api.get(`/student360/students/${studentId}/observations`, { params })).data,
  addObservation: async (studentId, payload) =>
    (await api.post(`/student360/students/${studentId}/observations`, payload)).data,

  // Assessments
  getAssessments: async (params = {}) => (await api.get('/student360/assessments', { params })).data,
  createAssessment: async (payload) => (await api.post('/student360/assessments', payload)).data,
  getAssessmentById: async (assessmentId) =>
    (await api.get(`/student360/assessments/${assessmentId}`)).data,
  updateAssessment: async (assessmentId, payload) =>
    (await api.put(`/student360/assessments/${assessmentId}`, payload)).data,
  saveAssessmentResults: async (assessmentId, results) =>
    (await api.post(`/student360/assessments/${assessmentId}/results`, { results })).data,
  getStudentAssessments: async (studentId) =>
    (await api.get(`/student360/students/${studentId}/assessments`)).data,

  // Career Readiness
  getCareerReadiness: async (studentId) =>
    (await api.get(`/student360/students/${studentId}/career`)).data,
  saveCareerReadiness: async (studentId, payload) =>
    (await api.put(`/student360/students/${studentId}/career`, payload)).data,

  // Mentor Evaluations
  getEvaluations: async (studentId) =>
    (await api.get(`/student360/students/${studentId}/evaluations`)).data,
  addEvaluation: async (studentId, payload) =>
    (await api.post(`/student360/students/${studentId}/evaluations`, payload)).data,

  // Shortlisting
  getShortlists: async (params = {}) =>
    expectJsonObject(await api.get('/student360/shortlists', { params }), 'Shortlists'),
  createShortlist: async (payload) =>
    expectJsonObject(await api.post('/student360/shortlists', payload), 'Create Shortlist'),
  getShortlistById: async (id) =>
    expectJsonObject(await api.get(`/student360/shortlists/${id}`), 'Shortlist Details'),
  updateShortlist: async (id, payload) =>
    expectJsonObject(await api.put(`/student360/shortlists/${id}`, payload), 'Update Shortlist'),
  addStudentToShortlist: async (id, payload) =>
    expectJsonObject(await api.post(`/student360/shortlists/${id}/students`, payload), 'Add Student to Shortlist'),
  removeStudentFromShortlist: async (id, studentId) =>
    expectJsonObject(await api.delete(`/student360/shortlists/${id}/students/${studentId}`), 'Remove Student from Shortlist'),

  // Exports
  exportStudentReport: async (studentId, includeContacts = false) => {
    const res = await api.get(`/student360/reports/student/${studentId}`, {
      params: { includeContacts },
      responseType: 'blob',
    });
    downloadExcelBlob(res.data, `Student360_${studentId}.xlsx`);
  },
  exportCohort: async (params = {}) => {
    const res = await api.get('/student360/reports/export', {
      params,
      responseType: 'blob',
    });
    downloadExcelBlob(res.data, `Student360_Cohort_${new Date().toISOString().split('T')[0]}.xlsx`);
  },
  exportShortlist: async (shortlistId, name = 'Shortlist') => {
    const res = await api.get(`/student360/reports/shortlist/${shortlistId}`, {
      responseType: 'blob',
    });
    downloadExcelBlob(res.data, `${name.replace(/[^a-zA-Z0-9_-]/g, '_')}.xlsx`);
  },

  // Performance Rankings
  getRankings: async (params = {}) =>
    expectJsonObject(await api.get('/student360/rankings', { params }), 'Student Rankings'),
  getStudentRanking: async (studentId) =>
    expectJsonObject(await api.get(`/student360/rankings/${studentId}`), 'Student Ranking Detail'),
  getRankingHistory: async (params = {}) =>
    expectJsonObject(await api.get('/student360/rankings/history', { params }), 'Ranking History'),
  getRankingConfig: async () =>
    expectJsonObject(await api.get('/student360/rankings/config'), 'Ranking Settings'),
  updateRankingConfig: async (payload) =>
    expectJsonObject(await api.put('/student360/rankings/config', payload), 'Update Ranking Settings'),
  createRankingSnapshot: async (periodLabel) =>
    expectJsonObject(await api.post('/student360/rankings/snapshots', { periodLabel }), 'Create Ranking Snapshot'),
};

export default student360Service;
