/**
 * eventService.js — Geofence event and alert API calls.
 */
import api from './api'

export const eventService = {
  getAll: (params = {}) => api.get('/events', { params }),
  getById: (id) => api.get(`/events/${id}`),
}
