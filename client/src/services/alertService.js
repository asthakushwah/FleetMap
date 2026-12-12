/**
 * alertService.js — Persistent alert management API calls.
 */
import api from './api'

export const alertService = {
  getAll: (params = {}) => api.get('/alerts', { params }),
  acknowledge: (id) => api.patch(`/alerts/${id}/acknowledge`),
  resolve: (id) => api.patch(`/alerts/${id}/resolve`),
  acknowledgeAll: () => api.patch('/alerts/acknowledge-all'),
}
