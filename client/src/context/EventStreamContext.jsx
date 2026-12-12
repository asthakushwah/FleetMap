/**
 * EventStreamContext.jsx — Authenticated single shared SSE connection.
 */
import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react'
import { useAuth } from './AuthContext'

const EventStreamContext = createContext(null)

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3001/api'
const STREAM_BASE = `${API_BASE.replace(/\/$/, '')}/events/stream`

export function EventStreamProvider({ children }) {
  const { token, isAuthenticated } = useAuth()
  const [isConnected, setIsConnected] = useState(false)
  const [connectionError, setConnectionError] = useState(null)
  const [simulationMode, setSimulationMode] = useState(true)
  const [lastEventAt, setLastEventAt] = useState(null)

  const listenersRef = useRef(new Map())
  const esRef = useRef(null)

  const dispatchEvent = useCallback((eventType, rawData) => {
    setLastEventAt(new Date().toISOString())
    let parsed = rawData
    try {
      parsed = JSON.parse(rawData)
    } catch {
      // string fallback
    }
    const set = listenersRef.current.get(eventType)
    if (set) {
      set.forEach((handler) => {
        try {
          handler(parsed)
        } catch (err) {
          console.error(`[SSE] Handler error for ${eventType}:`, err)
        }
      })
    }
  }, [])

  useEffect(() => {
    if (!isAuthenticated || !token) {
      setIsConnected(false)
      setConnectionError(null)
      return undefined
    }

    const url = `${STREAM_BASE}?token=${encodeURIComponent(token)}`
    const es = new EventSource(url, { withCredentials: true })
    esRef.current = es

    es.onopen = () => {
      setIsConnected(true)
      setConnectionError(null)
    }

    es.onerror = () => {
      setIsConnected(false)
      setConnectionError('Telemetry stream reconnecting...')
    }

    const onConnected = (e) => {
      setIsConnected(true)
      setConnectionError(null)
      try {
        const data = JSON.parse(e.data)
        if (typeof data.simulationMode === 'boolean') {
          setSimulationMode(data.simulationMode)
        }
      } catch {
        // ignore
      }
      dispatchEvent('connected', e.data)
    }

    const eventTypes = [
      'vehicle:location',
      'vehicle:status',
      'geofence:enter',
      'geofence:exit',
      'route:deviation',
      'alert:new',
      'alert:updated',
    ]

    const boundHandlers = new Map()
    es.addEventListener('connected', onConnected)

    for (const type of eventTypes) {
      const fn = (e) => dispatchEvent(type, e.data)
      boundHandlers.set(type, fn)
      es.addEventListener(type, fn)
    }

    return () => {
      es.removeEventListener('connected', onConnected)
      for (const [type, fn] of boundHandlers.entries()) {
        es.removeEventListener(type, fn)
      }
      es.close()
      esRef.current = null
      setIsConnected(false)
    }
  }, [isAuthenticated, token, dispatchEvent])

  const subscribe = useCallback((eventType, handler) => {
    if (!listenersRef.current.has(eventType)) {
      listenersRef.current.set(eventType, new Set())
    }
    const set = listenersRef.current.get(eventType)
    set.add(handler)
    return () => {
      set.delete(handler)
    }
  }, [])

  return (
    <EventStreamContext.Provider
      value={{
        isConnected,
        connectionError,
        simulationMode,
        lastEventAt,
        subscribe,
      }}
    >
      {children}
    </EventStreamContext.Provider>
  )
}

export function useEventStream() {
  const ctx = useContext(EventStreamContext)
  if (!ctx) throw new Error('useEventStream must be used inside EventStreamProvider')
  return ctx
}
