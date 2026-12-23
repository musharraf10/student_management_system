import api from './api';

export const managerService = {
  async getManagers(params = {}) {
    const response = await api.get('/managers', { params });
    return response.data;
  },

  async getManagerById(id) {
    const response = await api.get(`/managers/${id}`);
    return response.data;
  },

  async createManager(data) {
    const response = await api.post('/managers', data);
    return response.data;
  },

  async updateManager(id, data) {
    const response = await api.put(`/managers/${id}`, data);
    return response.data;
  },

  async updateManagerStatus(id, status, reason = '') {
    const response = await api.patch(`/managers/${id}/status`, { status, reason });
    return response.data;
  },

  async archiveManager(id, reason = '') {
    const response = await api.delete(`/managers/${id}`, { data: { reason } });
    return response.data;
  },

  async getManagerAssignments(id) {
    const response = await api.get(`/managers/${id}/assignments`);
    return response.data;
  },

  async updateManagerAssignments(id, payload) {
    const response = await api.put(`/managers/${id}/assignments`, payload);
    return response.data;
  },

  async getAuditLogs(params = {}) {
    const response = await api.get('/managers/audit-logs', { params });
    return response.data;
  },
};

export default managerService;
