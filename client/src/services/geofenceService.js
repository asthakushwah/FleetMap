/**
 * geofenceService.js — All geofence-related API calls.
 */
import api from './api'

export const geofenceService = {
  getAll: () => api.get('/geofences'),
  getById: (id) => api.get(`/geofences/${id}`),
  create: (data) => api.post('/geofences', data),
  update: (id, data) => api.patch(`/geofences/${id}`, data),
  delete: (id) => api.delete(`/geofences/${id}`),
}
