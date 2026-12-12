/**
 * Vehicles.jsx — Full Fleet Vehicle Management with sorting, driver assignment,
 * RBAC enforcement, pagination, and interactive slide-over detail drawer.
 */
import React, { useState, useMemo, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Search,
  Truck,
  Plus,
  Pencil,
  Trash2,
  X,
  Check,
  RefreshCw,
  AlertTriangle,
  MapPin,
  UserCheck,
  ArrowUpDown,
  History,
  ExternalLink,
  Phone,
} from 'lucide-react'
import { useVehicles } from '../context/VehicleContext'
import { useAuth } from '../context/AuthContext'
import { vehicleService } from '../services/vehicleService'
import { alertService } from '../services/alertService'
import { useToast } from '../context/ToastContext'
import StatusBadge from '../components/StatusBadge'
import { AnimatedNumber, SkeletonTable } from '../components/MotionPrimitives'
import PortalModal from '../components/PortalModal'
import { formatDistanceToNow, formatDateTime } from '../utils/time'

const STATUS_FILTERS = ['all', 'active', 'idle', 'offline']
const VEHICLE_TYPES = ['truck', 'van', 'car', 'motorcycle', 'bus']
const PAGE_SIZE = 8

const DEFAULT_FORM = {
  vehicleId: '',
  name: '',
  registrationNumber: '',
  vehicleType: 'truck',
  status: 'idle',
  driverName: '',
  driverPhone: '',
  latitude: '23.2599',
  longitude: '77.4126',
}

function validateVehicle(form) {
  const errors = {}
  if (!form.vehicleId?.trim()) errors.vehicleId = 'Vehicle ID is required (e.g. FM-009)'
  if (!form.name?.trim()) errors.name = 'Vehicle name is required'
  if (!form.registrationNumber?.trim()) errors.registrationNumber = 'Registration number is required'
  const lat = parseFloat(form.latitude)
  const lng = parseFloat(form.longitude)
  if (isNaN(lat) || lat < -90 || lat > 90) errors.latitude = 'Latitude must be between -90 and 90'
  if (isNaN(lng) || lng < -180 || lng > 180) errors.longitude = 'Longitude must be between -180 and 180'
  return errors
}

