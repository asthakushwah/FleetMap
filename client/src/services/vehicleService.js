import api from './api'

export const vehicleService = {
  getAll: (params = {}) => api.get('/vehicles', { params }),
  getById: (id) => api.get(`/vehicles/${id}`),
  create: (data) => api.post('/vehicles', data),
  update: (id, data) => api.patch(`/vehicles/${id}`, data),
  assignDriver: (id, data) => api.patch(`/vehicles/${id}/driver`, data),
  delete: (id) => api.delete(`/vehicles/${id}`),
  getHistory: (id, params = {}) => api.get(`/vehicles/${id}/history`, { params }),
  getLocations: (id, params = {}) => api.get(`/vehicles/${id}/locations`, { params }),
  ingestTelemetry: (id, data) => api.post(`/vehicles/${id}/telemetry`, data),
}
