/**
 * LiveMap.jsx — Geospatial Live Tracking with smooth marker interpolation,
 * zoom-aware marker clustering, auto-center, full-screen mode, and polygon overlays.
 */
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polygon,
  Tooltip,
  Polyline,
  useMap,
  useMapEvents,
} from 'react-leaflet'
import L from 'leaflet'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import {
  Truck,
  Shield,
  X,
  Navigation,
  Search,
  Crosshair,
  ExternalLink,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  Maximize2,
  Minimize2,
  LocateFixed,
  History,
  Layers,
} from 'lucide-react'
import { useVehicles } from '../context/VehicleContext'
import { useEventStream } from '../context/EventStreamContext'
import { geofenceService } from '../services/geofenceService'
import { vehicleService } from '../services/vehicleService'
import { eventService } from '../services/eventService'
import StatusBadge from '../components/StatusBadge'
import { formatDistanceToNow, formatDateTime } from '../utils/time'
import { THEME_COLORS } from '../utils/themeTokens'

const BHOPAL_CENTER = [23.2599, 77.4126]
const DEFAULT_ZOOM = 12

function createVehicleMarkerIcon(vehicle, isSelected) {
  const status = vehicle.status || 'offline'
  const heading = vehicle.heading || 0
  const size = isSelected ? 34 : 28

  const ring = isSelected
    ? `box-shadow: 0 0 0 4px rgba(39, 217, 242, 0.42); border: 2px solid #F3F7FC;`
    : `box-shadow: 0 1px 5px rgba(0, 0, 0, 0.55); border: 2px solid ${THEME_COLORS.bgCanvas};`

  const pulseHalo = isSelected
    ? `<span class="animate-ping" style="position:absolute;inset:-4px;border-radius:9999px;border:1.5px solid ${THEME_COLORS.brand};opacity:0.55;pointer-events:none;"></span>`
    : ''

  let inner = ''
  let bg = THEME_COLORS.offline

  if (status === 'active') {
    bg = THEME_COLORS.active
    inner = `
      <svg width="${isSelected ? 15 : 13}" height="${isSelected ? 15 : 13}" viewBox="0 0 24 24" fill="${THEME_COLORS.bgCanvas}" style="transform:rotate(${heading}deg);transition:transform 0.25s ease;">
        <polygon points="12 2 19 21 12 17 5 21 12 2"></polygon>
      </svg>
    `
  } else if (status === 'idle') {
    bg = THEME_COLORS.warning
    inner = `
      <svg width="${isSelected ? 13 : 11}" height="${isSelected ? 13 : 11}" viewBox="0 0 24 24" fill="${THEME_COLORS.bgCanvas}">
        <rect x="6" y="5" width="4" height="14" rx="1"></rect>
        <rect x="14" y="5" width="4" height="14" rx="1"></rect>
      </svg>
    `
  } else {
    bg = THEME_COLORS.offline
    inner = `
      <svg width="${isSelected ? 12 : 10}" height="${isSelected ? 12 : 10}" viewBox="0 0 24 24" stroke="#F3F7FC" stroke-width="2.5" stroke-linecap="round">
        <line x1="6" y1="6" x2="18" y2="18"></line>
        <line x1="18" y1="6" x2="6" y2="18"></line>
      </svg>
    `
  }

  const html = `
    <div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;">
      ${pulseHalo}
      <div style="position:relative;width:${size}px;height:${size}px;border-radius:${status === 'idle' ? '8px' : '50%'};background:${bg};${ring}display:flex;align-items:center;justify-content:center;">
        ${inner}
      </div>
    </div>
  `

  return L.divIcon({
    html,
    className: 'fleetmap-vehicle-marker',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  })
}

