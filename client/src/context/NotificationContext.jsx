/**
 * NotificationContext.jsx — Authenticated persistent notifications & SSE sync.
 */
import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react'
import { alertService } from '../services/alertService'
import { useEventStream } from './EventStreamContext'
import { useAuth } from './AuthContext'
import { useToast } from './ToastContext'

const NotificationContext = createContext(null)
const PREF_STORAGE_KEY = 'fleetmap_alert_prefs'

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREF_STORAGE_KEY)
    return raw ? JSON.parse(raw) : { toastEnabled: true }
  } catch {
    return { toastEnabled: true }
  }
}

export function NotificationProvider({ children }) {
  const { isAuthenticated, canManageOperations } = useAuth()
  const { subscribe, isConnected } = useEventStream()
  const { addToast } = useToast()

  const [alerts, setAlerts] = useState([])
  const [unresolvedCount, setUnresolvedCount] = useState(0)
  const [prefs, setPrefs] = useState(loadPrefs)

  const fetchAlerts = useCallback(async () => {
    if (!isAuthenticated) {
      setAlerts([])
      setUnresolvedCount(0)
      return
    }
    try {
      const res = await alertService.getAll({ limit: 20, page: 1 })
      setAlerts(res.data.data || [])
      setUnresolvedCount(res.data.unresolvedCount ?? 0)
    } catch {
      // ignore transient connectivity errors
    }
  }, [isAuthenticated])

  useEffect(() => {
    fetchAlerts()
  }, [fetchAlerts])

  useEffect(() => {
    if (isAuthenticated && isConnected) {
      fetchAlerts()
    }
  }, [isAuthenticated, isConnected, fetchAlerts])

  const toggleToastEnabled = useCallback(() => {
    setPrefs((prev) => {
      const next = { ...prev, toastEnabled: !prev.toastEnabled }
      try {
        localStorage.setItem(PREF_STORAGE_KEY, JSON.stringify(next))
      } catch {
        // ignore
      }
      return next
    })
  }, [])

  useEffect(() => {
    if (!isAuthenticated) return undefined

    const unsubNewAlert = subscribe('alert:new', (alert) => {
      setAlerts((prev) => [alert, ...prev.filter((a) => a._id !== alert._id)].slice(0, 20))
      if (alert.status !== 'Resolved') {
        setUnresolvedCount((c) => c + 1)
      }
    })

    const unsubUpdatedAlert = subscribe('alert:updated', (payload) => {
      if (payload.bulk) {
        fetchAlerts()
        return
      }
      setAlerts((prev) => prev.map((a) => (a._id === payload._id ? payload : a)))
      fetchAlerts()
    })

    const unsubEnter = subscribe('geofence:enter', (ev) => {
      if (prefs.toastEnabled) {
        addToast({
          type: 'enter',
          title: 'Geofence Entry',
          message: `${ev.vehicleName} entered ${ev.geofenceName}`,
          duration: 4500,
        })
      }
    })

    const unsubExit = subscribe('geofence:exit', (ev) => {
      if (prefs.toastEnabled) {
        addToast({
          type: 'exit',
          title: 'Geofence Exit',
          message: `${ev.vehicleName} exited ${ev.geofenceName}`,
          duration: 4500,
        })
      }
    })

    return () => {
      unsubNewAlert()
      unsubUpdatedAlert()
      unsubEnter()
      unsubExit()
    }
  }, [isAuthenticated, subscribe, prefs.toastEnabled, addToast, fetchAlerts])

  const acknowledgeAlert = useCallback(async (id) => {
    if (!canManageOperations) return
    try {
      const res = await alertService.acknowledge(id)
      const updated = res.data.data
      setAlerts((prev) => prev.map((a) => (a._id === id ? updated : a)))
      fetchAlerts()
    } catch {
      // handled by caller
    }
  }, [canManageOperations, fetchAlerts])

  const acknowledgeAll = useCallback(async () => {
    if (!canManageOperations) return
    try {
      await alertService.acknowledgeAll()
      await fetchAlerts()
    } catch {
      // ignore
    }
  }, [canManageOperations, fetchAlerts])

  const newAlertCount = useMemo(
    () => alerts.filter((a) => a.status === 'New').length,
    [alerts]
  )

  return (
    <NotificationContext.Provider
      value={{
        notifications: alerts,
        unreadCount: newAlertCount,
        unresolvedCount,
        acknowledgeAlert,
        markAllAsRead: acknowledgeAll,
        refreshNotifications: fetchAlerts,
        toastEnabled: prefs.toastEnabled,
        toggleToastEnabled,
      }}
    >
      {children}
    </NotificationContext.Provider>
  )
}

export function useNotifications() {
  const ctx = useContext(NotificationContext)
  if (!ctx) throw new Error('useNotifications must be used inside NotificationProvider')
  return ctx
}
