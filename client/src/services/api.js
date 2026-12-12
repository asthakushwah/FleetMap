import axios from 'axios'
import { supabase } from '../lib/supabase'

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api'
export const TOKEN_STORAGE_KEY = 'fleetmap_token'

let currentAccessToken = null

export function setAuthToken(token) {
  currentAccessToken = token || null
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token)
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY)
    }
  } catch {
    // ignore storage errors
  }
}

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use(async (config) => {
  let token = currentAccessToken
  if (!token) {
    try {
      token = localStorage.getItem(TOKEN_STORAGE_KEY)
    } catch {
      token = null
    }
  }
  if (!token) {
    try {
      const { data } = await supabase.auth.getSession()
      token = data?.session?.access_token || null
      if (token) {
        setAuthToken(token)
      }
    } catch {
      token = null
    }
  }

  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status
    const url = error.config?.url || ''
    if (status === 401 && !url.includes('/auth/login')) {
      window.dispatchEvent(new CustomEvent('fleetmap:unauthorized'))
    }
    if (import.meta.env.DEV && !(status === 401 && url.includes('/auth/me'))) {
      console.error('[API Error]', status, url, error.response?.data?.message || error.message)
    }
    return Promise.reject(error)
  }
)

export default api