function createClusterIcon(count) {
  return L.divIcon({
    className: 'fleetmap-cluster-marker',
    html: `<div style="width:36px;height:36px;border-radius:9999px;background:${THEME_COLORS.brand};border:2px solid #F3F7FC;color:#04131D;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 10px rgba(0,0,0,0.55);">${count}</div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
  })
}

/**
 * Smoothly interpolates marker coordinates via requestAnimationFrame when updated
 * without remounting the marker or reloading the map.
 */
function SmoothVehicleMarker({ vehicle, isSelected, onSelect }) {
  const markerRef = useRef(null)
  const posRef = useRef([vehicle.latitude, vehicle.longitude])
  const initialPos = useMemo(() => [vehicle.latitude, vehicle.longitude], [])

  useEffect(() => {
    const marker = markerRef.current
    if (!marker || vehicle.latitude == null || vehicle.longitude == null) return

    const [fromLat, fromLng] = posRef.current
    const toLat = vehicle.latitude
    const toLng = vehicle.longitude

    if (Math.abs(fromLat - toLat) < 1e-7 && Math.abs(fromLng - toLng) < 1e-7) return

    const duration = 900
    const start = performance.now()
    let rafId = null

    const animate = (now) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 2)
      const lat = fromLat + (toLat - fromLat) * eased
      const lng = fromLng + (toLng - fromLng) * eased
      marker.setLatLng([lat, lng])
      posRef.current = [lat, lng]
      if (t < 1) {
        rafId = requestAnimationFrame(animate)
      }
    }

    rafId = requestAnimationFrame(animate)
    return () => {
      if (rafId) cancelAnimationFrame(rafId)
    }
  }, [vehicle.latitude, vehicle.longitude])

  const icon = useMemo(
    () => createVehicleMarkerIcon(vehicle, isSelected),
    [vehicle.status, vehicle.heading, isSelected]
  )

  const id = vehicle._id || vehicle.id

  return (
    <Marker
      ref={markerRef}
      position={initialPos}
      icon={icon}
      eventHandlers={{ click: () => onSelect(id) }}
    >
      <Popup>
        <div className="min-w-[190px] text-xs">
          <div className="font-semibold text-ink-primary">{vehicle.name}</div>
          <div className="text-[11px] font-mono text-ink-secondary mt-0.5">
            {vehicle.vehicleId} · {vehicle.registrationNumber}
          </div>
          {vehicle.driverName && (
            <div className="text-[11px] text-ink-muted mt-1">Driver: {vehicle.driverName}</div>
          )}
          <div className="mt-2 flex items-center justify-between">
            <StatusBadge status={vehicle.status} />
            <span className="font-mono text-ink-primary tabular-nums">
              {vehicle.speed != null ? `${Math.round(vehicle.speed)} km/h` : '0 km/h'}
            </span>
          </div>
          <div className="mt-2.5 pt-2 border-t border-edge flex items-center justify-between">
            <Link to={`/history?vehicleId=${id}`} className="text-ink-secondary hover:text-ink-primary">
              Playback
            </Link>
            <Link to={`/vehicles/${id}`} className="text-brand hover:underline font-medium inline-flex items-center gap-0.5">
              <span>Details</span>
              <ChevronRight size={12} />
            </Link>
          </div>
        </div>
      </Popup>
    </Marker>
  )
}

function ClusterMarker({ cluster }) {
  const map = useMap()
  const icon = useMemo(() => createClusterIcon(cluster.items.length), [cluster.items.length])
  return (
    <Marker
      position={[cluster.lat, cluster.lng]}
      icon={icon}
      eventHandlers={{
        click: () => {
          map.flyTo([cluster.lat, cluster.lng], Math.min(16, map.getZoom() + 2), { duration: 0.5 })
        },
      }}
    >
      <Tooltip direction="top">
        {cluster.items.length} vehicles nearby — click to zoom
      </Tooltip>
    </Marker>
  )
}

function MapViewportTracker({ onZoomChange, autoCenterPosition, resetCenter, resetZoom, resetTrigger }) {
  const map = useMap()

  useMapEvents({
    zoomend: () => onZoomChange(map.getZoom()),
  })

  useEffect(() => {
    if (autoCenterPosition) {
      map.panTo(autoCenterPosition, { animate: true, duration: 0.5 })
    }
  }, [autoCenterPosition?.[0], autoCenterPosition?.[1], map])

  useEffect(() => {
    if (resetTrigger) {
      map.flyTo(resetCenter, resetZoom, { duration: 0.65 })
    }
  }, [resetTrigger, resetCenter, resetZoom, map])

  return null
}

/**
 * Spatial grid clustering when map zoom is zoomed out (< 13).
 */
function buildClusters(vehicles, zoom, selectedVehicleId) {
  const valid = vehicles.filter((v) => v.latitude != null && v.longitude != null)
  if (zoom >= 13) {
    return { singles: valid, clusters: [] }
  }

  // Cell size scales inversely with zoom
  const cellDeg = 0.035 / Math.pow(2, Math.max(0, zoom - 10))
  const groups = new Map()
  const singles = []

  for (const v of valid) {
    if ((v._id || v.id) === selectedVehicleId) {
      singles.push(v)
      continue
    }
    const gx = Math.floor(v.latitude / cellDeg)
    const gy = Math.floor(v.longitude / cellDeg)
    const key = `${gx}:${gy}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(v)
  }

  const clusters = []
  for (const items of groups.values()) {
    if (items.length === 1) {
      singles.push(items[0])
    } else {
      const lat = items.reduce((s, v) => s + v.latitude, 0) / items.length
      const lng = items.reduce((s, v) => s + v.longitude, 0) / items.length
      clusters.push({ key: items.map((i) => i._id || i.id).join('-'), lat, lng, items })
    }
  }

  return { singles, clusters }
}

export default function LiveMap() {
  const { vehicles, selectedVehicleId, selectVehicle } = useVehicles()
  const { subscribe } = useEventStream()

  const containerRef = useRef(null)
  const [geofences, setGeofences] = useState([])
  const [showGeofences, setShowGeofences] = useState(true)
  const [showTrails, setShowTrails] = useState(true)
  const [autoCenter, setAutoCenter] = useState(true)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [panelOpen, setPanelOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  )
  const [mapTheme, setMapTheme] = useState('dark') // 'dark' | 'light'
  const [mapZoom, setMapZoom] = useState(DEFAULT_ZOOM)
  const shouldReduce = useReducedMotion()

  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [resetTrigger, setResetTrigger] = useState(0)

  const [highlightedZones, setHighlightedZones] = useState({})
  const [recentCrossingBanner, setRecentCrossingBanner] = useState(null)

  const [detailTab, setDetailTab] = useState('history')
  const [locationHistory, setLocationHistory] = useState([])
  const [vehicleEvents, setVehicleEvents] = useState([])
  const [detailLoading, setDetailLoading] = useState(false)

  const trailsRef = useRef({})

  const loadGeofences = useCallback(async () => {
    try {
      const res = await geofenceService.getAll()
      setGeofences(res.data.data || [])
    } catch (err) {
      console.error('[LiveMap] Failed to load geofences:', err)
    }
  }, [])

  useEffect(() => {
    loadGeofences()
  }, [loadGeofences])

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [])

  const toggleFullscreen = async () => {
    if (!containerRef.current) return
    try {
      if (!document.fullscreenElement) {
        await containerRef.current.requestFullscreen()
      } else {
        await document.exitFullscreen()
      }
    } catch {
      setIsFullscreen((prev) => !prev)
    }
  }

  useEffect(() => {
    vehicles.forEach((v) => {
      if (v.latitude == null || v.longitude == null) return
      const id = v._id || v.id
      if (!trailsRef.current[id]) trailsRef.current[id] = []
      const trail = trailsRef.current[id]
      const last = trail[trail.length - 1]
      if (!last || last[0] !== v.latitude || last[1] !== v.longitude) {
        trail.push([v.latitude, v.longitude])
        if (trail.length > 25) trail.shift()
      }
    })
  }, [vehicles])

  useEffect(() => {
    const handleCrossing = (ev, type) => {
      if (!ev.geofenceId) return
      setHighlightedZones((prev) => ({
        ...prev,
        [ev.geofenceId]: { type, vehicleName: ev.vehicleName, geofenceName: ev.geofenceName },
      }))
      setRecentCrossingBanner({
        type,
        vehicleName: ev.vehicleName,
        geofenceName: ev.geofenceName,
        timestamp: ev.timestamp || new Date().toISOString(),
      })

      setTimeout(() => {
        setHighlightedZones((prev) => {
          const next = { ...prev }
          delete next[ev.geofenceId]
          return next
        })
      }, 10000)

      if (selectedVehicleId && ev.vehicleId === selectedVehicleId) {
        setVehicleEvents((prev) => [ev, ...prev].slice(0, 12))
      }
    }

    const uEnter = subscribe('geofence:enter', (ev) => handleCrossing(ev, 'ENTER'))
    const uExit = subscribe('geofence:exit', (ev) => handleCrossing(ev, 'EXIT'))

    return () => {
      uEnter()
      uExit()
    }
  }, [subscribe, selectedVehicleId])

  useEffect(() => {
    if (!selectedVehicleId) {
      setLocationHistory([])
      setVehicleEvents([])
      return
    }
    let cancelled = false
    setDetailLoading(true)
    Promise.all([
      vehicleService.getLocations(selectedVehicleId, { limit: 15 }).catch(() => ({ data: { data: [] } })),
      eventService.getAll({ vehicleId: selectedVehicleId, limit: 10 }).catch(() => ({ data: { data: [] } })),
    ])
      .then(([locRes, evRes]) => {
        if (cancelled) return
        setLocationHistory(locRes.data.data || [])
        setVehicleEvents(evRes.data.data || [])
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [selectedVehicleId])

  useEffect(() => {
    if (!selectedVehicleId) return
    return subscribe('vehicle:location', (payload) => {
      if (payload.vehicleId === selectedVehicleId) {
        setLocationHistory((prev) => [
          {
            latitude: payload.latitude,
            longitude: payload.longitude,
            speed: payload.speed,
            heading: payload.heading,
            status: payload.status,
            recordedAt: payload.timestamp,
          },
          ...prev.slice(0, 14),
        ])
      }
    })
  }, [subscribe, selectedVehicleId])

  const selectedVehicle = useMemo(() => {
    if (!selectedVehicleId) return null
    return vehicles.find((v) => (v._id || v.id) === selectedVehicleId) || null
  }, [vehicles, selectedVehicleId])

  const filteredVehicles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return vehicles.filter((v) => {
      const matchSearch =
        !q ||
        v.name?.toLowerCase().includes(q) ||
        v.vehicleId?.toLowerCase().includes(q) ||
        v.registrationNumber?.toLowerCase().includes(q)
      const matchStatus = statusFilter === 'all' || v.status === statusFilter
      return matchSearch && matchStatus
    })
  }, [vehicles, searchQuery, statusFilter])

  const { singles, clusters } = useMemo(
    () => buildClusters(filteredVehicles, mapZoom, selectedVehicleId),
    [filteredVehicles, mapZoom, selectedVehicleId]
  )

  const counts = useMemo(
    () => ({
      all: vehicles.length,
      active: vehicles.filter((v) => v.status === 'active').length,
      idle: vehicles.filter((v) => v.status === 'idle').length,
      offline: vehicles.filter((v) => v.status === 'offline').length,
    }),
    [vehicles]
  )

  const autoCenterPos =
    autoCenter && selectedVehicle?.latitude != null && selectedVehicle?.longitude != null
      ? [selectedVehicle.latitude, selectedVehicle.longitude]
      : null

  return (
    <div
      ref={containerRef}
      className={`relative w-full flex overflow-hidden bg-canvas ${
        isFullscreen ? 'h-screen' : 'h-[calc(100vh-3rem)]'
      }`}
    >
      {panelOpen && (
        <div className="absolute inset-y-0 left-0 z-[1010] w-72 md:relative md:z-20 md:w-80 bg-sidebar border-r border-edge flex flex-col shrink-0 shadow-popover md:shadow-none">
          <div className="p-3.5 border-b border-edge space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                  Fleet Units
                </h2>
                <span className="text-[11px] font-mono text-ink-muted tabular-nums">
                  ({filteredVehicles.length})
                </span>
              </div>
              <button
                onClick={() => setPanelOpen(false)}
                className="p-1 rounded text-ink-muted hover:text-ink-primary hover:bg-card"
                title="Collapse vehicle list"
              >
                <PanelLeftClose size={15} />
              </button>
            </div>

            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted" />
              <input
                type="text"
                placeholder="Filter by ID, name, or plate..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="input pl-8 pr-7 py-1.5 text-xs"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-inset border border-edge text-[11px]">
              {['all', 'active', 'idle', 'offline'].map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`py-1 rounded-md font-medium capitalize transition-colors ${
                    statusFilter === st
                      ? 'bg-card text-ink-primary border border-edge'
                      : 'text-ink-muted hover:text-ink-primary'
                  }`}
                >
                  {st === 'all' ? `All ${counts.all}` : `${st.slice(0, 3)} ${counts[st]}`}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-edge/60">
            {filteredVehicles.length === 0 ? (
              <div className="p-8 text-center text-xs text-ink-muted">
                <Truck size={22} className="mx-auto mb-2 text-ink-muted" />
                No matching vehicles found.
              </div>
            ) : (
              filteredVehicles.map((v) => {
                const id = v._id || v.id
                const isSelected = selectedVehicleId === id
                return (
                  <button
                    key={id}
                    onClick={() => selectVehicle(id)}
                    className={`w-full text-left p-3 transition-colors border-l-2 ${
                      isSelected
                        ? 'bg-card border-l-brand'
                        : 'hover:bg-card/60 border-l-transparent'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-ink-primary truncate">
                          {v.name}
                        </div>
                        <div className="text-[11px] font-mono text-ink-secondary mt-0.5 truncate">
                          {v.vehicleId} · {v.registrationNumber}
                        </div>
                      </div>
                      <StatusBadge status={v.status} />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-ink-muted tabular-nums">
                      <span>{v.speed != null ? `${Math.round(v.speed)} km/h` : '0 km/h'}</span>
                      <span>{v.lastUpdate ? formatDistanceToNow(v.lastUpdate) : '—'}</span>
                    </div>
                  </button>
                )
              })
            )}
          </div>

          <div className="p-3 border-t border-edge bg-inset flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setShowGeofences((s) => !s)}
                className={`px-2 py-1 rounded-md text-[11px] font-medium border flex items-center gap-1 transition-colors ${
                  showGeofences
                    ? 'bg-brand-soft text-brand border-brand-border'
                    : 'bg-card text-ink-muted border-edge'
                }`}
              >
                <Shield size={12} />
                <span>Zones</span>
              </button>
              <button
                onClick={() => setShowTrails((s) => !s)}
                className={`px-2 py-1 rounded-md text-[11px] font-medium border flex items-center gap-1 transition-colors ${
                  showTrails
                    ? 'bg-brand-soft text-brand border-brand-border'
                    : 'bg-card text-ink-muted border-edge'
                }`}
              >
                <Navigation size={12} />
                <span>Trails</span>
              </button>
              <button
                onClick={() => setAutoCenter((s) => !s)}
                className={`px-2 py-1 rounded-md text-[11px] font-medium border flex items-center gap-1 transition-colors ${
                  autoCenter
                    ? 'bg-brand-soft text-brand border-brand-border'
                    : 'bg-card text-ink-muted border-edge'
                }`}
                title="Auto-center camera on selected vehicle"
              >
                <LocateFixed size={12} />
                <span>Follow</span>
              </button>
            </div>

            <button
              onClick={() => {
                selectVehicle(null)
                setResetTrigger((n) => n + 1)
              }}
              className="btn-secondary text-[11px] py-1 px-2"
              title="Reset view"
            >
              <Crosshair size={12} />
            </button>
          </div>
        </div>
      )}

      <div className={`flex-1 h-full relative ${mapTheme === 'light' ? 'fm-map-light' : ''}`}>
        <div className="absolute top-2.5 left-14 z-[1000] flex items-center gap-1.5">
          {!panelOpen && (
            <button
              onClick={() => setPanelOpen(true)}
              className="btn-secondary shadow-popover bg-[#101927]"
            >
              <PanelLeftOpen size={15} />
              <span>Fleet ({filteredVehicles.length})</span>
            </button>
          )}
          <button
            onClick={() => setMapTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            className="btn-secondary shadow-popover bg-[#101927] px-2.5 py-1.5"
            title="Switch map tile theme"
            aria-label="Toggle map tile theme"
          >
            <Layers size={14} className="text-brand" />
            <span className="hidden sm:inline text-[11px]">
              {mapTheme === 'dark' ? 'Dark Tiles' : 'Street Tiles'}
            </span>
          </button>
          <button
            onClick={toggleFullscreen}
            className="btn-secondary shadow-popover bg-[#101927] p-2"
            title={isFullscreen ? 'Exit full-screen map' : 'Full-screen map'}
            aria-label="Toggle full-screen map"
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>

        {/* Compact Live Telemetry HUD */}
        {!selectedVehicle && (
          <div className="hidden md:flex absolute top-2.5 right-3 z-[1000] bg-[#101927] border border-edge-strong rounded-lg px-3 py-1.5 items-center gap-3 text-[11px] shadow-popover">
            <span className="inline-flex items-center gap-1.5 text-ink-secondary">
              <span className="h-2 w-2 rounded-full bg-status-active" />
              <strong className="font-mono text-ink-primary tabular-nums">{counts.active}</strong> Active
            </span>
            <span className="text-edge-strong">|</span>
            <span className="inline-flex items-center gap-1 text-ink-secondary">
              Avg
              <strong className="font-mono text-brand tabular-nums">
                {(() => {
                  const mv = filteredVehicles.filter((v) => v.status === 'active' && (v.speed || 0) > 0)
                  if (!mv.length) return 0
                  return Math.round(mv.reduce((s, v) => s + (v.speed || 0), 0) / mv.length)
                })()}
              </strong>
              km/h
            </span>
            <span className="text-edge-strong">|</span>
            <span className="text-ink-secondary">
              <strong className="font-mono text-ink-primary tabular-nums">
                {geofences.filter((g) => g.enabled).length}
              </strong>{' '}
              Zones
            </span>
          </div>
        )}

        <AnimatePresence>
          {recentCrossingBanner && (
            <motion.div
              initial={shouldReduce ? false : { opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={shouldReduce ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.16 }}
              className="absolute top-14 sm:top-2.5 left-1/2 -translate-x-1/2 z-[1002] bg-[#101927] border border-edge-strong rounded-lg px-3.5 py-2 shadow-popover flex items-center gap-2.5 text-xs"
            >
              <span
                className={`p-1 rounded ${
                  recentCrossingBanner.type === 'ENTER'
                    ? 'bg-brand-soft text-brand'
                    : 'bg-status-warning/15 text-status-warning-text'
                }`}
              >
                {recentCrossingBanner.type === 'ENTER' ? (
                  <ArrowUpRight size={13} />
                ) : (
                  <ArrowDownRight size={13} />
                )}
              </span>
              <span className="text-ink-secondary whitespace-nowrap">
                <strong className="text-ink-primary">{recentCrossingBanner.vehicleName}</strong>{' '}
                {recentCrossingBanner.type === 'ENTER' ? 'entered' : 'exited'}{' '}
                <strong className="text-ink-primary">{recentCrossingBanner.geofenceName}</strong>
              </span>
              <button
                onClick={() => setRecentCrossingBanner(null)}
                className="text-ink-muted hover:text-ink-primary ml-1"
              >
                <X size={12} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <MapContainer
          center={BHOPAL_CENTER}
          zoom={DEFAULT_ZOOM}
          style={{ height: '100%', width: '100%' }}
        >
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          />

          <MapViewportTracker
            onZoomChange={setMapZoom}
            autoCenterPosition={autoCenterPos}
            resetCenter={BHOPAL_CENTER}
            resetZoom={DEFAULT_ZOOM}
            resetTrigger={resetTrigger}
          />

          {showTrails &&
            Object.entries(trailsRef.current).map(([id, points]) => {
              if (points.length < 2) return null
              const matchesFilter = filteredVehicles.some((v) => (v._id || v.id) === id)
              if (!matchesFilter) return null
              const isSelected = selectedVehicleId === id
              return (
                <Polyline
                  key={`trail-${id}`}
                  positions={points}
                  pathOptions={{
                    color: isSelected ? THEME_COLORS.brand : THEME_COLORS.trailDefault,
                    weight: isSelected ? 3 : 1.75,
                    opacity: isSelected ? 0.9 : 0.5,
                    dashArray: '4, 6',
                  }}
                />
              )
            })}

          {showGeofences &&
            geofences.map((gf) => {
              if (!gf.enabled || !Array.isArray(gf.polygon) || gf.polygon.length < 3) return null
              const id = gf._id || gf.id
              const highlight = highlightedZones[id]
              const strokeColor = highlight
                ? highlight.type === 'ENTER'
                  ? THEME_COLORS.brand
                  : THEME_COLORS.warning
                : THEME_COLORS.brand

              return (
                <Polygon
                  key={id}
                  positions={gf.polygon}
                  pathOptions={{
                    color: strokeColor,
                    fillColor: strokeColor,
                    fillOpacity: highlight ? 0.24 : 0.12,
                    weight: highlight ? 2.5 : 1.75,
                  }}
                >
                  <Tooltip direction="center">
                    {gf.name}
                    {highlight ? ` (${highlight.type})` : ''}
                  </Tooltip>
                </Polygon>
              )
            })}

          {clusters.map((cluster) => (
            <ClusterMarker key={cluster.key} cluster={cluster} />
          ))}

          {singles.map((v) => {
            const id = v._id || v.id
            return (
              <SmoothVehicleMarker
                key={id}
                vehicle={v}
                isSelected={selectedVehicleId === id}
                onSelect={selectVehicle}
              />
            )
          })}
        </MapContainer>

        {/* Map Legend */}
        <div
          className={`hidden sm:flex absolute bottom-3 left-3 z-[1000] bg-[#101927] border border-edge-strong rounded-lg px-2.5 py-1.5 items-center gap-2.5 text-[11px] text-ink-secondary shadow-popover ${
            selectedVehicle ? 'max-w-[calc(100%-25.5rem)] flex-wrap' : ''
          }`}
        >
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-status-active" />
            Active
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-status-warning" />
            Idle
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-status-offline" />
            Offline
          </span>
          <span className="text-edge-strong">|</span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 border border-brand bg-brand-soft" />
            Zones
          </span>
          {clusters.length > 0 && !selectedVehicle && (
            <span className="text-ink-muted hidden md:inline">
              · {clusters.length} cluster{clusters.length > 1 ? 's' : ''}
            </span>
          )}
        </div>

        {/* Selected Vehicle Tracking Side Panel */}
        {selectedVehicle && (
          <div className="absolute top-3 left-3 right-3 bottom-3 sm:left-auto z-[1005] sm:w-96 bg-card border border-edge-strong rounded-xl shadow-popover flex flex-col overflow-hidden">
            <div className="p-4 border-b border-edge flex items-start justify-between shrink-0 bg-topbar">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-ink-primary truncate">
                    {selectedVehicle.name}
                  </h3>
                  <StatusBadge status={selectedVehicle.status} />
                </div>
                <p className="text-[11px] font-mono text-ink-secondary mt-0.5">
                  {selectedVehicle.vehicleId} · {selectedVehicle.registrationNumber}
                </p>
              </div>
              <button
                onClick={() => selectVehicle(null)}
                className="p-1 rounded-md text-ink-muted hover:text-ink-primary hover:bg-card"
                aria-label="Close panel"
              >
                <X size={15} />
              </button>
            </div>

            <div className="p-4 border-b border-edge grid grid-cols-2 gap-2.5 text-xs shrink-0">
              <div className="p-2.5 rounded-lg bg-inset border border-edge">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  Current Speed
                </div>
                <div className="text-base font-semibold text-ink-primary font-mono mt-0.5 tabular-nums">
                  {selectedVehicle.speed != null ? `${Math.round(selectedVehicle.speed)} km/h` : '0 km/h'}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-inset border border-edge">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  Last Update
                </div>
                <div
                  className="text-xs font-semibold text-ink-primary font-mono mt-1.5"
                  title={formatDateTime(selectedVehicle.lastUpdate)}
                >
                  {selectedVehicle.lastUpdate ? formatDistanceToNow(selectedVehicle.lastUpdate) : '—'}
                </div>
              </div>
              <div className="col-span-2 p-2.5 rounded-lg bg-inset border border-edge flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  Lat / Lng
                </span>
                <span className="text-xs font-mono text-ink-primary tabular-nums">
                  {selectedVehicle.latitude != null && selectedVehicle.longitude != null
                    ? `${selectedVehicle.latitude.toFixed(5)}, ${selectedVehicle.longitude.toFixed(5)}`
                    : '—'}
                </span>
              </div>
            </div>

            <div className="px-4 pt-3 border-b border-edge flex gap-4 text-xs shrink-0">
              <button
                onClick={() => setDetailTab('history')}
                className={`pb-2 font-medium border-b-2 transition-colors ${
                  detailTab === 'history'
                    ? 'border-brand text-ink-primary'
                    : 'border-transparent text-ink-muted hover:text-ink-secondary'
                }`}
              >
                Location History ({locationHistory.length})
              </button>
              <button
                onClick={() => setDetailTab('events')}
                className={`pb-2 font-medium border-b-2 transition-colors ${
                  detailTab === 'events'
                    ? 'border-brand text-ink-primary'
                    : 'border-transparent text-ink-muted hover:text-ink-secondary'
                }`}
              >
                Geofence Events ({vehicleEvents.length})
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-edge/60 text-xs">
              {detailLoading ? (
                <div className="p-6 text-center text-ink-muted">Loading telemetry records...</div>
              ) : detailTab === 'history' ? (
                locationHistory.length === 0 ? (
                  <div className="p-6 text-center text-ink-muted">
                    Waiting for incoming GPS breadcrumbs...
                  </div>
                ) : (
                  locationHistory.map((pt, idx) => (
                    <div key={`${pt.recordedAt}-${idx}`} className="px-4 py-2.5 flex items-center justify-between">
                      <div>
                        <div className="font-mono text-ink-primary tabular-nums">
                          {pt.latitude?.toFixed(5)}, {pt.longitude?.toFixed(5)}
                        </div>
                        <div className="text-[11px] text-ink-muted flex items-center gap-1 mt-0.5">
                          <Clock size={10} />
                          <span>{formatDistanceToNow(pt.recordedAt)}</span>
                        </div>
                      </div>
                      <span className="font-mono text-ink-secondary tabular-nums">
                        {pt.speed != null ? `${Math.round(pt.speed)} km/h` : '—'}
                      </span>
                    </div>
                  ))
                )
              ) : vehicleEvents.length === 0 ? (
                <div className="p-6 text-center text-ink-muted">
                  No geofence transitions recorded for this vehicle.
                </div>
              ) : (
                vehicleEvents.map((ev) => {
                  const isEnter = ev.eventType === 'ENTER'
                  return (
                    <div key={ev._id || ev.id} className="px-4 py-2.5 flex items-center justify-between">
                      <div>
                        <div className="font-medium text-ink-primary">{ev.geofenceName}</div>
                        <div className="text-[11px] font-mono text-ink-muted mt-0.5">
                          {formatDistanceToNow(ev.timestamp)}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          isEnter
                            ? 'bg-brand-soft text-brand'
                            : 'bg-status-warning/15 text-status-warning-text'
                        }`}
                      >
                        {ev.eventType}
                      </span>
                    </div>
                  )
                })
              )}
            </div>

            <div className="p-3 border-t border-edge bg-topbar flex items-center justify-between shrink-0 text-xs">
              <Link
                to={`/history?vehicleId=${selectedVehicle._id || selectedVehicle.id}`}
                className="text-ink-secondary hover:text-ink-primary font-medium inline-flex items-center gap-1"
              >
                <History size={12} />
                <span>Replay History</span>
              </Link>
              <Link
                to={`/vehicles/${selectedVehicle._id || selectedVehicle.id}`}
                className="text-brand hover:underline font-medium inline-flex items-center gap-1"
              >
                <span>Vehicle Dossier</span>
                <ExternalLink size={12} />
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
