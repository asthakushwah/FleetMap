/**
 * Geofences.jsx — Polygon & Circular Geofencing Management, Portaled Modal, Entry/Exit Rules & Event History.
 */
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence } from 'framer-motion'
import {
  Shield,
  Plus,
  Pencil,
  Trash2,
  RefreshCw,
  AlertTriangle,
  X,
  Check,
  ToggleLeft,
  ToggleRight,
  Undo2,
  Hexagon,
  CircleDot,
  MapPin,
  History,
  ArrowUpRight,
  ArrowDownRight,
  Lock,
} from 'lucide-react'
import {
  MapContainer,
  TileLayer,
  Polygon,
  Circle,
  Marker,
  Tooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet'
import L from 'leaflet'
import { geofenceService } from '../services/geofenceService'
import { eventService } from '../services/eventService'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useVehicles } from '../context/VehicleContext'
import { isPointInPolygon } from '../utils/geometry'
import { formatDateTime, formatDistanceToNow } from '../utils/time'
import { THEME_COLORS } from '../utils/themeTokens'
import { StaggerGrid, StaggerCard, SkeletonCard } from '../components/MotionPrimitives'
import PortalModal from '../components/PortalModal'

const BHOPAL = [23.2599, 77.4126]

function createVertexIcon(index) {
  return L.divIcon({
    className: 'geofence-vertex-pin',
    html: `<div style="width:22px;height:22px;border-radius:50%;background:${THEME_COLORS.brand};border:2px solid #F3F7FC;color:#04131D;font-size:10px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.55);cursor:grab;">${index + 1}</div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  })
}

function createCenterIcon() {
  return L.divIcon({
    className: 'geofence-center-pin',
    html: `<div style="width:18px;height:18px;border-radius:50%;background:${THEME_COLORS.brand};border:2.5px solid #F3F7FC;box-shadow:0 2px 6px rgba(0,0,0,0.55);"></div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  })
}

function SwitchToggle({ label, description, checked, onChange, disabled = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`flex items-center justify-between gap-3 p-2.5 rounded-lg border text-left transition-colors duration-150 ${
        checked
          ? 'bg-brand-soft/45 border-brand-border'
          : 'bg-inset/70 border-edge hover:border-edge-strong'
      } ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
    >
      <div className="min-w-0">
        <div className="text-xs font-medium text-ink-primary">{label}</div>
        {description && (
          <div className="text-[11px] text-ink-muted leading-tight mt-0.5">{description}</div>
        )}
      </div>
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border transition-colors duration-150 ${
          checked
            ? 'bg-brand border-brand'
            : 'bg-topbar border-edge-strong'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 transform rounded-full shadow transition-transform duration-150 mt-[2px] ${
            checked ? 'translate-x-[17px] bg-brand-ink' : 'translate-x-[2px] bg-ink-secondary'
          }`}
        />
      </span>
    </button>
  )
}

function MapLifecycleController({ initialPolygon, initialCenter }) {
  const map = useMap()
  const fittedRef = useRef(false)

  useEffect(() => {
    const refreshSize = () => {
      map.invalidateSize({ animate: false })
    }

    const rafId = requestAnimationFrame(refreshSize)
    const timerId = setTimeout(refreshSize, 240)

    const container = map.getContainer()
    let observer = null
    if (typeof ResizeObserver !== 'undefined' && container) {
      observer = new ResizeObserver(() => {
        refreshSize()
      })
      observer.observe(container)
    }

    if (!fittedRef.current) {
      fittedRef.current = true
      if (Array.isArray(initialPolygon) && initialPolygon.length >= 3) {
        try {
          map.fitBounds(initialPolygon, { padding: [26, 26], maxZoom: 15, animate: false })
        } catch {
          // ignore invalid bounds
        }
      } else if (Array.isArray(initialCenter)) {
        map.setView(initialCenter, 13, { animate: false })
      }
    }

    return () => {
      cancelAnimationFrame(rafId)
      clearTimeout(timerId)
      if (observer) observer.disconnect()
    }
  }, [map, initialPolygon, initialCenter])

  return null
}

