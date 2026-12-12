/**
 * VehicleDetail.jsx — Detailed Vehicle Dossier, Driver Assignment, Distance & Alert History.
 */
import React, { useState, useEffect, useCallback } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ArrowLeft,
  Truck,
  MapPin,
  Gauge,
  RefreshCw,
  AlertTriangle,
  Shield,
  Pencil,
  Trash2,
  X,
  Check,
  Navigation,
  Route,
  UserCheck,
  Phone,
  Bell,
} from 'lucide-react'
import { vehicleService } from '../services/vehicleService'
import { eventService } from '../services/eventService'
import { alertService } from '../services/alertService'
import { useAuth } from '../context/AuthContext'
import { useEventStream } from '../context/EventStreamContext'
import { useToast } from '../context/ToastContext'
import { useVehicles } from '../context/VehicleContext'
import StatusBadge from '../components/StatusBadge'
import { SkeletonCard } from '../components/MotionPrimitives'
import PortalModal from '../components/PortalModal'
import { formatDistanceToNow, formatDateTime } from '../utils/time'

const VEHICLE_TYPES = ['truck', 'van', 'car', 'motorcycle', 'bus']

function InfoItem({ label, value, mono = false }) {
  return (
    <div className="py-2.5 border-b border-edge/70 last:border-0 flex items-center justify-between text-xs gap-2">
      <span className="text-ink-muted whitespace-nowrap shrink-0">{label}</span>
      <span className={`text-ink-primary font-medium text-right ${mono ? 'font-mono tabular-nums' : ''}`}>
        {value ?? '—'}
      </span>
    </div>
  )
}

