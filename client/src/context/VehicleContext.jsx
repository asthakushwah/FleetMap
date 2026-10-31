/**
 * VehicleContext.jsx
 *
 * Stores the live vehicle list and updates it in real time via Socket.IO.
 * Components that need vehicle data (map, dashboard, vehicle list) all
 * read from this single source of truth instead of making duplicate API calls.
 */
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { vehicleService } from '../services/vehicleService'
import { useSocket } from './SocketContext'

const VehicleContext = createContext(null)

export function VehicleProvider({ children }) {
  const [vehicles, setVehicles] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const { socket, isConnected } = useSocket()

  const fetchVehicles = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const res = await vehicleService.getAll()
      setVehicles(res.data.data || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  // Initial load
  useEffect(() => {
    fetchVehicles()
  }, [fetchVehicles])

  // Re-fetch after reconnect to sync any missed updates
  useEffect(() => {
    if (isConnected) {
      fetchVehicles()
    }
  }, [isConnected, fetchVehicles])

  // Live location updates from the simulator
  useEffect(() => {
    function onVehicleLocation(payload) {
      setVehicles((prev) =>
        prev.map((v) =>
          v._id === payload.vehicleId || v.vehicleId === payload.vehicleId
            ? {
                ...v,
                latitude: payload.latitude,
                longitude: payload.longitude,
                speed: payload.speed,
                heading: payload.heading,
                status: payload.status,
                lastUpdate: payload.timestamp,
              }
            : v
        )
      )
    }

    function onVehicleStatus(payload) {
      setVehicles((prev) =>
        prev.map((v) =>
          v._id === payload.vehicleId ? { ...v, status: payload.status } : v
        )
      )
    }

    socket.on('vehicle:location', onVehicleLocation)
    socket.on('vehicle:status', onVehicleStatus)

    return () => {
      socket.off('vehicle:location', onVehicleLocation)
      socket.off('vehicle:status', onVehicleStatus)
    }
  }, [socket])

  return (
    <VehicleContext.Provider value={{ vehicles, loading, error, refetch: fetchVehicles }}>
      {children}
    </VehicleContext.Provider>
  )
}

export function useVehicles() {
  const ctx = useContext(VehicleContext)
  if (!ctx) throw new Error('useVehicles must be used inside VehicleProvider')
  return ctx
}