function MapClickDrawHandler({ mode, onAddVertex, onSetCenter }) {
  useMapEvents({
    click(e) {
      const pt = [Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6))]
      if (mode === 'circle') {
        onSetCenter(pt)
      } else {
        onAddVertex(pt)
      }
    },
  })
  return null
}

function GeofenceModal({ initial, onSave, onCancel }) {
  const isEditing = Boolean(initial)
  const [name, setName] = useState(initial?.name || '')
  const [description, setDescription] = useState(initial?.description || '')
  const [zoneType, setZoneType] = useState('polygon')
  const [enabled, setEnabled] = useState(initial ? initial.enabled !== false : true)
  const [monitorEntry, setMonitorEntry] = useState(
    initial ? initial.monitorEntry !== false : true
  )
  const [monitorExit, setMonitorExit] = useState(
    initial ? initial.monitorExit !== false : true
  )
  const [polygonPoints, setPolygonPoints] = useState(() =>
    Array.isArray(initial?.polygon) && initial.polygon.length >= 3 ? initial.polygon : []
  )
  const [circleCenter, setCircleCenter] = useState(() =>
    initial?.latitude != null && initial?.longitude != null
      ? [initial.latitude, initial.longitude]
      : BHOPAL
  )
  const [circleRadius, setCircleRadius] = useState(() =>
    initial?.radius && Number.isFinite(Number(initial.radius))
      ? String(Math.round(Number(initial.radius)))
      : '500'
  )
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const submitLockRef = useRef(false)
  const { addToast } = useToast()

  // Initial map center captured once so MapContainer never re-initializes on vertex edits
  const initialMapCenter = useMemo(() => {
    if (Array.isArray(initial?.polygon) && initial.polygon.length >= 3) {
      const sum = initial.polygon.reduce(
        (acc, [lat, lng]) => [acc[0] + lat, acc[1] + lng],
        [0, 0]
      )
      return [sum[0] / initial.polygon.length, sum[1] / initial.polygon.length]
    }
    if (initial?.latitude != null && initial?.longitude != null) {
      return [initial.latitude, initial.longitude]
    }
    return BHOPAL
  }, [initial])

  const initialPolygonRef = useRef(
    Array.isArray(initial?.polygon) && initial.polygon.length >= 3 ? initial.polygon : null
  )

  const handleAddVertex = useCallback((pt) => {
    setPolygonPoints((prev) => [...prev, pt])
    setErrors((e) => ({ ...e, boundary: undefined }))
  }, [])

  const handleMoveVertex = useCallback((idx, latlng) => {
    setPolygonPoints((prev) =>
      prev.map((pt, i) =>
        i === idx ? [Number(latlng.lat.toFixed(6)), Number(latlng.lng.toFixed(6))] : pt
      )
    )
  }, [])

  const handleRemoveVertex = useCallback((idx) => {
    setPolygonPoints((prev) => prev.filter((_, i) => i !== idx))
  }, [])

  const handleSetCircleCenter = useCallback((pt) => {
    setCircleCenter(pt)
    setErrors((e) => ({ ...e, boundary: undefined }))
  }, [])

  const handleUndo = () => setPolygonPoints((prev) => prev.slice(0, -1))
  const handleClear = () => setPolygonPoints([])

  async function handleSubmit(e) {
    e.preventDefault()
    if (submitLockRef.current || saving) return

    const errs = {}
    if (!name.trim()) {
      errs.name = 'Geofence name is required'
    }

    const parsedRadius = Number(circleRadius)
    if (zoneType === 'polygon') {
      if (polygonPoints.length < 3) {
        errs.boundary = 'Click at least 3 points on the map to define a polygon boundary'
      }
    } else {
      if (!Number.isFinite(parsedRadius) || parsedRadius < 50 || parsedRadius > 100000) {
        errs.radius = 'Radius must be between 50m and 100,000m'
      }
      if (!Array.isArray(circleCenter) || circleCenter.length !== 2) {
        errs.boundary = 'Click on the map to place the circular zone center'
      }
    }

    if (Object.keys(errs).length > 0) {
      setErrors(errs)
      return
    }

    submitLockRef.current = true
    setSaving(true)
    try {
      const payload =
        zoneType === 'polygon'
          ? {
              name: name.trim(),
              description: description.trim(),
              polygon: polygonPoints,
              enabled,
              monitorEntry,
              monitorExit,
            }
          : {
              name: name.trim(),
              description: description.trim(),
              latitude: circleCenter[0],
              longitude: circleCenter[1],
              radius: parsedRadius,
              enabled,
              monitorEntry,
              monitorExit,
            }

      await onSave(payload)
    } catch (err) {
      addToast({
        type: 'error',
        title: isEditing ? 'Update Failed' : 'Creation Failed',
        message: err.response?.data?.message || err.message || 'Unable to save geofence.',
      })
    } finally {
      submitLockRef.current = false
      setSaving(false)
    }
  }

  return (
    <PortalModal
      onClose={onCancel}
      disableClose={saving}
      maxWidthClass="max-w-[760px]"
      ariaLabelledBy="geofence-modal-title"
    >
      {/* Fixed Header */}
      <div className="shrink-0 flex items-start justify-between gap-4 px-5 py-3.5 border-b border-edge bg-topbar">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-brand-soft border border-brand-border flex items-center justify-center shrink-0 mt-0.5">
            <Hexagon size={15} className="text-brand" />
          </div>
          <div className="min-w-0">
            <h3 id="geofence-modal-title" className="text-sm font-semibold text-ink-primary">
              {isEditing ? 'Edit Geofence' : 'Create Geofence'}
            </h3>
            <p className="text-[11px] text-ink-muted mt-0.5">
              Define an operational boundary and configure monitoring.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          aria-label="Close modal"
          className="text-ink-muted hover:text-ink-primary hover:bg-inset p-1.5 rounded-lg transition-colors disabled:opacity-40"
        >
          <X size={16} />
        </button>
      </div>

      {/* Scrollable Body inside Form */}
      <form
        id="geofence-modal-form"
        onSubmit={handleSubmit}
        className="flex flex-col flex-1 min-h-0"
        noValidate
      >
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            {/* Left Form Column */}
            <div className="md:col-span-5 space-y-3.5">
              <div>
                <label htmlFor="gf-name" className="label">
                  Geofence Name *
                </label>
                <input
                  id="gf-name"
                  className={`input ${errors.name ? 'border-status-critical focus:border-status-critical' : ''}`}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value)
                    if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }))
                  }}
                  placeholder="Bhopal Logistics Hub"
                  disabled={saving}
                />
                {errors.name && (
                  <p className="text-[11px] text-status-critical-text mt-1">{errors.name}</p>
                )}
              </div>

              <div>
                <label htmlFor="gf-desc" className="label">
                  Description
                </label>
                <input
                  id="gf-desc"
                  className="input"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Primary loading dock perimeter"
                  disabled={saving}
                />
              </div>

              <div>
                <span className="label">Geofence Type</span>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-inset border border-edge">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      setZoneType('polygon')
                      setErrors((prev) => ({ ...prev, boundary: undefined, radius: undefined }))
                    }}
                    className={`flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md text-xs font-medium transition-colors ${
                      zoneType === 'polygon'
                        ? 'bg-brand text-brand-ink font-semibold'
                        : 'text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    <Hexagon size={13} />
                    <span>Polygon</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      setZoneType('circle')
                      setErrors((prev) => ({ ...prev, boundary: undefined }))
                    }}
                    className={`flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md text-xs font-medium transition-colors ${
                      zoneType === 'circle'
                        ? 'bg-brand text-brand-ink font-semibold'
                        : 'text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    <CircleDot size={13} />
                    <span>Circle</span>
                  </button>
                </div>
              </div>

              {zoneType === 'circle' && (
                <div>
                  <label htmlFor="gf-radius" className="label">
                    Zone Radius (meters)
                  </label>
                  <input
                    id="gf-radius"
                    type="number"
                    min={50}
                    max={100000}
                    step={50}
                    className={`input font-mono ${errors.radius ? 'border-status-critical' : ''}`}
                    value={circleRadius}
                    onChange={(e) => {
                      setCircleRadius(e.target.value)
                      if (errors.radius) setErrors((prev) => ({ ...prev, radius: undefined }))
                    }}
                    disabled={saving}
                  />
                  {errors.radius && (
                    <p className="text-[11px] text-status-critical-text mt-1">{errors.radius}</p>
                  )}
                </div>
              )}

              <div className="space-y-2 pt-0.5">
                <span className="label">Monitoring Rules</span>
                <div className="grid grid-cols-1 gap-2">
                  <SwitchToggle
                    label="Monitoring Enabled"
                    description="Evaluate incoming telemetry"
                    checked={enabled}
                    onChange={setEnabled}
                    disabled={saving}
                  />
                  <SwitchToggle
                    label="Entry Alerts"
                    description="Trigger alert when entering"
                    checked={monitorEntry}
                    onChange={setMonitorEntry}
                    disabled={saving}
                  />
                  <SwitchToggle
                    label="Exit Alerts"
                    description="Trigger alert when exiting"
                    checked={monitorExit}
                    onChange={setMonitorExit}
                    disabled={saving}
                  />
                </div>
              </div>
            </div>

            {/* Right Interactive Map Column */}
            <div className="md:col-span-7 space-y-2 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="label mb-0">Map Preview</span>
                  <span className="px-2 py-0.5 rounded bg-inset border border-edge text-[10px] font-mono text-ink-secondary tabular-nums">
                    {zoneType === 'polygon'
                      ? `${polygonPoints.length} vertices`
                      : `${circleCenter[0].toFixed(4)}, ${circleCenter[1].toFixed(4)}`}
                  </span>
                </div>

                {zoneType === 'polygon' && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleUndo}
                      disabled={saving || polygonPoints.length === 0}
                      className="btn-secondary text-[11px] py-1 px-2"
                    >
                      <Undo2 size={12} />
                      <span>Undo</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleClear}
                      disabled={saving || polygonPoints.length === 0}
                      className="btn-danger text-[11px] py-1 px-2"
                    >
                      <Trash2 size={12} />
                      <span>Clear</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="h-[240px] sm:h-[260px] md:h-[296px] w-full rounded-lg border border-edge overflow-hidden relative bg-[#111B2E]">
                <MapContainer
                  center={initialMapCenter}
                  zoom={13}
                  zoomControl
                  scrollWheelZoom
                  style={{ height: '100%', width: '100%' }}
                >
                  <TileLayer
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    attribution="&copy; OpenStreetMap contributors"
                  />
                  <MapLifecycleController
                    initialPolygon={initialPolygonRef.current}
                    initialCenter={initialMapCenter}
                  />
                  <MapClickDrawHandler
                    mode={zoneType}
                    onAddVertex={handleAddVertex}
                    onSetCenter={handleSetCircleCenter}
                  />

                  {zoneType === 'polygon' ? (
                    <>
                      {polygonPoints.length >= 2 && (
                        <Polygon
                          positions={polygonPoints}
                          pathOptions={{
                            color: THEME_COLORS.brand,
                            fillColor: THEME_COLORS.brand,
                            fillOpacity: 0.24,
                            weight: 2.5,
                          }}
                        />
                      )}
                      {polygonPoints.map((pt, idx) => (
                        <Marker
                          key={`vertex-${idx}`}
                          position={pt}
                          icon={createVertexIcon(idx)}
                          draggable={!saving}
                          eventHandlers={{
                            dragend: (ev) => {
                              handleMoveVertex(idx, ev.target.getLatLng())
                            },
                            click: (ev) => {
                              L.DomEvent.stopPropagation(ev)
                              if (!saving) handleRemoveVertex(idx)
                            },
                          }}
                        >
                          <Tooltip direction="top" offset={[0, -8]}>
                            Vertex #{idx + 1} (drag to move, click to remove)
                          </Tooltip>
                        </Marker>
                      ))}
                    </>
                  ) : (
                    <>
                      <Circle
                        center={circleCenter}
                        radius={Math.max(50, Number(circleRadius) || 500)}
                        pathOptions={{
                          color: THEME_COLORS.brand,
                          fillColor: THEME_COLORS.brand,
                          fillOpacity: 0.22,
                          weight: 2.5,
                        }}
                      />
                      <Marker
                        position={circleCenter}
                        icon={createCenterIcon()}
                        draggable={!saving}
                        eventHandlers={{
                          dragend: (ev) => {
                            const ll = ev.target.getLatLng()
                            handleSetCircleCenter([
                              Number(ll.lat.toFixed(6)),
                              Number(ll.lng.toFixed(6)),
                            ])
                          },
                        }}
                      >
                        <Tooltip direction="top" offset={[0, -8]}>
                          Zone Center (click map or drag to move)
                        </Tooltip>
                      </Marker>
                    </>
                  )}
                </MapContainer>
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] text-ink-muted">
                <span>
                  {zoneType === 'polygon'
                    ? 'Click map to place points · Drag pins to adjust · Click pin to delete'
                    : 'Click map or drag pin to relocate circle center'}
                </span>
              </div>

              {errors.boundary && (
                <p className="text-[11px] text-status-critical-text">{errors.boundary}</p>
              )}
            </div>
          </div>
        </div>

        {/* Fixed Footer */}
        <div className="shrink-0 px-5 py-3.5 border-t border-edge bg-topbar flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="btn-secondary"
          >
            Cancel
          </button>
          <button type="submit" disabled={saving} className="btn-primary min-w-[140px]">
            {saving ? <RefreshCw size={14} className="animate-spin" /> : <Check size={14} />}
            <span>{saving ? 'Saving...' : 'Save Geofence'}</span>
          </button>
        </div>
      </form>
    </PortalModal>
  )
}

