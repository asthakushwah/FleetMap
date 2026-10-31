/**
 * LiveMap.jsx
 *
 * Interactive fleet map using React Leaflet.
 * - Shows all vehicles as colored markers
 * - Draws geofence circles
 * - Updates marker positions from Socket.IO without remounting the map
 * - Shows vehicle popups with details
 * - Lets user select a vehicle to follow or inspect
 *
 * KEY ARCHITECTURE NOTE: We use React Leaflet's <Marker> with a `key`
 * that stays stable (the vehicle ID). This means Leaflet updates the
 * marker position in-place via its imperative API rather than destroying
 * and recreating DOM elements on every location update.
 */
import React, { useState, useEffect, useCallback, useRef } from 'react'
import { MapContainer, TileLayer, Marker, Popup, Circle, Tooltip, useMap } from 'react-leaflet'
import L from 'leaflet'
import { Truck, Shield, RefreshCw, Layers, X } from 'lucide-react'
import { useVehicles } from '../context/VehicleContext'
import { geofenceService } from '../services/geofenceService'
import StatusBadge from '../components/StatusBadge'
import { formatDistanceToNow } from '../utils/time'

// Bhopal, India coordinates
const BHOPAL_CENTER = [23.2599, 77.4126]
const DEFAULT_ZOOM = 12

// Create colored circle markers for vehicles
function createVehicleIcon(status, isSelected) {
  const colors = {
    active:  { bg: '#10b981', border: '#065f46', pulse: 'rgba(16,185,129,0.3)' },
    idle:    { bg: '#f59e0b', border: '#78350f', pulse: 'rgba(245,158,11,0.3)' },
    offline: { bg: '#64748b', border: '#1e293b', pulse: 'transparent' },
  }
  const c = colors[status] || colors.offline
  const size = isSelected ? 20 : 16
  const html = `
    <div style="
      width:${size}px;height:${size}px;
      background:${c.bg};
      border:2px solid ${c.border};
      border-radius:50%;
      box-shadow:0 0 0 4px ${c.pulse};
      ${isSelected ? 'box-shadow:0 0 0 6px rgba(52,80,224,0.5);' : ''}
    "></div>`
  return L.divIcon({ html, className: 'vehicle-marker-icon', iconSize: [size, size], iconAnchor: [size / 2, size / 2] })
}

// Fly to a vehicle's position when selected
function MapFlyTo({ position }) {
  const map = useMap()
  useEffect(() => {
    if (position) {
      map.flyTo(position, 14, { duration: 1.5 })
    }
  }, [position, map])
  return null
}

function VehicleMarker({ vehicle, isSelected, onSelect }) {
  const icon = createVehicleIcon(vehicle.status, isSelected)
  if (vehicle.latitude == null || vehicle.longitude == null) return null
  return (
    <Marker
      key={vehicle._id}
      position={[vehicle.latitude, vehicle.longitude]}
      icon={icon}
      eventHandlers={{ click: () => onSelect(vehicle) }}
    >
      <Popup>
        <div className="text-slate-200 min-w-[200px]">
          <div className="flex items-center gap-2 mb-2">
            <Truck size={14} className="text-navy-400" />
            <span className="font-semibold text-white text-sm">{vehicle.name}</span>
          </div>
          <div className="space-y-1 text-xs">
            <div className="flex justify-between gap-4">
              <span className="text-slate-400">ID</span>
              <span className="font-mono text-slate-300">{vehicle.vehicleId}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-400">Status</span>
              <span className="font-semibold capitalize" style={{ color: vehicle.status === 'active' ? '#10b981' : vehicle.status === 'idle' ? '#f59e0b' : '#64748b' }}>
                {vehicle.status}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-400">Speed</span>
              <span className="text-slate-300">{vehicle.speed?.toFixed(1) ?? '0'} km/h</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-400">Lat</span>
              <span className="font-mono text-slate-300">{vehicle.latitude?.toFixed(5)}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-400">Lng</span>
              <span className="font-mono text-slate-300">{vehicle.longitude?.toFixed(5)}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-400">Updated</span>
              <span className="text-slate-300">{vehicle.lastUpdate ? formatDistanceToNow(vehicle.lastUpdate) : '—'}</span>
            </div>
          </div>
        </div>
      </Popup>
      <Tooltip direction="top" offset={[0, -10]} opacity={0.9}>
        <span className="text-xs font-medium">{vehicle.name}</span>
      </Tooltip>
    </Marker>
  )
}

function GeofenceCircle({ geofence }) {
  const enabled = geofence.enabled !== false
  return (
    <Circle
      center={[geofence.latitude, geofence.longitude]}
      radius={geofence.radius}
      pathOptions={{
        color: enabled ? '#3450e0' : '#475569',
        fillColor: enabled ? '#3450e0' : '#475569',
        fillOpacity: 0.08,
        weight: 2,
        dashArray: enabled ? null : '6 4',
      }}
    >
      <Tooltip sticky>
        <span className="text-xs font-medium">{geofence.name}</span>
        <span className="text-xs text-slate-400 block">r = {geofence.radius}m · {enabled ? 'enabled' : 'disabled'}</span>
      </Tooltip>
    </Circle>
  )
}

