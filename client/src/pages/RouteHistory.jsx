/**
 * RouteHistory.jsx — Historical Route Playback & Trip Timeline.
 *
 * Allows operators to pick a vehicle and time range, view the route polyline
 * with start/end markers, inspect distance & duration, and replay the trip
 * with Play/Pause, speed control, Reset, and timeline scrubbing.
 */
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  MapContainer,
  TileLayer,
  Polyline,
  Marker,
  Tooltip,
  useMap,
} from 'react-leaflet'
import L from 'leaflet'
import {
  Play,
  Pause,
  RotateCcw,
  History,
  RefreshCw,
  Clock,
  Route,
  Gauge,
  AlertTriangle,
} from 'lucide-react'
import { useVehicles } from '../context/VehicleContext'
import { vehicleService } from '../services/vehicleService'
import { formatDateTime } from '../utils/time'
import { THEME_COLORS } from '../utils/themeTokens'

const BHOPAL_CENTER = [23.2599, 77.4126]

const RANGE_PRESETS = [
  { id: '1h', label: 'Last 1 Hour', hours: 1 },
  { id: '6h', label: 'Last 6 Hours', hours: 6 },
  { id: '24h', label: 'Last 24 Hours', hours: 24 },
  { id: '7d', label: 'Last 7 Days', hours: 24 * 7 },
]

function createEndpointIcon(label, bg) {
  return L.divIcon({
    className: 'route-endpoint-pin',
    html: `<div style="width:24px;height:24px;border-radius:50%;background:${bg};border:2px solid #FFFFFF;color:#FFFFFF;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 5px rgba(0,0,0,0.45);">${label}</div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  })
}

function createPlaybackIcon() {
  return L.divIcon({
    className: 'route-playback-pin',
    html: `<div style="width:28px;height:28px;border-radius:50%;background:${THEME_COLORS.brand};border:2.5px solid #F3F7FC;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 4px rgba(39,217,242,0.32);">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="#04131D"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
    </div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  })
}

function FitRouteBounds({ points }) {
  const map = useMap()
  useEffect(() => {
    if (!points || points.length < 2) return
    const bounds = L.latLngBounds(points.map((p) => [p.latitude, p.longitude]))
    map.fitBounds(bounds, { padding: [45, 45], maxZoom: 15 })
  }, [points, map])
  return null
}

function formatDuration(seconds) {
  if (!seconds || seconds <= 0) return '0m'
  const hrs = Math.floor(seconds / 3600)
  const mins = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  if (hrs > 0) return `${hrs}h ${mins}m`
  if (mins > 0) return `${mins}m ${secs}s`
  return `${secs}s`
}