function GeofenceHistoryDrawer({ geofence, onClose }) {
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const gfId = geofence?._id || geofence?.id

  const loadHistory = useCallback(async () => {
    if (!gfId) return
    try {
      setLoading(true)
      setError(null)
      const res = await eventService.getAll({ geofenceId: gfId, limit: 30 })
      setEvents(res.data?.data || [])
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load geofence event history')
    } finally {
      setLoading(false)
    }
  }, [gfId])

  useEffect(() => {
    loadHistory()
  }, [loadHistory])

  if (!geofence) return null

  return (
    <PortalModal variant="drawer" onClose={onClose} ariaLabelledBy="gf-history-title">
      <div className="px-5 py-4 border-b border-edge bg-topbar flex items-center justify-between shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <History size={15} className="text-brand" />
            <h3 id="gf-history-title" className="text-sm font-semibold text-ink-primary">
              {geofence.name}
            </h3>
          </div>
          <p className="text-[11px] text-ink-muted mt-0.5">
            Recorded boundary entry & exit history
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={loadHistory}
            className="p-1.5 rounded-md text-ink-muted hover:text-ink-primary hover:bg-inset"
            title="Refresh history"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-ink-muted hover:text-ink-primary hover:bg-inset"
            aria-label="Close drawer"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
        {loading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-14 rounded-lg bg-inset animate-pulse border border-edge" />
            ))}
          </div>
        ) : error ? (
          <div className="p-4 rounded-lg bg-status-critical/10 border border-status-critical/30 text-xs text-status-critical-text">
            {error}
          </div>
        ) : events.length === 0 ? (
          <div className="py-12 text-center">
            <History size={24} className="mx-auto text-ink-disabled mb-2" />
            <p className="text-xs text-ink-muted">
              No crossing events recorded for this geofence yet.
            </p>
          </div>
        ) : (
          events.map((ev) => {
            const isEnter = ev.eventType === 'ENTER' || ev.eventType === 'geofence_enter'
            return (
              <div
                key={ev.id || ev._id}
                className="p-3 rounded-lg bg-inset/60 border border-edge flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 border ${
                      isEnter
                        ? 'bg-brand-soft border-brand-border text-brand'
                        : 'bg-status-warning/15 border-status-warning/30 text-status-warning-text'
                    }`}
                  >
                    {isEnter ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="font-semibold text-ink-primary">
                        {isEnter ? 'Entered Zone' : 'Exited Zone'}
                      </span>
                      <span className="text-ink-disabled">·</span>
                      <Link
                        to={`/vehicles/${ev.vehicleId}`}
                        onClick={onClose}
                        className="font-mono text-brand hover:underline truncate"
                      >
                        {ev.vehicleName || ev.vehicleId}
                      </Link>
                    </div>
                    <p className="text-[11px] text-ink-muted mt-0.5 tabular-nums">
                      {formatDateTime(ev.timestamp || ev.createdAt)}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] text-ink-muted shrink-0">
                  {formatDistanceToNow(ev.timestamp || ev.createdAt)}
                </span>
              </div>
            )
          })
        )}
      </div>
    </PortalModal>
  )
}

function DeleteConfirmModal({ geofence, deleting, onConfirm, onCancel }) {
  if (!geofence) return null
  return (
    <PortalModal
      onClose={onCancel}
      disableClose={deleting}
      maxWidthClass="max-w-md"
      ariaLabelledBy="gf-delete-title"
    >
      <div className="p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-status-critical/15 border border-status-critical/30 flex items-center justify-center shrink-0">
            <AlertTriangle size={17} className="text-status-critical-text" />
          </div>
          <div>
            <h3 id="gf-delete-title" className="text-sm font-semibold text-ink-primary">
              Delete Geofence Zone?
            </h3>
            <p className="text-xs text-ink-muted mt-1 leading-relaxed">
              This will permanently remove{' '}
              <strong className="text-ink-primary">{geofence.name}</strong> and stop monitoring
              vehicle crossings for this boundary.
            </p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-edge">
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
            className="btn-secondary text-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={onConfirm}
            className="btn-danger text-xs"
          >
            {deleting ? <RefreshCw size={13} className="animate-spin" /> : <Trash2 size={13} />}
            <span>{deleting ? 'Deleting...' : 'Delete Geofence'}</span>
          </button>
        </div>
      </div>
    </PortalModal>
  )
}

export default function Geofences() {
  const [geofences, setGeofences] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [showModal, setShowModal] = useState(false)
  const [editingGeofence, setEditingGeofence] = useState(null)
  const [historyGeofence, setHistoryGeofence] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [togglingId, setTogglingId] = useState(null)
  const [deletingId, setDeletingId] = useState(null)

  const { vehicles } = useVehicles()
  const { addToast } = useToast()
  const { canManageOperations } = useAuth()

  const loadGeofences = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const res = await geofenceService.getAll()
      setGeofences(res.data.data || [])
    } catch {
      setError('Failed to fetch geofences from backend.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadGeofences()
  }, [loadGeofences])

  async function handleSave(data) {
    if (editingGeofence) {
      await geofenceService.update(editingGeofence._id || editingGeofence.id, data)
      addToast({ type: 'success', title: 'Geofence Updated', message: data.name })
    } else {
      await geofenceService.create(data)
      addToast({ type: 'success', title: 'Geofence Created', message: data.name })
    }
    setShowModal(false)
    setEditingGeofence(null)
    await loadGeofences()
  }

  async function handleToggleEnabled(gf) {
    if (!canManageOperations) return
    const id = gf._id || gf.id
    setTogglingId(id)
    try {
      await geofenceService.update(id, { enabled: !gf.enabled })
      setGeofences((prev) =>
        prev.map((g) => ((g._id || g.id) === id ? { ...g, enabled: !gf.enabled } : g))
      )
      addToast({
        type: 'success',
        title: gf.enabled ? 'Geofence Disabled' : 'Geofence Enabled',
        message: gf.name,
      })
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Toggle Failed',
        message: err.response?.data?.message || err.message,
      })
    } finally {
      setTogglingId(null)
    }
  }

  async function executeDelete() {
    if (!confirmDelete || !canManageOperations) return
    const id = confirmDelete._id || confirmDelete.id
    setDeletingId(id)
    try {
      await geofenceService.delete(id)
      setGeofences((prev) => prev.filter((g) => (g._id || g.id) !== id))
      addToast({ type: 'success', title: 'Geofence Deleted', message: confirmDelete.name })
      setConfirmDelete(null)
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Delete Failed',
        message: err.response?.data?.message || err.message,
      })
    } finally {
      setDeletingId(null)
    }
  }

  function countVehiclesInside(gf) {
    if (!Array.isArray(gf.polygon) || gf.polygon.length < 3) return []
    return vehicles.filter(
      (v) =>
        v.latitude != null &&
        v.longitude != null &&
        isPointInPolygon([v.latitude, v.longitude], gf.polygon)
    )
  }

  const allCenter = useMemo(() => {
    const first = geofences.find((g) => Array.isArray(g.polygon) && g.polygon.length >= 3)
    if (first) return first.polygon[0]
    return BHOPAL
  }, [geofences])

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-[1440px] mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-ink-primary tracking-tight">Polygon Geofences</h1>
          <p className="text-xs text-ink-secondary mt-0.5">
            {geofences.length} operational zones · Entry/exit boundary evaluation runs on every telemetry update
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button onClick={loadGeofences} className="btn-secondary text-xs">
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
          {canManageOperations ? (
            <button
              onClick={() => {
                setEditingGeofence(null)
                setShowModal(true)
              }}
              className="btn-primary text-xs"
            >
              <Plus size={14} />
              <span>Create Geofence</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-inset border border-edge text-[11px] text-ink-muted">
              <Lock size={12} />
              <span>Read-only role</span>
            </span>
          )}
        </div>
      </div>

      {error && (
        <div className="bg-card border border-status-critical/35 rounded-xl p-4 flex items-center gap-3">
          <AlertTriangle size={16} className="text-status-critical-text shrink-0" />
          <p className="text-xs text-ink-secondary">{error}</p>
        </div>
      )}

      {/* Map overview of all polygons (strictly isolated stacking context) */}
      <div className="bg-card border border-edge rounded-lg overflow-hidden relative z-0">
        <div className="px-4 py-2.5 border-b border-edge bg-topbar flex items-center justify-between">
          <span className="text-xs font-semibold text-ink-primary">Active Polygon Perimeters</span>
          <span className="text-[11px] text-ink-muted tabular-nums">
            {geofences.filter((g) => g.enabled !== false).length} active zones
          </span>
        </div>
        <div className="h-72 w-full relative overflow-hidden">
          <MapContainer center={allCenter} zoom={12} style={{ height: '100%', width: '100%' }}>
            <TileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution="&copy; OpenStreetMap"
            />
            {geofences.map((gf) => {
              const id = gf._id || gf.id
              const pts = Array.isArray(gf.polygon) && gf.polygon.length >= 3 ? gf.polygon : null
              if (!pts) return null
              const isEnabled = gf.enabled !== false
              return (
                <Polygon
                  key={id}
                  positions={pts}
                  pathOptions={{
                    color: isEnabled ? THEME_COLORS.brand : THEME_COLORS.offline,
                    fillColor: isEnabled ? THEME_COLORS.brand : THEME_COLORS.offline,
                    fillOpacity: isEnabled ? 0.16 : 0.06,
                    weight: 2,
                    dashArray: isEnabled ? undefined : '5,5',
                  }}
                >
                  <Tooltip sticky>
                    <div className="text-xs font-semibold">{gf.name}</div>
                    <div className="text-[11px] text-slate-600">{pts.length} vertices</div>
                  </Tooltip>
                </Polygon>
              )
            })}
          </MapContainer>
        </div>
      </div>

      {/* Geofence list */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <SkeletonCard key={idx} className="h-48" />
          ))}
        </div>
      ) : geofences.length === 0 ? (
        <div className="bg-card border border-edge rounded-xl p-12 text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-brand-soft border border-brand-border flex items-center justify-center mx-auto">
            <Shield size={20} className="text-brand" />
          </div>
          <div>
            <p className="text-sm font-semibold text-ink-primary">No operational geofences yet</p>
            <p className="text-xs text-ink-muted mt-1 max-w-md mx-auto">
              Define polygon or circular zones on the map to trigger real-time entry and exit telemetry alerts.
            </p>
          </div>
          {canManageOperations && (
            <button
              onClick={() => {
                setEditingGeofence(null)
                setShowModal(true)
              }}
              className="btn-primary text-xs mx-auto"
            >
              <Plus size={14} />
              <span>Create First Geofence</span>
            </button>
          )}
        </div>
      ) : (
        <StaggerGrid className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {geofences.map((gf) => {
            const id = gf._id || gf.id
            const insideVehicles = countVehiclesInside(gf)
            const isEnabled = gf.enabled !== false
            const monEntry = gf.monitorEntry !== false
            const monExit = gf.monitorExit !== false
            return (
              <StaggerCard
                key={id}
                className="bg-card border border-edge rounded-lg p-4 flex flex-col justify-between gap-3 hover:border-edge-strong transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${
                            isEnabled ? 'bg-status-active' : 'bg-status-offline'
                          }`}
                        />
                        <h3 className="text-sm font-semibold text-ink-primary truncate">
                          {gf.name}
                        </h3>
                      </div>
                      <p className="text-xs text-ink-muted mt-0.5 line-clamp-2 pl-4">
                        {gf.description || 'Operational geofence perimeter'}
                      </p>
                    </div>

                    {canManageOperations ? (
                      <button
                        onClick={() => handleToggleEnabled(gf)}
                        disabled={togglingId === id}
                        className="text-ink-muted hover:text-ink-primary shrink-0"
                        title={isEnabled ? 'Disable geofence' : 'Enable geofence'}
                      >
                        {isEnabled ? (
                          <ToggleRight size={20} className="text-status-active" />
                        ) : (
                          <ToggleLeft size={20} className="text-ink-disabled" />
                        )}
                      </button>
                    ) : (
                      <span className="text-[10px] font-mono uppercase text-ink-muted shrink-0">
                        {isEnabled ? 'Active' : 'Paused'}
                      </span>
                    )}
                  </div>

                  {/* Subtle hairline telemetry & rules row */}
                  <div className="pt-2.5 border-t border-edge flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                    <div className="text-ink-secondary tabular-nums">
                      <span>{Array.isArray(gf.polygon) ? gf.polygon.length : 0} pts</span>
                      <span className="mx-1.5 text-ink-muted">·</span>
                      <span className={insideVehicles.length > 0 ? 'text-brand' : 'text-ink-muted'}>
                        {insideVehicles.length} inside
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-[10px] font-sans">
                      <span className={monEntry ? 'text-brand' : 'text-ink-disabled line-through'}>
                        Entry
                      </span>
                      <span className="text-edge-strong">/</span>
                      <span className={monExit ? 'text-status-warning-text' : 'text-ink-disabled line-through'}>
                        Exit
                      </span>
                    </div>
                  </div>

                  {insideVehicles.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {insideVehicles.slice(0, 4).map((v) => (
                        <Link
                          key={v.vehicleId}
                          to={`/vehicles/${v.vehicleId}`}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-inset border border-edge text-[10px] font-medium text-ink-secondary hover:text-brand hover:border-brand-border"
                        >
                          <MapPin size={9} className="text-brand" />
                          {v.name}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-edge">
                  <button
                    onClick={() => setHistoryGeofence(gf)}
                    className="btn-secondary text-[11px] py-1.5 px-2.5"
                    title="View boundary event history"
                  >
                    <History size={12} />
                    <span>Event History</span>
                  </button>

                  {canManageOperations && (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          setEditingGeofence(gf)
                          setShowModal(true)
                        }}
                        className="btn-secondary text-[11px] py-1.5 px-2.5"
                      >
                        <Pencil size={12} />
                        <span>Edit</span>
                      </button>
                      <button
                        onClick={() => setConfirmDelete(gf)}
                        disabled={deletingId === id}
                        className="btn-danger text-[11px] py-1.5 px-2.5"
                        title="Delete geofence"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  )}
                </div>
              </StaggerCard>
            )
          })}
        </StaggerGrid>
      )}

      <AnimatePresence>
        {showModal && (
          <GeofenceModal
            initial={editingGeofence}
            onSave={handleSave}
            onCancel={() => {
              setShowModal(false)
              setEditingGeofence(null)
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {historyGeofence && (
          <GeofenceHistoryDrawer
            geofence={historyGeofence}
            onClose={() => setHistoryGeofence(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirmDelete && (
          <DeleteConfirmModal
            geofence={confirmDelete}
            deleting={deletingId === (confirmDelete._id || confirmDelete.id)}
            onConfirm={executeDelete}
            onCancel={() => setConfirmDelete(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
