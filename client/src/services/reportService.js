import api from './api'

export const reportService = {
  getSummary: (range = '7d') => api.get(`/reports/summary?range=${range}`),
  getExportUrl: (range = '7d') => `${import.meta.env.VITE_API_URL || 'http://localhost:3001/api'}/reports/export?range=${range}`,
}