export default function RouteHistory() {
  const [searchParams] = useSearchParams()
  const { vehicles } = useVehicles()

  const [selectedVehicleId, setSelectedVehicleId] = useState(searchParams.get('vehicleId') || '')
  const [rangePreset, setRangePreset] = useState('24h')

  const [points, setPoints] = useState([])
  const [tripStats, setTripStats] = useState({ totalDistanceKm: 0, durationSeconds: 0, isSimulated: false })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  // Playback state
  const [playIndex, setPlayIndex] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [playbackSpeed, setPlaybackSpeed] = useState(1)
  const timerRef = useRef(null)

  // Default to first vehicle once loaded
  useEffect(() => {
    if (!selectedVehicleId && vehicles.length > 0) {
      setSelectedVehicleId(vehicles[0]._id || vehicles[0].id)
    }
  }, [vehicles, selectedVehicleId])

  const loadRoute = useCallback(async () => {
    if (!selectedVehicleId) return
    try {
      setLoading(true)
      setError(null)
      setIsPlaying(false)
      setPlayIndex(0)

      const preset = RANGE_PRESETS.find((r) => r.id === rangePreset) || RANGE_PRESETS[2]
      const to = new Date()
      const from = new Date(to.getTime() - preset.hours * 3600 * 1000)

      const res = await vehicleService.getLocations(selectedVehicleId, {
        order: 'asc',
        limit: 200,
        from: from.toISOString(),
        to: to.toISOString(),
        includeSimulated: true,
      })

      setPoints(res.data.data || [])
      setTripStats({
        totalDistanceKm: res.data.totalDistanceKm || 0,
        durationSeconds: res.data.durationSeconds || 0,
        isSimulated: Boolean(res.data.isSimulated),
      })
    } catch {
      setError('Failed to fetch route history for the selected vehicle.')
    } finally {
      setLoading(false)
    }
  }, [selectedVehicleId, rangePreset])

  useEffect(() => {
    loadRoute()
  }, [loadRoute])

  useEffect(() => {
    if (!isPlaying || points.length < 2) {
      if (timerRef.current) clearInterval(timerRef.current)
      return undefined
    }

    const tickMs = Math.max(120, Math.round(700 / playbackSpeed))
    timerRef.current = setInterval(() => {
      setPlayIndex((prev) => {
        if (prev >= points.length - 1) {
          setIsPlaying(false)
          return prev
        }
        return prev + 1
      })
    }, tickMs)

    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [isPlaying, playbackSpeed, points.length])

  const activePoint = points[playIndex] || null
  const polylineCoords = useMemo(() => points.map((p) => [p.latitude, p.longitude]), [points])
  const traversedCoords = useMemo(
    () => points.slice(0, playIndex + 1).map((p) => [p.latitude, p.longitude]),
    [points, playIndex]
  )

  const startIcon = useMemo(() => createEndpointIcon('S', THEME_COLORS.active), [])
  const endIcon = useMemo(() => createEndpointIcon('E', THEME_COLORS.warning), [])
  const playbackIcon = useMemo(() => createPlaybackIcon(), [])

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => (v._id || v.id) === selectedVehicleId) || null,
    [vehicles, selectedVehicleId]
  )

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-[1440px] mx-auto">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-lg font-semibold text-ink-primary tracking-tight">
              Route History & Playback
            </h1>
          </div>
          <p className="text-xs text-ink-secondary mt-0.5">
            Inspect historical coordinate trajectories, trip distance, duration, and interactive playback.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedVehicleId}
            onChange={(e) => setSelectedVehicleId(e.target.value)}
            className="input w-auto min-w-[200px] text-xs"
            aria-label="Select vehicle for playback"
          >
            {vehicles.map((v) => (
              <option key={v._id || v.id} value={v._id || v.id}>
                {v.name} ({v.vehicleId})
              </option>
            ))}
          </select>

          <select
            value={rangePreset}
            onChange={(e) => setRangePreset(e.target.value)}
            className="input w-auto text-xs"
            aria-label="Select time range"
          >
            {RANGE_PRESETS.map((r) => (
              <option key={r.id} value={r.id}>{r.label}</option>
            ))}
          </select>

          <button onClick={loadRoute} disabled={loading} className="btn-secondary">
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Reload</span>
          </button>
        </div>
      </div>

      {/* Unified Hairline Trip Summary Strip */}
      <div className="border border-edge rounded-lg bg-card grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-edge">
        <div className="p-3.5">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-ink-muted">
            <span>Selected Unit</span>
            <History size={13} className="text-brand" />
          </div>
          <div className="text-sm font-semibold text-ink-primary mt-1 truncate">
            {selectedVehicle ? `${selectedVehicle.name} (${selectedVehicle.vehicleId})` : '—'}
          </div>
        </div>

        <div className="p-3.5">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-ink-muted">
            <span>Trip Distance</span>
            <Route size={13} className="text-brand" />
          </div>
          <div className="text-lg font-semibold font-mono text-ink-primary mt-1 tabular-nums">
            {tripStats.totalDistanceKm} km
          </div>
        </div>

        <div className="p-3.5">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-ink-muted">
            <span>Trip Duration</span>
            <Clock size={13} className="text-ink-muted" />
          </div>
          <div className="text-lg font-semibold font-mono text-ink-primary mt-1 tabular-nums">
            {formatDuration(tripStats.durationSeconds)}
          </div>
        </div>

        <div className="p-3.5">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-ink-muted">
            <span>Playback Speed</span>
            <Gauge size={13} className="text-brand" />
          </div>
          <div className="text-lg font-semibold font-mono text-ink-primary mt-1 tabular-nums">
            {activePoint?.speed != null ? `${Math.round(activePoint.speed)} km/h` : '0 km/h'}
          </div>
        </div>
      </div>

      {error ? (
        <div className="card border-status-critical/40 bg-status-critical/10 flex items-center gap-3 text-xs text-ink-primary">
          <AlertTriangle size={16} className="text-status-critical-text shrink-0" />
          <span>{error}</span>
        </div>
      ) : (
        <div className="card p-0 overflow-hidden">
          <div className="h-[360px] sm:h-[420px] w-full relative">
            {loading && (
              <div className="absolute inset-0 z-[1010] bg-canvas/65 backdrop-blur-[1px] flex items-center justify-center">
                <div className="px-4 py-2.5 rounded-lg bg-card border border-edge-strong shadow-popover flex items-center gap-2.5 text-xs text-ink-primary">
                  <RefreshCw size={14} className="animate-spin text-brand" />
                  <span>Loading historical trajectory...</span>
                </div>
              </div>
            )}
            {!loading && points.length === 0 && (
              <div className="absolute inset-0 z-[1005] bg-canvas/55 flex items-center justify-center p-4 pointer-events-none">
                <div className="px-4 py-3 rounded-lg bg-card/95 border border-edge-strong text-center shadow-popover">
                  <p className="text-xs font-medium text-ink-primary">No waypoints found in this range</p>
                  <p className="text-[11px] text-ink-muted mt-0.5">Select a wider time preset or another vehicle.</p>
                </div>
              </div>
            )}
            <MapContainer center={BHOPAL_CENTER} zoom={12} style={{ height: '100%', width: '100%' }}>
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='&copy; OpenStreetMap'
              />
              <FitRouteBounds points={points} />

              {polylineCoords.length >= 2 && (
                <Polyline
                  positions={polylineCoords}
                  pathOptions={{ color: THEME_COLORS.trailDefault, weight: 3, opacity: 0.45, dashArray: '5, 6' }}
                />
              )}

              {traversedCoords.length >= 2 && (
                <Polyline
                  positions={traversedCoords}
                  pathOptions={{ color: THEME_COLORS.active, weight: 4, opacity: 0.92 }}
                />
              )}

              {points.length > 0 && (
                <Marker position={[points[0].latitude, points[0].longitude]} icon={startIcon}>
                  <Tooltip direction="top">Start · {formatDateTime(points[0].recordedAt)}</Tooltip>
                </Marker>
              )}

              {points.length > 1 && (
                <Marker
                  position={[points[points.length - 1].latitude, points[points.length - 1].longitude]}
                  icon={endIcon}
                >
                  <Tooltip direction="top">
                    End · {formatDateTime(points[points.length - 1].recordedAt)}
                  </Tooltip>
                </Marker>
              )}

              {activePoint && (
                <Marker position={[activePoint.latitude, activePoint.longitude]} icon={playbackIcon}>
                  <Tooltip direction="top">
                    {activePoint.speed != null ? `${Math.round(activePoint.speed)} km/h` : 'Waypoint'}
                  </Tooltip>
                </Marker>
              )}
            </MapContainer>
          </div>

          {/* Playback Controls Bar */}
          <div className="p-4 border-t border-edge bg-topbar space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    if (playIndex >= points.length - 1) setPlayIndex(0)
                    setIsPlaying((p) => !p)
                  }}
                  disabled={points.length < 2}
                  className="btn-primary px-3.5"
                >
                  {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                  <span>{isPlaying ? 'Pause' : 'Play'}</span>
                </button>

                <button
                  onClick={() => {
                    setIsPlaying(false)
                    setPlayIndex(0)
                  }}
                  disabled={points.length < 2}
                  className="btn-secondary"
                >
                  <RotateCcw size={13} />
                  <span>Reset</span>
                </button>

                <div className="inline-flex rounded-lg border border-edge bg-inset p-0.5 text-xs ml-1">
                  {[0.5, 1, 2, 5].map((spd) => (
                    <button
                      key={spd}
                      onClick={() => setPlaybackSpeed(spd)}
                      className={`px-2 py-1 rounded-md font-mono transition-colors ${
                        playbackSpeed === spd
                          ? 'bg-card text-ink-primary border border-edge'
                          : 'text-ink-muted hover:text-ink-primary border border-transparent'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="text-xs font-mono text-ink-secondary tabular-nums">
                {activePoint ? (
                  <>
                    <span>{formatDateTime(activePoint.recordedAt)}</span>
                    <span className="mx-2 text-ink-muted">·</span>
                    <span>
                      {activePoint.latitude.toFixed(5)}, {activePoint.longitude.toFixed(5)}
                    </span>
                    <span className="ml-2 text-ink-muted">
                      ({playIndex + 1}/{points.length})
                    </span>
                  </>
                ) : (
                  'No waypoints loaded'
                )}
              </div>
            </div>

            <input
              type="range"
              min={0}
              max={Math.max(0, points.length - 1)}
              value={playIndex}
              disabled={points.length < 2}
              onChange={(e) => {
                setIsPlaying(false)
                setPlayIndex(parseInt(e.target.value, 10))
              }}
              className="w-full accent-[#27D9F2] cursor-pointer"
              aria-label="Route playback timeline scrubber"
            />
          </div>
        </div>
      )}
    </div>
  )
}