export default function LiveMap() {
  const { vehicles, loading: vehiclesLoading } = useVehicles()
  const [geofences, setGeofences] = useState([])
  const [selectedVehicle, setSelectedVehicle] = useState(null)
  const [showGeofences, setShowGeofences] = useState(true)
  const [flyTarget, setFlyTarget] = useState(null)

  useEffect(() => {
    geofenceService.getAll()
      .then((res) => setGeofences(res.data.data || []))
      .catch(console.error)
  }, [])

  const handleSelectVehicle = useCallback((v) => {
    setSelectedVehicle(v)
    if (v.latitude && v.longitude) {
      setFlyTarget([v.latitude, v.longitude])
    }
  }, [])

  return (
    <div className="flex h-full">
      {/* Vehicle panel */}
      <div className="w-64 shrink-0 border-r border-border bg-sidebar flex flex-col overflow-hidden hidden lg:flex">
        <div className="px-4 py-3 border-b border-border">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Vehicles</p>
        </div>
        <div className="flex-1 overflow-y-auto">
          {vehiclesLoading ? (
            <div className="flex items-center justify-center py-10">
              <RefreshCw size={16} className="animate-spin text-slate-500" />
            </div>
          ) : (
            vehicles.map((v) => (
              <button
                key={v._id}
                onClick={() => handleSelectVehicle(v)}
                className={`w-full text-left px-4 py-3 border-b border-border hover:bg-surface-2 transition-colors ${
                  selectedVehicle?._id === v._id ? 'bg-navy-900/40 border-l-2 border-l-navy-500' : ''
                }`}
              >
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${
                    v.status === 'active' ? 'bg-emerald-400' :
                    v.status === 'idle' ? 'bg-amber-400' : 'bg-slate-500'
                  }`} />
                  <span className="text-sm text-white font-medium truncate">{v.name}</span>
                </div>
                <div className="flex justify-between mt-1">
                  <span className="text-xs text-slate-500">{v.vehicleId}</span>
                  <span className="text-xs text-slate-400 font-mono">{v.speed?.toFixed(0) ?? 0} km/h</span>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Geofence toggle */}
        <div className="px-4 py-3 border-t border-border">
          <button
            onClick={() => setShowGeofences(!showGeofences)}
            className={`w-full flex items-center gap-2 text-xs font-medium py-2 px-3 rounded-lg border transition-colors ${
              showGeofences
                ? 'bg-navy-800/40 border-navy-700/50 text-navy-300'
                : 'bg-surface border-border text-slate-500'
            }`}
          >
            <Shield size={12} />
            {showGeofences ? 'Geofences On' : 'Geofences Off'}
          </button>
        </div>
      </div>

      {/* Map */}
      <div className="flex-1 relative">
        {/* Legend */}
        <div className="absolute top-3 right-3 z-[500] bg-sidebar/90 backdrop-blur border border-border rounded-lg p-3 text-xs space-y-1.5">
          <p className="font-semibold text-slate-300 mb-2">Legend</p>
          {[
            { color: '#10b981', label: 'Active' },
            { color: '#f59e0b', label: 'Idle' },
            { color: '#64748b', label: 'Offline' },
          ].map(({ color, label }) => (
            <div key={label} className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full" style={{ background: color }} />
              <span className="text-slate-400">{label}</span>
            </div>
          ))}
          <div className="border-t border-border pt-1.5 mt-1.5">
            <div className="flex items-center gap-2">
              <div className="w-4 h-0.5 border-t-2 border-navy-400 border-dashed" />
              <span className="text-slate-400">Geofence</span>
            </div>
          </div>
        </div>

        <MapContainer
          center={BHOPAL_CENTER}
          zoom={DEFAULT_ZOOM}
          style={{ height: '100%', width: '100%' }}
          zoomControl={true}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {/* Fly to selected vehicle */}
          {flyTarget && <MapFlyTo position={flyTarget} />}

          {/* Geofence circles */}
          {showGeofences && geofences.map((gf) => (
            <GeofenceCircle key={gf._id} geofence={gf} />
          ))}

          {/* Vehicle markers */}
          {vehicles.map((v) => (
            <VehicleMarker
              key={v._id}
              vehicle={v}
              isSelected={selectedVehicle?._id === v._id}
              onSelect={handleSelectVehicle}
            />
          ))}
        </MapContainer>

        {/* Selected vehicle detail panel */}
        {selectedVehicle && (
          <div className="absolute bottom-4 left-4 z-[500] bg-sidebar/95 backdrop-blur border border-border rounded-xl p-4 min-w-[220px]">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Truck size={14} className="text-navy-400" />
                <span className="text-sm font-semibold text-white">{selectedVehicle.name}</span>
              </div>
              <button onClick={() => setSelectedVehicle(null)} className="text-slate-500 hover:text-slate-300">
                <X size={14} />
              </button>
            </div>
            <StatusBadge status={selectedVehicle.status} />
            <div className="mt-2 space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Speed</span>
                <span className="text-slate-300 font-mono">{selectedVehicle.speed?.toFixed(1) ?? 0} km/h</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Coordinates</span>
                <span className="text-slate-300 font-mono text-right">
                  {selectedVehicle.latitude?.toFixed(4)}, {selectedVehicle.longitude?.toFixed(4)}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