function VehicleModal({ initial, onSave, onCancel }) {
  const [form, setForm] = useState(initial || DEFAULT_FORM)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const { addToast } = useToast()

  const set = (key) => (e) => setForm((p) => ({ ...p, [key]: e.target.value }))

  async function handleSubmit(e) {
    e.preventDefault()
    const errs = validateVehicle(form)
    if (Object.keys(errs).length) {
      setErrors(errs)
      return
    }
    setSaving(true)
    try {
      await onSave({
        vehicleId: form.vehicleId.trim(),
        name: form.name.trim(),
        registrationNumber: form.registrationNumber.trim(),
        vehicleType: form.vehicleType,
        status: form.status,
        driverName: form.driverName.trim(),
        driverPhone: form.driverPhone.trim(),
        latitude: parseFloat(form.latitude),
        longitude: parseFloat(form.longitude),
      })
    } catch (err) {
      addToast({
        type: 'warn',
        title: 'Save Failed',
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
      ariaLabelledBy="veh-modal-title"
    >
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-edge bg-topbar shrink-0">
        <div className="flex items-center gap-2">
          <Truck size={15} className="text-brand" />
          <h3 id="veh-modal-title" className="text-sm font-semibold text-ink-primary">
            {initial ? 'Edit Vehicle Profile' : 'Register New Vehicle'}
          </h3>
        </div>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="text-ink-muted hover:text-ink-primary p-1 rounded-md disabled:opacity-40"
          aria-label="Close modal"
        >
          <X size={16} />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Vehicle ID *</label>
              <input
                className="input font-mono"
                value={form.vehicleId}
                onChange={set('vehicleId')}
                placeholder="FM-009"
                disabled={!!initial}
              />
              {errors.vehicleId && (
                <p className="text-[11px] text-status-critical-text mt-1">{errors.vehicleId}</p>
              )}
            </div>
            <div>
              <label className="label">Vehicle Name *</label>
              <input
                className="input"
                value={form.name}
                onChange={set('name')}
                placeholder="Atlas Cargo Hauler"
              />
              {errors.name && (
                <p className="text-[11px] text-status-critical-text mt-1">{errors.name}</p>
              )}
            </div>
          </div>

          <div>
            <label className="label">Registration Number *</label>
            <input
              className="input font-mono"
              value={form.registrationNumber}
              onChange={set('registrationNumber')}
              placeholder="MP09-JJ-0009"
            />
            {errors.registrationNumber && (
              <p className="text-[11px] text-status-critical-text mt-1">{errors.registrationNumber}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Assigned Driver</label>
              <input
                className="input"
                value={form.driverName}
                onChange={set('driverName')}
                placeholder="Vikram Singh"
              />
            </div>
            <div>
              <label className="label">Driver Phone</label>
              <input
                className="input font-mono"
                value={form.driverPhone}
                onChange={set('driverPhone')}
                placeholder="+91 98260 11009"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Vehicle Type</label>
              <select className="input capitalize" value={form.vehicleType} onChange={set('vehicleType')}>
                {VEHICLE_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Operational Status</label>
              <select className="input capitalize" value={form.status} onChange={set('status')}>
                <option value="active">Active</option>
                <option value="idle">Idle</option>
                <option value="offline">Offline</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Latitude</label>
              <input
                className="input font-mono"
                value={form.latitude}
                onChange={set('latitude')}
                placeholder="23.2599"
              />
              {errors.latitude && (
                <p className="text-[11px] text-status-critical-text mt-1">{errors.latitude}</p>
              )}
            </div>
            <div>
              <label className="label">Longitude</label>
              <input
                className="input font-mono"
                value={form.longitude}
                onChange={set('longitude')}
                placeholder="77.4126"
              />
              {errors.longitude && (
                <p className="text-[11px] text-status-critical-text mt-1">{errors.longitude}</p>
              )}
            </div>
          </div>

          <div className="flex gap-2.5 pt-3 border-t border-edge">
            <button type="submit" disabled={saving} className="btn-primary flex-1">
              {saving ? <RefreshCw size={14} className="animate-spin" /> : <Check size={14} />}
              <span>{saving ? 'Saving...' : 'Save Vehicle'}</span>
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
  const [driverName, setDriverName] = useState(vehicle.driverName || '')
  const [driverPhone, setDriverPhone] = useState(vehicle.driverPhone || '')
  const [saving, setSaving] = useState(false)
  const { addToast } = useToast()

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    try {
      await onSave(vehicle._id || vehicle.id, { driverName, driverPhone })
    } catch (err) {
      addToast({ type: 'warn', title: 'Assignment Failed', message: err.response?.data?.message || err.message })
    } finally {
      setSaving(false)
    }
  }

  return (
    <PortalModal
      onClose={onCancel}
      disableClose={saving}
      maxWidthClass="max-w-md"
      ariaLabelledBy="veh-driver-title"
    >
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-edge bg-topbar shrink-0">
        <div className="flex items-center gap-2">
          <UserCheck size={15} className="text-brand" />
          <h3 id="veh-driver-title" className="text-sm font-semibold text-ink-primary">
            Assign Driver — {vehicle.name}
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
          <label className="label">Driver Name</label>
          <input
            className="input"
            value={driverName}
            onChange={(e) => setDriverName(e.target.value)}
            placeholder="Enter driver full name (or leave blank to unassign)"
            disabled={saving}
          />
        </div>
        <div>
          <label className="label">Driver Contact</label>
          <input
            className="input font-mono"
            value={driverPhone}
            onChange={(e) => setDriverPhone(e.target.value)}
            placeholder="+91 98260 00000"
            disabled={saving}
          />
        </div>
        <div className="flex gap-2.5 pt-2 border-t border-edge">
          <button type="submit" disabled={saving} className="btn-primary flex-1">
            {saving ? <RefreshCw size={14} className="animate-spin" /> : <Check size={14} />}
            <span>{saving ? 'Updating...' : 'Save Assignment'}</span>
          </button>
          <button type="button" onClick={onCancel} disabled={saving} className="btn-secondary">
            Cancel
          </button>
        </div>
      </form>
    </PortalModal>
  )
}

function DeleteVehicleConfirmModal({ vehicle, deleting, onConfirm, onCancel }) {
  if (!vehicle) return null
  return (
    <PortalModal
      onClose={onCancel}
      disableClose={deleting}
      maxWidthClass="max-w-md"
      ariaLabelledBy="veh-delete-title"
    >
      <div className="p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-status-critical/15 border border-status-critical/30 flex items-center justify-center shrink-0">
            <AlertTriangle size={17} className="text-status-critical-text" />
          </div>
          <div>
            <h3 id="veh-delete-title" className="text-sm font-semibold text-ink-primary">
              Remove Fleet Vehicle?
            </h3>
            <p className="text-xs text-ink-muted mt-1 leading-relaxed">
              This will permanently remove{' '}
              <strong className="text-ink-primary">{vehicle.name}</strong> ({vehicle.vehicleId})
              from live tracking and database inventory.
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
            <span>{deleting ? 'Removing...' : 'Delete Vehicle'}</span>
          </button>
        </div>
      </div>
    </PortalModal>
  )
}

function VehicleSideDrawer({ vehicle, onClose, onLocate, onAssignDriver, canManage }) {
  const [tripData, setTripData] = useState({ points: [], totalDistanceKm: 0, isSimulated: false })
  const [recentAlerts, setRecentAlerts] = useState([])
  const [loading, setLoading] = useState(true)
  const id = vehicle._id || vehicle.id

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    Promise.all([
      vehicleService.getLocations(id, { limit: 30, includeSimulated: true }).catch(() => ({ data: {} })),
      alertService.getAll({ vehicleId: id, limit: 6 }).catch(() => ({ data: { data: [] } })),
    ])
      .then(([locRes, alRes]) => {
        if (cancelled) return
        setTripData({
          points: locRes.data.data || [],
          totalDistanceKm: locRes.data.totalDistanceKm || 0,
          isSimulated: Boolean(locRes.data.isSimulated),
        })
        setRecentAlerts(alRes.data.data || [])
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [id])

  return (
    <PortalModal variant="drawer" onClose={onClose} ariaLabelledBy="veh-drawer-title">
      <div className="px-5 py-4 border-b border-edge bg-topbar flex items-start justify-between shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <h3 id="veh-drawer-title" className="text-sm font-semibold text-ink-primary">
              {vehicle.name}
            </h3>
            <StatusBadge status={vehicle.status} />
          </div>
          <p className="text-xs font-mono text-ink-muted mt-0.5">
            {vehicle.vehicleId} · {vehicle.registrationNumber}
          </p>
        </div>
        <button onClick={onClose} className="p-1 rounded text-ink-muted hover:text-ink-primary">
          <X size={16} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
        {/* Core Telemetry */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="p-3 rounded-lg bg-inset border border-edge">
            <div className="text-[10px] uppercase tracking-wider text-ink-muted font-semibold">Current Speed</div>
            <div className="text-base font-bold font-mono text-ink-primary mt-0.5 tabular-nums">
              {vehicle.speed != null ? `${Math.round(vehicle.speed)} km/h` : '0 km/h'}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-inset border border-edge">
            <div className="text-[10px] uppercase tracking-wider text-ink-muted font-semibold">Distance Tracked</div>
            <div className="text-base font-bold font-mono text-ink-primary mt-0.5 tabular-nums">
              {tripData.totalDistanceKm} km
            </div>
          </div>
          <div className="col-span-2 p-3 rounded-lg bg-inset border border-edge flex items-center justify-between">
            <span className="text-ink-muted">Coordinates</span>
            <span className="font-mono text-ink-primary tabular-nums">
              {vehicle.latitude != null && vehicle.longitude != null
                ? `${vehicle.latitude.toFixed(5)}, ${vehicle.longitude.toFixed(5)}`
                : '—'}
            </span>
          </div>
          <div className="col-span-2 p-3 rounded-lg bg-inset border border-edge flex items-center justify-between">
            <span className="text-ink-muted">Last Updated</span>
            <span className="font-mono text-ink-secondary" title={formatDateTime(vehicle.lastUpdate)}>
              {vehicle.lastUpdate ? formatDistanceToNow(vehicle.lastUpdate) : '—'}
            </span>
          </div>
        </div>

        {/* Driver Card */}
        <div className="p-3.5 rounded-lg bg-inset border border-edge flex items-center justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-ink-muted font-semibold">
              Assigned Driver
            </div>
            <div className="text-sm font-medium text-ink-primary mt-0.5">
              {vehicle.driverName || 'Unassigned'}
            </div>
            {vehicle.driverPhone && (
              <div className="text-[11px] font-mono text-ink-muted flex items-center gap-1 mt-0.5">
                <Phone size={10} />
                <span>{vehicle.driverPhone}</span>
              </div>
            )}
          </div>
          {canManage && (
            <button onClick={() => onAssignDriver(vehicle)} className="btn-secondary text-[11px] py-1 px-2.5">
              Assign
            </button>
          )}
        </div>

        {/* Recent Trip History */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-ink-primary">Recent Trip Coordinates</span>
          </div>
          <div className="rounded-lg border border-edge bg-inset divide-y divide-edge/60 max-h-44 overflow-y-auto">
            {loading ? (
              <div className="p-4 text-center text-ink-muted">Loading trip points...</div>
            ) : tripData.points.length === 0 ? (
              <div className="p-4 text-center text-ink-muted">No recorded waypoints yet.</div>
            ) : (
              tripData.points.slice(0, 8).map((pt, i) => (
                <div key={`${pt.recordedAt}-${i}`} className="px-3 py-2 flex items-center justify-between font-mono">
                  <span className="text-ink-secondary tabular-nums">
                    {pt.latitude?.toFixed(4)}, {pt.longitude?.toFixed(4)}
                  </span>
                  <span className="text-ink-muted">{formatDistanceToNow(pt.recordedAt)}</span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Alerts */}
        <div className="space-y-2">
          <span className="font-semibold text-ink-primary block">Recent Alerts</span>
          <div className="rounded-lg border border-edge bg-inset divide-y divide-edge/60 max-h-44 overflow-y-auto">
            {loading ? (
              <div className="p-4 text-center text-ink-muted">Loading alerts...</div>
            ) : recentAlerts.length === 0 ? (
              <div className="p-4 text-center text-ink-muted">No alerts recorded for this vehicle.</div>
            ) : (
              recentAlerts.map((al) => (
                <div key={al._id} className="px-3 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-ink-primary truncate">{al.title}</div>
                    <div className="text-[11px] text-ink-muted font-mono">{formatDistanceToNow(al.timestamp)}</div>
                  </div>
                  <span className="text-[10px] font-semibold text-ink-secondary">{al.status}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="p-4 border-t border-edge bg-topbar flex items-center gap-2">
        <button onClick={() => onLocate(id)} className="btn-primary flex-1">
          <MapPin size={14} />
          <span>Locate on Map</span>
        </button>
        <Link to={`/history?vehicleId=${id}`} className="btn-secondary">
          <History size={14} />
          <span>Playback</span>
        </Link>
        <Link to={`/vehicles/${id}`} className="btn-secondary" title="Open full page">
          <ExternalLink size={14} />
        </Link>
      </div>
    </PortalModal>
  )
}

export default function Vehicles() {
  const { vehicles, loading, error, refetch, selectVehicle } = useVehicles()
  const { canManageOperations } = useAuth()
  const { addToast } = useToast()
  const navigate = useNavigate()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('name') // 'name' | 'speed' | 'lastUpdate'
  const [sortDir, setSortDir] = useState('asc') // 'asc' | 'desc'
  const [page, setPage] = useState(1)

  const [showModal, setShowModal] = useState(false)
  const [editingVehicle, setEditingVehicle] = useState(null)
  const [driverModalVehicle, setDriverModalVehicle] = useState(null)
  const [confirmDeleteVehicle, setConfirmDeleteVehicle] = useState(null)
  const [drawerVehicleId, setDrawerVehicleId] = useState(null)
  const [deletingId, setDeletingId] = useState(null)

  const toggleSort = (field) => {
    if (sortBy === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(field)
      setSortDir(field === 'name' ? 'asc' : 'desc')
    }
    setPage(1)
  }

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = vehicles.filter((v) => {
      const matchSearch =
        !q ||
        v.name?.toLowerCase().includes(q) ||
        v.registrationNumber?.toLowerCase().includes(q) ||
        v.vehicleId?.toLowerCase().includes(q) ||
        v.driverName?.toLowerCase().includes(q)
      const matchStatus = statusFilter === 'all' || v.status === statusFilter
      return matchSearch && matchStatus
    })

    return [...list].sort((a, b) => {
      let cmp = 0
      if (sortBy === 'speed') {
        cmp = (a.speed || 0) - (b.speed || 0)
      } else if (sortBy === 'lastUpdate') {
        cmp = new Date(a.lastUpdate || 0).getTime() - new Date(b.lastUpdate || 0).getTime()
      } else {
        cmp = String(a.name || '').localeCompare(String(b.name || ''))
      }
      return sortDir === 'asc' ? cmp : -cmp
    })
  }, [vehicles, search, statusFilter, sortBy, sortDir])

  const totalPages = Math.ceil(filteredAndSorted.length / PAGE_SIZE) || 1
  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredAndSorted.slice(start, start + PAGE_SIZE)
  }, [filteredAndSorted, page])

  const drawerVehicle = useMemo(
    () => vehicles.find((v) => (v._id || v.id) === drawerVehicleId) || null,
    [vehicles, drawerVehicleId]
  )

  async function handleSaveVehicle(data) {
    if (editingVehicle) {
      await vehicleService.update(editingVehicle._id || editingVehicle.id, data)
      addToast({ type: 'info', title: 'Vehicle Updated', message: `${data.name} updated.` })
    } else {
      await vehicleService.create(data)
      addToast({ type: 'info', title: 'Vehicle Registered', message: `${data.name} added to fleet.` })
    }
    setShowModal(false)
    setEditingVehicle(null)
    refetch()
  }

  async function handleAssignDriver(id, driverPayload) {
    await vehicleService.assignDriver(id, driverPayload)
    addToast({
      type: 'info',
      title: 'Driver Assigned',
      message: driverPayload.driverName || 'Driver unassigned',
    })
    setDriverModalVehicle(null)
    refetch()
  }

  async function executeDeleteVehicle() {
    if (!confirmDeleteVehicle) return
    const id = confirmDeleteVehicle._id || confirmDeleteVehicle.id
    setDeletingId(id)
    try {
      await vehicleService.delete(id)
      if (drawerVehicleId === id) setDrawerVehicleId(null)
      addToast({
        type: 'success',
        title: 'Vehicle Removed',
        message: `${confirmDeleteVehicle.name} removed.`,
      })
      setConfirmDeleteVehicle(null)
      refetch()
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

  function openEdit(v) {
    setEditingVehicle({
      _id: v._id || v.id,
      vehicleId: v.vehicleId,
      name: v.name,
      registrationNumber: v.registrationNumber,
      vehicleType: v.vehicleType || 'truck',
      status: v.status || 'idle',
      driverName: v.driverName || '',
      driverPhone: v.driverPhone || '',
      latitude: v.latitude != null ? String(v.latitude) : '23.2599',
      longitude: v.longitude != null ? String(v.longitude) : '77.4126',
    })
    setShowModal(true)
  }

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-[1440px] mx-auto">
      <AnimatePresence>
        {showModal && (
          <VehicleModal
            initial={editingVehicle}
            onSave={handleSaveVehicle}
            onCancel={() => {
              setShowModal(false)
              setEditingVehicle(null)
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {driverModalVehicle && (
          <DriverModal
            vehicle={driverModalVehicle}
            onSave={handleAssignDriver}
            onCancel={() => setDriverModalVehicle(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirmDeleteVehicle && (
          <DeleteVehicleConfirmModal
            vehicle={confirmDeleteVehicle}
            deleting={deletingId === (confirmDeleteVehicle._id || confirmDeleteVehicle.id)}
            onConfirm={executeDeleteVehicle}
            onCancel={() => setConfirmDeleteVehicle(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {drawerVehicle && (
          <VehicleSideDrawer
            vehicle={drawerVehicle}
            canManage={canManageOperations}
            onClose={() => setDrawerVehicleId(null)}
            onAssignDriver={(v) => setDriverModalVehicle(v)}
            onLocate={(id) => {
              selectVehicle(id)
              navigate('/map')
            }}
          />
        )}
      </AnimatePresence>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-lg font-semibold text-ink-primary tracking-tight">
              Fleet Vehicles
            </h1>
            <span className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-card border border-edge text-ink-secondary tabular-nums">
              <AnimatedNumber value={vehicles.length} /> registered
            </span>
          </div>
          <p className="text-xs text-ink-secondary mt-0.5">
            Search, filter, sort, assign drivers, and inspect telemetry details.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button onClick={refetch} className="btn-secondary">
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
          {canManageOperations && (
            <button
              onClick={() => {
                setEditingVehicle(null)
                setShowModal(true)
              }}
              className="btn-primary"
            >
              <Plus size={14} />
              <span>Add Vehicle</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input
            type="text"
            placeholder="Search by vehicle ID, name, registration, or driver..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            className="input pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-edge bg-inset p-0.5 text-xs">
            {STATUS_FILTERS.map((s) => (
              <button
                key={s}
                onClick={() => {
                  setStatusFilter(s)
                  setPage(1)
                }}
                className={`px-3 py-1.5 rounded-md font-medium capitalize transition-colors ${
                  statusFilter === s
                    ? 'bg-card text-ink-primary border border-edge'
                    : 'text-ink-muted hover:text-ink-primary border border-transparent'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          <select
            value={`${sortBy}:${sortDir}`}
            onChange={(e) => {
              const [f, d] = e.target.value.split(':')
              setSortBy(f)
              setSortDir(d)
            }}
            className="input w-auto text-xs"
            aria-label="Sort vehicles"
          >
            <option value="name:asc">Sort: Name (A–Z)</option>
            <option value="name:desc">Sort: Name (Z–A)</option>
            <option value="speed:desc">Sort: Speed (High–Low)</option>
            <option value="speed:asc">Sort: Speed (Low–High)</option>
            <option value="lastUpdate:desc">Sort: Latest Update</option>
          </select>
        </div>
      </div>

      {loading && vehicles.length === 0 ? (
        <SkeletonTable rows={6} />
      ) : error ? (
        <div className="card border-status-critical/40 bg-status-critical/10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertTriangle size={18} className="text-status-critical-text shrink-0" />
            <span className="text-xs text-ink-primary">{error}</span>
          </div>
          <button onClick={refetch} className="btn-secondary text-xs">Retry</button>
        </div>
      ) : filteredAndSorted.length === 0 ? (
        <div className="card py-14 text-center">
          <Truck size={28} className="text-ink-muted mx-auto mb-2" />
          <p className="text-sm font-medium text-ink-primary">No vehicles found</p>
          <p className="text-xs text-ink-secondary mt-1">
            Adjust search criteria or register a new fleet vehicle.
          </p>
        </div>
      ) : (
        <div className="card p-0 overflow-hidden">
          {/* Mobile Card Layout (< md) */}
          <div className="md:hidden divide-y divide-edge">
            {paginated.map((vehicle) => {
              const id = vehicle._id || vehicle.id
              return (
                <div
                  key={id}
                  onClick={() => setDrawerVehicleId(id)}
                  className="p-3.5 space-y-2.5 hover:bg-card-hover/40 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-brand">
                          {vehicle.vehicleId}
                        </span>
                        <span className="text-xs font-medium text-ink-primary truncate">
                          {vehicle.name}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-ink-muted mt-0.5">
                        {vehicle.registrationNumber || '—'} ·{' '}
                        {vehicle.driverName || 'Unassigned'}
                      </div>
                    </div>
                    <StatusBadge status={vehicle.status} />
                  </div>
                  <div
                    className="flex items-center justify-between text-xs pt-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="font-mono text-ink-secondary tabular-nums">
                      {vehicle.speed != null ? `${Math.round(vehicle.speed)} km/h` : '0 km/h'}
                      {vehicle.lastUpdate ? ` · ${formatDistanceToNow(vehicle.lastUpdate)}` : ''}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          selectVehicle(id)
                          navigate('/map')
                        }}
                        title="Locate on Map"
                        className="p-1.5 rounded-md text-ink-muted hover:text-brand hover:bg-inset"
                      >
                        <MapPin size={14} />
                      </button>
                      {canManageOperations && (
                        <>
                          <button
                            onClick={() => openEdit(vehicle)}
                            title="Edit vehicle"
                            className="p-1.5 rounded-md text-ink-muted hover:text-ink-primary hover:bg-inset"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            onClick={() => setConfirmDeleteVehicle(vehicle)}
                            title="Delete vehicle"
                            className="p-1.5 rounded-md text-ink-muted hover:text-status-critical-text hover:bg-status-critical/10"
                          >
                            <Trash2 size={14} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Desktop / Tablet Table (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-edge bg-table-head text-[11px] uppercase tracking-wider text-ink-secondary font-semibold">
                  <th className="py-3 px-4">Vehicle ID</th>
                  <th className="py-3 px-4">
                    <button onClick={() => toggleSort('name')} className="inline-flex items-center gap-1 hover:text-ink-primary">
                      <span>Name & Type</span>
                      <ArrowUpDown size={11} />
                    </button>
                  </th>
                  <th className="py-3 px-4">Registration</th>
                  <th className="py-3 px-4 hidden md:table-cell">Driver</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">
                    <button onClick={() => toggleSort('speed')} className="inline-flex items-center gap-1 hover:text-ink-primary">
                      <span>Speed</span>
                      <ArrowUpDown size={11} />
                    </button>
                  </th>
                  <th className="py-3 px-4 hidden lg:table-cell">
                    <button onClick={() => toggleSort('lastUpdate')} className="inline-flex items-center gap-1 hover:text-ink-primary">
                      <span>Last Update</span>
                      <ArrowUpDown size={11} />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginated.map((vehicle) => {
                  const id = vehicle._id || vehicle.id
                  const selected = drawerVehicleId === id
                  return (
                    <tr
                      key={id}
                      onClick={() => setDrawerVehicleId(id)}
                      className={`table-row cursor-pointer ${selected ? 'bg-brand-soft/40' : ''}`}
                    >
                      <td className="py-3 px-4 font-mono font-semibold text-brand">
                        {vehicle.vehicleId}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-ink-primary">{vehicle.name}</div>
                        <div className="text-[11px] text-ink-muted capitalize">
                          {vehicle.vehicleType || 'truck'}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-ink-secondary">
                        {vehicle.registrationNumber || '—'}
                      </td>
                      <td className="py-3 px-4 hidden md:table-cell text-ink-secondary">
                        {vehicle.driverName || <span className="text-ink-muted">Unassigned</span>}
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge status={vehicle.status} />
                      </td>
                      <td className="py-3 px-4 font-mono text-ink-primary tabular-nums">
                        {vehicle.speed != null ? `${Math.round(vehicle.speed)} km/h` : '0 km/h'}
                      </td>
                      <td
                        className="py-3 px-4 text-ink-muted text-[11px] font-mono hidden lg:table-cell"
                        title={formatDateTime(vehicle.lastUpdate)}
                      >
                        {vehicle.lastUpdate ? formatDistanceToNow(vehicle.lastUpdate) : '—'}
                      </td>
                      <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => {
                              selectVehicle(id)
                              navigate('/map')
                            }}
                            title="Locate on Map"
                            className="p-1.5 rounded-md text-ink-muted hover:text-brand hover:bg-inset transition-colors"
                          >
                            <MapPin size={13} />
                          </button>
                          {canManageOperations && (
                            <>
                              <button
                                onClick={() => setDriverModalVehicle(vehicle)}
                                title="Assign driver"
                                className="p-1.5 rounded-md text-ink-muted hover:text-brand hover:bg-inset transition-colors"
                              >
                                <UserCheck size={13} />
                              </button>
                              <button
                                onClick={() => openEdit(vehicle)}
                                title="Edit vehicle"
                                className="p-1.5 rounded-md text-ink-muted hover:text-ink-primary hover:bg-inset transition-colors"
                              >
                                <Pencil size={13} />
                              </button>
                              <button
                                onClick={() => setConfirmDeleteVehicle(vehicle)}
                                disabled={deletingId === id}
                                title="Delete vehicle"
                                className="p-1.5 rounded-md text-ink-muted hover:text-status-critical-text hover:bg-status-critical/10 disabled:opacity-40 transition-colors"
                              >
                                {deletingId === id ? (
                                  <RefreshCw size={13} className="animate-spin" />
                                ) : (
                                  <Trash2 size={13} />
                                )}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {filteredAndSorted.length > PAGE_SIZE && (
            <div className="px-4 py-3 border-t border-edge bg-table-head flex items-center justify-between text-xs text-ink-secondary">
              <span className="font-mono">
                {((page - 1) * PAGE_SIZE) + 1}–{Math.min(page * PAGE_SIZE, filteredAndSorted.length)} of {filteredAndSorted.length}
              </span>
              <div className="flex gap-1.5">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="btn-secondary text-[11px] py-1 px-2.5"
                >
                  Previous
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="btn-secondary text-[11px] py-1 px-2.5"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
