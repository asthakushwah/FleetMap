/**
 * dashboardService.js — Dashboard stats API call.
 */
import api from './api'

export const dashboardService = {
  getStats: () => api.get('/dashboard/stats'),
}
