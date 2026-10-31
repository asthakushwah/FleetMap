/**
 * VehicleDetail.jsx — Individual vehicle profile with history and events.
 */
import React, { useState, useEffect, useCallback } from 'react'
import { useParams, Link } from 'react-router-dom'
import {
  ArrowLeft, Truck, MapPin, Gauge, Navigation,
  Clock, RefreshCw, AlertTriangle, Shield,
} from 'lucide-react'
import { vehicleService } from '../services/vehicleService'
import { eventService } from '../services/eventService'
import { useSocket } from '../context/SocketContext'
import StatusBadge from '../components/StatusBadge'
import { formatDistanceToNow, formatDateTime } from '../utils/time'

function InfoRow({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-3 py-2.5 border-b border-border last:border-0">
      <Icon size={14} className="text-slate-500 shrink-0" />
      <span className="text-xs text-slate-500 w-28 shrink-0">{label}</span>
      <span className="text-sm text-white font-medium">{value ?? '—'}</span>
    </div>
  )
}

export default function VehicleDetail() {
  const { id } = useParams()
  const { socket } = useSocket()
  const [vehicle, setVehicle] = useState(null)
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    try {
      setLoading(true)
      const [vRes, eRes] = await Promise.all([
        vehicleService.getById(id),
        eventService.getAll({ vehicleId: id, limit: 10 }),
      ])
      setVehicle(vRes.data.data)
      setEvents(eRes.data.data || [])
    } catch (err) {
      setError('Vehicle not found')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => { load() }, [load])

  // Live location updates
  useEffect(() => {
    function onLocation(payload) {
      if (payload.vehicleId === id || payload.vehicleId === vehicle?._id) {
        setVehicle((prev) => prev ? {
          ...prev,
          latitude: payload.latitude,
          longitude: payload.longitude,
          speed: payload.speed,
          heading: payload.heading,
          lastUpdate: payload.timestamp,
        } : prev)
      }
    }
    socket.on('vehicle:location', onLocation)
    return () => socket.off('vehicle:location', onLocation)
  }, [socket, id, vehicle?._id])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw size={18} className="animate-spin text-slate-400" />
      </div>
    )
  }

  if (error || !vehicle) {
    return (
      <div className="p-6">
        <Link to="/vehicles" className="btn-secondary mb-4 inline-flex">
          <ArrowLeft size={14} /> Back to Vehicles
        </Link>
        <div className="bg-red-900/20 border border-red-800/40 rounded-xl p-5 flex items-center gap-3">
          <AlertTriangle size={18} className="text-red-400" />
          <p className="text-sm text-red-300">{error || 'Vehicle not found'}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="p-6 space-y-5">
      <Link to="/vehicles" className="btn-secondary inline-flex">
        <ArrowLeft size={14} /> Back to Vehicles
      </Link>

      {/* Header */}
      <div className="card">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-xl bg-navy-800 border border-navy-700 flex items-center justify-center shrink-0">
            <Truck size={24} className="text-navy-400" />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="text-xl font-bold text-white">{vehicle.name}</h2>
              <StatusBadge status={vehicle.status} />
            </div>
            <p className="text-sm text-slate-400 mt-0.5">{vehicle.registrationNumber}</p>
            <p className="text-xs text-slate-500 mt-1">
              Last update: {vehicle.lastUpdate ? formatDistanceToNow(vehicle.lastUpdate) : 'Unknown'}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Location details */}
        <div className="card">
          <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
            <MapPin size={14} className="text-slate-400" /> Location
          </h3>
          <InfoRow icon={MapPin}     label="Latitude"    value={vehicle.latitude?.toFixed(6)} />
          <InfoRow icon={MapPin}     label="Longitude"   value={vehicle.longitude?.toFixed(6)} />
          <InfoRow icon={Gauge}      label="Speed"       value={vehicle.speed != null ? `${vehicle.speed.toFixed(1)} km/h` : null} />
          <InfoRow icon={Navigation} label="Heading"     value={vehicle.heading != null ? `${vehicle.heading}°` : null} />
          <InfoRow icon={Clock}      label="Last Update" value={vehicle.lastUpdate ? formatDateTime(vehicle.lastUpdate) : null} />
        </div>

        {/* Vehicle details */}
        <div className="card">
          <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
            <Truck size={14} className="text-slate-400" /> Vehicle Info
          </h3>
          <InfoRow icon={Truck}    label="Vehicle ID"   value={vehicle.vehicleId} />
          <InfoRow icon={Truck}    label="Type"         value={vehicle.vehicleType} />
          <InfoRow icon={Truck}    label="Name"         value={vehicle.name} />
          <InfoRow icon={Truck}    label="Registration" value={vehicle.registrationNumber} />
          <InfoRow icon={Clock}    label="Created"      value={vehicle.createdAt ? formatDateTime(vehicle.createdAt) : null} />
        </div>
      </div>

      {/* Recent geofence events */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Shield size={14} className="text-slate-400" /> Recent Geofence Events
          </h3>
          <Link to={`/alerts?vehicleId=${vehicle._id}`} className="text-xs text-navy-400 hover:text-navy-300">
            View all →
          </Link>
        </div>
        {events.length === 0 ? (
          <div className="py-8 text-center">
            <Shield size={24} className="text-slate-600 mx-auto mb-2" />
            <p className="text-sm text-slate-500">No geofence events yet</p>
          </div>
        ) : (
          <div className="space-y-2">
            {events.map((ev) => (
              <div key={ev._id} className="flex items-center gap-3 py-2 border-b border-border last:border-0">
                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                  ev.eventType === 'ENTER' ? 'bg-emerald-900/30 text-emerald-400' : 'bg-red-900/30 text-red-400'
                }`}>
                  {ev.eventType === 'ENTER' ? '▲' : '▼'}
                </div>
                <div className="flex-1">
                  <p className="text-sm text-white">{ev.geofenceName}</p>
                  <p className="text-xs text-slate-500">{formatDateTime(ev.timestamp)}</p>
                </div>
                <span className={`text-xs font-semibold ${ev.eventType === 'ENTER' ? 'text-emerald-400' : 'text-red-400'}`}>
                  {ev.eventType}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