function EditVehicleModal({ vehicle, onSave, onCancel }) {
  const [form, setForm] = useState({
    name: vehicle.name || '',
    registrationNumber: vehicle.registrationNumber || '',
    vehicleType: vehicle.vehicleType || 'truck',
    status: vehicle.status || 'idle',
    latitude: vehicle.latitude != null ? String(vehicle.latitude) : '23.2599',
    longitude: vehicle.longitude != null ? String(vehicle.longitude) : '77.4126',
  })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const { addToast } = useToast()

  const set = (key) => (e) => setForm((p) => ({ ...p, [key]: e.target.value }))

  async function handleSubmit(e) {
    e.preventDefault()
    const errs = {}
    if (!form.name.trim()) errs.name = 'Name is required'
    if (!form.registrationNumber.trim()) errs.registrationNumber = 'Registration is required'
    const lat = parseFloat(form.latitude)
    const lng = parseFloat(form.longitude)
    if (isNaN(lat) || lat < -90 || lat > 90) errs.latitude = 'Invalid latitude'
    if (isNaN(lng) || lng < -180 || lng > 180) errs.longitude = 'Invalid longitude'
    if (Object.keys(errs).length) {
      setErrors(errs)
      return
    }

    setSaving(true)
    try {
      await onSave({
        name: form.name.trim(),
        registrationNumber: form.registrationNumber.trim(),
        vehicleType: form.vehicleType,
        status: form.status,
        latitude: lat,
        longitude: lng,
      })
    } catch (err) {
      addToast({
        type: 'warn',
        title: 'Update failed',
        message: err.response?.data?.message || err.message,
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <PortalModal
      onClose={onCancel}
      disableClose={saving}
      maxWidthClass="max-w-lg"
      ariaLabelledBy="vd-edit-title"
    >
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-edge bg-topbar shrink-0">
        <h3 id="vd-edit-title" className="text-sm font-semibold text-ink-primary">
          Edit Vehicle Information
        </h3>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="text-ink-muted hover:text-ink-primary p-1 rounded-md disabled:opacity-40"
        >
          <X size={16} />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="label">Vehicle Name *</label>
            <input className="input" value={form.name} onChange={set('name')} disabled={saving} />
            {errors.name && <p className="text-[11px] text-status-critical-text mt-1">{errors.name}</p>}
            </div>
            <div>
              <label className="label">Registration Number *</label>
              <input className="input" value={form.registrationNumber} onChange={set('registrationNumber')} />
              {errors.registrationNumber && (
                <p className="text-[11px] text-status-critical-text mt-1">{errors.registrationNumber}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Vehicle Type</label>
              <select className="input capitalize" value={form.vehicleType} onChange={set('vehicleType')}>
                {VEHICLE_TYPES.map((t) => (
                  <option key={t} value={t} className="capitalize">
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Operational Status</label>
              <select className="input" value={form.status} onChange={set('status')}>
                <option value="active">Active</option>
                <option value="idle">Idle</option>
                <option value="offline">Offline</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Latitude</label>
              <input className="input font-mono" value={form.latitude} onChange={set('latitude')} />
              {errors.latitude && <p className="text-[11px] text-status-critical-text mt-1">{errors.latitude}</p>}
            </div>
            <div>
              <label className="label">Longitude</label>
              <input className="input font-mono" value={form.longitude} onChange={set('longitude')} />
              {errors.longitude && <p className="text-[11px] text-status-critical-text mt-1">{errors.longitude}</p>}
            </div>
          </div>

          <div className="flex gap-2.5 pt-3 border-t border-edge">
            <button type="submit" disabled={saving} className="btn-primary flex-1">
              {saving ? <RefreshCw size={14} className="animate-spin" /> : <Check size={14} />}
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </button>
            <button type="button" onClick={onCancel} disabled={saving} className="btn-secondary">
              Cancel
            </button>
          </div>
      </form>
    </PortalModal>
  )
}

function DriverModal({ vehicle, onSave, onCancel }) {
  const [driverName, setDriverName] = useState(vehicle?.driverName || '')
  const [driverPhone, setDriverPhone] = useState(vehicle?.driverPhone || '')
  const [saving, setSaving] = useState(false)
  const { addToast } = useToast()

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    try {
      await onSave({
        driverName: driverName.trim(),
        driverPhone: driverPhone.trim(),
      })
    } catch (err) {
      addToast({
        type: 'warn',
        title: 'Driver assignment failed',
        message: err.response?.data?.message || err.message,
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <PortalModal
      onClose={onCancel}
      disableClose={saving}
      maxWidthClass="max-w-md"
      ariaLabelledBy="vd-driver-title"
    >
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-edge bg-topbar shrink-0">
        <div className="flex items-center gap-2">
          <UserCheck size={15} className="text-brand" />
          <h3 id="vd-driver-title" className="text-sm font-semibold text-ink-primary">
            Assign Driver
          </h3>
        </div>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="text-ink-muted hover:text-ink-primary p-1 rounded-md disabled:opacity-40"
        >
          <X size={16} />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="p-5 space-y-4">
        <div>
          <label className="label">Driver Full Name</label>
          <input
            className="input"
            value={driverName}
            onChange={(e) => setDriverName(e.target.value)}
            placeholder="e.g. Rajesh Verma (leave empty to unassign)"
            disabled={saving}
          />
        </div>
        <div>
          <label className="label">Driver Contact Phone</label>
          <input
            className="input font-mono"
            value={driverPhone}
            onChange={(e) => setDriverPhone(e.target.value)}
            placeholder="+91 98260 11220"
            disabled={saving}
          />
        </div>
        <div className="flex gap-2.5 pt-3 border-t border-edge">
          <button type="submit" disabled={saving} className="btn-primary flex-1">
            {saving ? <RefreshCw size={14} className="animate-spin" /> : <Check size={14} />}
            <span>{saving ? 'Saving...' : 'Save Assignment'}</span>
          </button>
          <button type="button" onClick={onCancel} disabled={saving} className="btn-secondary">
            Cancel
          </button>
        </div>
      </form>
    </PortalModal>
  )
}

function DeleteVehicleModal({ vehicle, deleting, onConfirm, onCancel }) {
  if (!vehicle) return null
  return (
    <PortalModal
      onClose={onCancel}
      disableClose={deleting}
      maxWidthClass="max-w-md"
      ariaLabelledBy="vd-delete-title"
    >
      <div className="p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-status-critical/15 border border-status-critical/30 flex items-center justify-center shrink-0">
            <AlertTriangle size={17} className="text-status-critical-text" />
          </div>
          <div>
            <h3 id="vd-delete-title" className="text-sm font-semibold text-ink-primary">
              Delete Vehicle?
            </h3>
            <p className="text-xs text-ink-muted mt-1 leading-relaxed">
              This will permanently remove <strong className="text-ink-primary">{vehicle.name}</strong> ({vehicle.vehicleId}) from active fleet tracking.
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
            <span>{deleting ? 'Deleting...' : 'Delete Vehicle'}</span>
          </button>
        </div>
      </div>
    </PortalModal>
  )
}

export default function VehicleDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { subscribe } = useEventStream()
  const { addToast } = useToast()
  const { vehicles: liveVehicles, selectVehicle, refetch } = useVehicles()
  const { canManageOperations } = useAuth()

  const [vehicle, setVehicle] = useState(null)
  const [events, setEvents] = useState([])
  const [alerts, setAlerts] = useState([])
  const [locations, setLocations] = useState([])
  const [distanceStats, setDistanceStats] = useState({ totalDistanceKm: 0, isSimulated: false })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [showEdit, setShowEdit] = useState(false)
  const [showDriverModal, setShowDriverModal] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const loadData = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const [vRes, eRes, lRes, aRes] = await Promise.all([
        vehicleService.getById(id),
        eventService.getAll({ vehicleId: id, limit: 20 }),
        vehicleService.getLocations(id, { limit: 30, includeSimulated: true }).catch(() => ({
          data: { data: [], totalDistanceKm: 0, isSimulated: false },
        })),
        alertService.getAll({ vehicleId: id, limit: 10 }).catch(() => ({ data: { data: [] } })),
      ])
      setVehicle(vRes.data.data)
      setEvents(eRes.data.data || [])
      setLocations(lRes.data.data || [])
      setDistanceStats({
        totalDistanceKm: lRes.data.totalDistanceKm || 0,
        isSimulated: Boolean(lRes.data.isSimulated),
      })
      setAlerts(aRes.data.data || [])
    } catch {
      setError('Could not load vehicle details. Verify the vehicle exists.')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    loadData()
  }, [loadData])

  useEffect(() => {
    const uLoc = subscribe('vehicle:location', (payload) => {
      if (payload.vehicleId === id) {
        setLocations((prev) => [
          {
            latitude: payload.latitude,
            longitude: payload.longitude,
            speed: payload.speed,
            heading: payload.heading,
            status: payload.status,
            recordedAt: payload.timestamp,
          },
          ...prev.slice(0, 29),
        ])
      }
    })
    const uEnter = subscribe('geofence:enter', (ev) => {
      if (ev.vehicleId === id) setEvents((prev) => [ev, ...prev.slice(0, 19)])
    })
    const uExit = subscribe('geofence:exit', (ev) => {
      if (ev.vehicleId === id) setEvents((prev) => [ev, ...prev.slice(0, 19)])
    })
    const uAlert = subscribe('alert:new', (al) => {
      if (al.vehicleId === id) setAlerts((prev) => [al, ...prev.slice(0, 9)])
    })
    return () => {
      uLoc()
      uEnter()
      uExit()
      uAlert()
    }
  }, [subscribe, id])

  const liveMatch = liveVehicles.find((v) => (v._id || v.id) === id)
  const displayVehicle = liveMatch ? { ...vehicle, ...liveMatch } : vehicle

  async function handleUpdate(data) {
    await vehicleService.update(id, data)
    addToast({ type: 'info', title: 'Vehicle Updated', message: data.name })
    setShowEdit(false)
    await Promise.all([loadData(), refetch()])
  }

  async function handleAssignDriver(payload) {
    await vehicleService.assignDriver(id, payload)
    addToast({
      type: 'info',
      title: payload.driverName ? 'Driver Assigned' : 'Driver Unassigned',
      message: payload.driverName || displayVehicle?.name,
    })
    setShowDriverModal(false)
    await Promise.all([loadData(), refetch()])
  }

  async function handleDelete() {
    setDeleting(true)
    try {
      await vehicleService.delete(id)
      addToast({ type: 'warn', title: 'Vehicle Deleted', message: displayVehicle?.name })
      await refetch()
      navigate('/vehicles')
    } catch (err) {
      addToast({ type: 'warn', title: 'Delete Failed', message: err.response?.data?.message || err.message })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-[1440px] mx-auto">
      <AnimatePresence>
        {showEdit && displayVehicle && (
          <EditVehicleModal
            vehicle={displayVehicle}
            onSave={handleUpdate}
            onCancel={() => setShowEdit(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showDriverModal && displayVehicle && (
          <DriverModal
            vehicle={displayVehicle}
            onSave={handleAssignDriver}
            onCancel={() => setShowDriverModal(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showDeleteConfirm && displayVehicle && (
          <DeleteVehicleModal
            vehicle={displayVehicle}
            deleting={deleting}
            onConfirm={handleDelete}
            onCancel={() => setShowDeleteConfirm(false)}
          />
        )}
      </AnimatePresence>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link to="/vehicles" className="btn-secondary p-2" title="Back to Vehicles">
            <ArrowLeft size={15} />
          </Link>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-lg font-semibold text-ink-primary">
                {displayVehicle?.name || 'Vehicle Dossier'}
              </h1>
              {displayVehicle && <StatusBadge status={displayVehicle.status} />}
            </div>
            <p className="text-xs font-mono text-ink-secondary mt-0.5">
              {displayVehicle?.vehicleId || id} · {displayVehicle?.registrationNumber || '—'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              selectVehicle(id)
              navigate('/map')
            }}
            className="btn-primary"
          >
            <MapPin size={14} />
            <span>Locate on Map</span>
          </button>
          <Link to={`/history?vehicleId=${id}`} className="btn-secondary">
            <Route size={13} />
            <span>Playback History</span>
          </Link>
          {canManageOperations && (
            <>
              <button onClick={() => setShowDriverModal(true)} className="btn-secondary">
                <UserCheck size={13} />
                <span>Assign Driver</span>
              </button>
              <button onClick={() => setShowEdit(true)} className="btn-secondary">
                <Pencil size={13} />
                <span>Edit</span>
              </button>
              <button onClick={() => setShowDeleteConfirm(true)} className="btn-danger">
                <Trash2 size={13} />
                <span>Delete</span>
              </button>
            </>
          )}
        </div>
      </div>

      {loading && !vehicle ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonCard key={i} className="h-64" />
          ))}
        </div>
      ) : error ? (
        <div className="card border-status-critical/40 bg-status-critical/10 text-ink-primary text-xs flex items-center gap-3">
          <AlertTriangle size={16} className="text-status-critical-text shrink-0" />
          <span>{error}</span>
        </div>
      ) : (
        displayVehicle && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Telemetry */}
              <div className="card">
                <div className="flex items-center gap-2 pb-3 mb-2 border-b border-edge">
                  <Gauge size={15} className="text-brand" />
                  <h3 className="text-sm font-semibold text-ink-primary">Current Telemetry</h3>
                </div>
                <div>
                  <InfoItem label="Status" value={<StatusBadge status={displayVehicle.status} />} />
                  <InfoItem
                    label="Current Speed"
                    value={displayVehicle.speed != null ? `${Math.round(displayVehicle.speed)} km/h` : '0 km/h'}
                    mono
                  />
                  <InfoItem
                    label="Heading"
                    value={displayVehicle.heading != null ? `${Math.round(displayVehicle.heading)}°` : '0°'}
                    mono
                  />
                  <InfoItem
                    label="Track Distance"
                    value={`${distanceStats.totalDistanceKm.toFixed(2)} km`}
                    mono
                  />
                  <InfoItem
                    label="Coordinates"
                    value={
                      displayVehicle.latitude != null && displayVehicle.longitude != null
                        ? `${displayVehicle.latitude.toFixed(4)}, ${displayVehicle.longitude.toFixed(4)}`
                        : '—'
                    }
                    mono
                  />
                  <InfoItem
                    label="Last Update"
                    value={displayVehicle.lastUpdate ? formatDistanceToNow(displayVehicle.lastUpdate) : '—'}
                    mono
                  />
                </div>
              </div>

              {/* Metadata + Driver */}
              <div className="card">
                <div className="flex items-center justify-between pb-3 mb-2 border-b border-edge">
                  <div className="flex items-center gap-2">
                    <Truck size={15} className="text-ink-secondary" />
                    <h3 className="text-sm font-semibold text-ink-primary">Asset & Driver</h3>
                  </div>
                  {canManageOperations && (
                    <button
                      onClick={() => setShowDriverModal(true)}
                      className="text-[11px] text-brand hover:underline"
                    >
                      Change
                    </button>
                  )}
                </div>
                <div>
                  <InfoItem label="Fleet ID" value={displayVehicle.vehicleId} mono />
                  <InfoItem label="Registration" value={displayVehicle.registrationNumber} mono />
                  <InfoItem
                    label="Type"
                    value={(displayVehicle.vehicleType || 'truck').replace(/^\w/, (c) => c.toUpperCase())}
                  />
                  <InfoItem label="Assigned Driver" value={displayVehicle.driverName || 'Unassigned'} />
                  <InfoItem
                    label="Driver Contact"
                    value={
                      displayVehicle.driverPhone ? (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] whitespace-nowrap">
                          <Phone size={11} className="text-ink-muted shrink-0" />
                          {displayVehicle.driverPhone}
                        </span>
                      ) : (
                        '—'
                      )
                    }
                  />
                  <InfoItem
                    label="Registered"
                    value={
                      displayVehicle.createdAt ? (
                        <span className="text-[11px] font-mono whitespace-nowrap">
                          {new Date(displayVehicle.createdAt).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </span>
                      ) : (
                        '—'
                      )
                    }
                  />
                </div>
              </div>

              {/* Location History */}
              <div className="card p-0 overflow-hidden flex flex-col">
                <div className="px-4 py-3 border-b border-edge bg-table-head flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Navigation size={15} className="text-brand" />
                    <h3 className="text-sm font-semibold text-ink-primary">Location History</h3>
                  </div>
                  <span className="text-[11px] font-mono text-ink-muted">{locations.length}</span>
                </div>

                <div className="divide-y divide-edge/70 overflow-y-auto max-h-72 text-xs">
                  {locations.length === 0 ? (
                    <div className="p-8 text-center text-ink-muted">
                      No recent location breadcrumbs recorded yet.
                    </div>
                  ) : (
                    locations.map((loc, idx) => (
                      <div
                        key={`${loc.recordedAt}-${idx}`}
                        className="px-4 py-2.5 hover:bg-card-hover/60 transition-colors flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-mono text-ink-primary tabular-nums">
                            {loc.latitude?.toFixed(5)}, {loc.longitude?.toFixed(5)}
                          </div>
                          <div className="text-[11px] text-ink-muted font-mono mt-0.5">
                            {formatDistanceToNow(loc.recordedAt)}
                          </div>
                        </div>
                        <span className="font-mono text-ink-secondary tabular-nums shrink-0">
                          {loc.speed != null ? `${Math.round(loc.speed)} km/h` : '—'}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Geofence Events */}
              <div className="card p-0 overflow-hidden flex flex-col">
                <div className="px-4 py-3 border-b border-edge bg-table-head flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Shield size={15} className="text-status-warning-text" />
                    <h3 className="text-sm font-semibold text-ink-primary">Geofence Events</h3>
                  </div>
                  <span className="text-[11px] font-mono text-ink-muted">{events.length}</span>
                </div>

                <div className="divide-y divide-edge/70 overflow-y-auto max-h-72 text-xs">
                  {events.length === 0 ? (
                    <div className="p-8 text-center text-ink-muted">
                      No recent geofence crossings recorded for this unit.
                    </div>
                  ) : (
                    events.map((ev) => (
                      <div
                        key={ev._id || ev.id}
                        className="px-4 py-2.5 hover:bg-card-hover/60 transition-colors flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-ink-primary truncate">
                            {ev.geofenceName}
                          </div>
                          <div className="text-[11px] text-ink-muted font-mono mt-0.5">
                            {formatDistanceToNow(ev.timestamp)}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                            ev.eventType === 'ENTER'
                              ? 'bg-brand-soft text-brand'
                              : 'bg-status-warning/15 text-status-warning-text'
                          }`}
                        >
                          {ev.eventType}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Recent Alerts panel */}
            <div className="card p-0 overflow-hidden">
              <div className="px-4 py-3 border-b border-edge bg-table-head flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bell size={15} className="text-status-critical-text" />
                  <h3 className="text-sm font-semibold text-ink-primary">Recent Vehicle Alerts</h3>
                </div>
                <Link
                  to={`/alerts?vehicleId=${id}`}
                  className="text-xs text-brand hover:underline font-medium"
                >
                  Open in Alert Console
                </Link>
              </div>
              {alerts.length === 0 ? (
                <div className="p-6 text-center text-xs text-ink-muted">
                  No alerts recorded for this vehicle.
                </div>
              ) : (
                <div className="divide-y divide-edge/70 text-xs">
                  {alerts.map((al) => (
                    <div
                      key={al._id || al.id}
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-card-hover/40 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                              al.severity === 'critical'
                                ? 'bg-status-critical/15 text-status-critical-text'
                                : al.severity === 'warning'
                                ? 'bg-status-warning/15 text-status-warning-text'
                                : 'bg-brand-soft text-brand'
                            }`}
                          >
                            {al.severity || 'info'}
                          </span>
                          <span className="font-semibold text-ink-primary truncate">{al.title}</span>
                        </div>
                        <p className="text-ink-muted text-[11px] mt-0.5 truncate">{al.description}</p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-inset border border-edge text-ink-secondary">
                          {al.status}
                        </span>
                        <span className="text-[11px] font-mono text-ink-muted">
                          {formatDistanceToNow(al.timestamp)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )
      )}
    </div>
  )
}
