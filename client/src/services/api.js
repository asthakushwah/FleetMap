/**
 * api.js — Axios instance pre-configured for the FleetMap backend.
 *
 * All API calls go through this instance so the base URL and headers
 * are set in one place. If the user changes VITE_API_URL, every call
 * updates automatically.
 */
import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Global response interceptor — log errors in development
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (import.meta.env.DEV) {
      console.error('[API Error]', error.response?.status, error.config?.url, error.message)
    }
    return Promise.reject(error)
  }
)

export default api
