import api from './api'

const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '')

export const authService = {
  getProviders: () => api.get('/auth/providers'),
  login: (credentials) => api.post('/auth/login', credentials),
  register: (payload) => api.post('/auth/register', payload),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (payload) => api.post('/auth/reset-password', payload),
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me'),
  listUsers: () => api.get('/auth/users'),
  createUser: (data) => api.post('/auth/users', data),
  updateUserRole: (id, role) => api.patch(`/auth/users/${id}/role`, { role }),
  getGoogleAuthUrl: ({ mode = 'login', redirect = '/dashboard' } = {}) => {
    const params = new URLSearchParams({ mode, redirect })
    return `${API_BASE}/auth/google?${params.toString()}`
  },
}
