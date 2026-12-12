/**
 * VehicleContext.jsx — Authenticated live fleet state synchronized via SSE.
 */
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { vehicleService } from '../services/vehicleService'
import { useEventStream } from './EventStreamContext'
import { useAuth } from './AuthContext'

const VehicleContext = createContext(null)

export function VehicleProvider({ children }) {
  const { isAuthenticated } = useAuth()
  const { subscribe, isConnected } = useEventStream()

  const [vehicles, setVehicles] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [selectedVehicleId, setSelectedVehicleId] = useState(null)

  const fetchVehicles = useCallback(async () => {
    if (!isAuthenticated) {
      setVehicles([])
      setLoading(false)
      return
    }
    try {
      setLoading(true)
      setError(null)
      const res = await vehicleService.getAll()
      setVehicles(res.data.data || [])
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to fetch vehicles')
    } finally {
      setLoading(false)
    }
  }, [isAuthenticated])

  useEffect(() => {
    fetchVehicles()
  }, [fetchVehicles])

  useEffect(() => {
    if (isAuthenticated && isConnected) {
      fetchVehicles()
    }
  }, [isAuthenticated, isConnected, fetchVehicles])

  useEffect(() => {
    if (!isAuthenticated) return undefined

    const unsubLocation = subscribe('vehicle:location', (payload) => {
      setVehicles((prev) =>
        prev.map((v) => {
          const matches =
            v._id === payload.vehicleId ||
            v.id === payload.vehicleId ||
            (payload.vehicleFleetId && v.vehicleId === payload.vehicleFleetId)
          if (!matches) return v
          return {
            ...v,
            latitude:   payload.latitude,
            longitude:  payload.longitude,
            speed:      payload.speed,
            heading:    payload.heading,
            status:     payload.status,
            lastUpdate: payload.timestamp,
          }
        })
      )
    })

    const unsubStatus = subscribe('vehicle:status', (payload) => {
      setVehicles((prev) =>
        prev.map((v) =>
          v._id === payload.vehicleId || v.id === payload.vehicleId
            ? { ...v, status: payload.status, lastUpdate: payload.timestamp }
            : v
        )
      )
    })

    return () => {
      unsubLocation()
      unsubStatus()
    }
  }, [isAuthenticated, subscribe])

  const selectVehicle = useCallback((id) => {
    setSelectedVehicleId(id)
  }, [])

  return (
    <VehicleContext.Provider
      value={{
        vehicles,
        loading,
        error,
        refetch: fetchVehicles,
        selectedVehicleId,
        selectVehicle,
      }}
    >
      {children}
    </VehicleContext.Provider>
  )
}

export function useVehicles() {
  const ctx = useContext(VehicleContext)
  if (!ctx) throw new Error('useVehicles must be used inside VehicleProvider')
  return ctx
}
