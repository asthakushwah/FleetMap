/**
 * vehicleService.js — All vehicle-related API calls.
 */
import api from './api'

export const vehicleService = {
  getAll: (params = {}) => api.get('/vehicles', { params }),
  getById: (id) => api.get(`/vehicles/${id}`),
  create: (data) => api.post('/vehicles', data),
  update: (id, data) => api.patch(`/vehicles/${id}`, data),
  delete: (id) => api.delete(`/vehicles/${id}`),
  getHistory: (id, params = {}) => api.get(`/vehicles/${id}/history`, { params }),
}
