/**
 * Geofences.jsx
 *
 * Full geofence management page:
 * - List all geofences
 * - Create / edit via a form (with map-click-to-set-center)
 * - Enable / disable
 * - Delete
 * - See which vehicles are inside each geofence
 */
import React, { useState, useEffect, useCallback } from 'react'
import {
  Shield, Plus, Pencil, Trash2, ToggleLeft, ToggleRight,
  MapPin, RefreshCw, AlertTriangle, X, Check,
} from 'lucide-react'
import { MapContainer, TileLayer, Circle, Marker, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import { geofenceService } from '../services/geofenceService'
import { useToast } from '../context/ToastContext'
import { formatDateTime } from '../utils/time'

const BHOPAL = [23.2599, 77.4126]

const DEFAULT_FORM = {
  name: '',
  description: '',
  latitude: '',
  longitude: '',
  radius: '1000',
  enabled: true,
}

function validate(form) {
  const errors = {}
  if (!form.name.trim()) errors.name = 'Name is required'
  const lat = parseFloat(form.latitude)
  const lng = parseFloat(form.longitude)
  const r = parseFloat(form.radius)
  if (isNaN(lat) || lat < -90 || lat > 90) errors.latitude = 'Latitude must be between -90 and 90'
  if (isNaN(lng) || lng < -180 || lng > 180) errors.longitude = 'Longitude must be between -180 and 180'
  if (isNaN(r) || r <= 0 || r > 100000) errors.radius = 'Radius must be 1–100,000 meters'
  return errors
}

// Map click handler — sets the center by clicking on the map
function MapClickHandler({ onPick }) {
  useMapEvents({
    click(e) {
      onPick(e.latlng.lat, e.latlng.lng)
    },
  })
  return null
}

function GeofenceForm({ initial, onSave, onCancel }) {
  const [form, setForm] = useState(initial || DEFAULT_FORM)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const { addToast } = useToast()

  const set = (key) => (e) => setForm((p) => ({ ...p, [key]: e.target.value }))
  const setVal = (key, val) => setForm((p) => ({ ...p, [key]: val }))

  const handlePickOnMap = useCallback((lat, lng) => {
    setForm((p) => ({
      ...p,
      latitude: lat.toFixed(6),
      longitude: lng.toFixed(6),
    }))
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    const errs = validate(form)
    if (Object.keys(errs).length) { setErrors(errs); return }
    setSaving(true)
    try {
      await onSave({
        name: form.name.trim(),
        description: form.description.trim(),
        latitude: parseFloat(form.latitude),
        longitude: parseFloat(form.longitude),
        radius: parseFloat(form.radius),
        enabled: form.enabled,
      })
    } catch (err) {
      addToast({ type: 'warn', title: 'Save failed', message: err.response?.data?.message || err.message })
    } finally {
      setSaving(false)
    }
  }

  const hasCoords = form.latitude && form.longitude
  const center = hasCoords ? [parseFloat(form.latitude), parseFloat(form.longitude)] : BHOPAL
  const radius = parseFloat(form.radius) || 1000

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-12 px-4">
      <div className="absolute inset-0 bg-black/70" onClick={onCancel} />
      <div className="relative bg-[#0f1629] border border-border rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h3 className="text-base font-semibold text-white">
            {initial ? 'Edit Geofence' : 'New Geofence'}
          </h3>
          <button onClick={onCancel} className="text-slate-400 hover:text-white">
            <X size={18} />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-0">
          {/* Form fields */}
          <form onSubmit={handleSubmit} className="p-5 space-y-4 border-r border-border">
            <div>
              <label className="label">Name *</label>
              <input id="gf-name" className="input" value={form.name} onChange={set('name')} placeholder="e.g. Bhopal Warehouse" />
              {errors.name && <p className="text-xs text-red-400 mt-1">{errors.name}</p>}
            </div>
            <div>
              <label className="label">Description</label>
              <textarea className="input resize-none" rows={2} value={form.description} onChange={set('description')} placeholder="Optional description" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Latitude *</label>
                <input id="gf-lat" className="input font-mono" value={form.latitude} onChange={set('latitude')} placeholder="23.2599" />
                {errors.latitude && <p className="text-xs text-red-400 mt-1">{errors.latitude}</p>}
              </div>
              <div>
                <label className="label">Longitude *</label>
                <input id="gf-lng" className="input font-mono" value={form.longitude} onChange={set('longitude')} placeholder="77.4126" />
                {errors.longitude && <p className="text-xs text-red-400 mt-1">{errors.longitude}</p>}
              </div>
            </div>
            <div>
              <label className="label">Radius (meters) *</label>
              <input id="gf-radius" className="input font-mono" type="number" min="1" max="100000" value={form.radius} onChange={set('radius')} />
              {errors.radius && <p className="text-xs text-red-400 mt-1">{errors.radius}</p>}
            </div>
            <div className="flex items-center justify-between py-1">
              <label className="text-sm text-slate-300">Enabled</label>
              <button
                type="button"
                onClick={() => setVal('enabled', !form.enabled)}
                className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border transition-colors ${
                  form.enabled
                    ? 'bg-emerald-900/30 border-emerald-800/50 text-emerald-400'
                    : 'bg-surface border-border text-slate-500'
                }`}
              >
                {form.enabled ? <ToggleRight size={14} /> : <ToggleLeft size={14} />}
                {form.enabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>
            <p className="text-xs text-slate-500">💡 Click on the map to set the center automatically</p>
            <div className="flex gap-3 pt-2">
              <button type="submit" disabled={saving} className="btn-primary flex-1 justify-center">
                {saving ? <RefreshCw size={14} className="animate-spin" /> : <Check size={14} />}
                {saving ? 'Saving…' : 'Save Geofence'}
              </button>
              <button type="button" onClick={onCancel} className="btn-secondary">
                Cancel
              </button>
            </div>
          </form>

          {/* Mini map for center selection */}
          <div className="h-80 md:h-auto relative">
            <p className="absolute top-2 left-2 z-[500] text-xs bg-sidebar/90 text-slate-300 px-2 py-1 rounded border border-border">
              Click to set center
            </p>
            <MapContainer
              center={center}
              zoom={12}
              style={{ height: '100%', width: '100%', minHeight: '300px' }}
              zoomControl={true}
            >
              <TileLayer
                attribution='© OpenStreetMap'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <MapClickHandler onPick={handlePickOnMap} />
              {hasCoords && (
                <>
                  <Circle
                    center={center}
                    radius={radius}
                    pathOptions={{ color: '#3450e0', fillColor: '#3450e0', fillOpacity: 0.15, weight: 2 }}
                  />
                  <Marker
                    position={center}
                    icon={L.divIcon({
                      html: '<div style="width:10px;height:10px;background:#3450e0;border-radius:50%;border:2px solid white;"></div>',
                      className: '',
                      iconSize: [10, 10],
                      iconAnchor: [5, 5],
                    })}
                  />
                </>
              )}
            </MapContainer>
          </div>
        </div>
      </div>
    </div>
  )
}

function GeofenceCard({ geofence, onEdit, onToggle, onDelete }) {
  const [deleting, setDeleting] = useState(false)

  async function handleDelete() {
    if (!window.confirm(`Delete "${geofence.name}"? This cannot be undone.`)) return
    setDeleting(true)
    try { await onDelete(geofence._id) }
    finally { setDeleting(false) }
  }

  return (
    <div className={`card flex items-start gap-4 ${!geofence.enabled ? 'opacity-60' : ''}`}>
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
        geofence.enabled ? 'bg-navy-800 border border-navy-700' : 'bg-surface-2 border border-border'
      }`}>
        <Shield size={16} className={geofence.enabled ? 'text-navy-400' : 'text-slate-600'} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="text-sm font-semibold text-white">{geofence.name}</h3>
          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
            geofence.enabled
              ? 'bg-emerald-900/30 text-emerald-400 border border-emerald-800/40'
              : 'bg-slate-800/50 text-slate-500 border border-slate-700/40'
          }`}>
            {geofence.enabled ? 'Enabled' : 'Disabled'}
          </span>
        </div>
        {geofence.description && (
          <p className="text-xs text-slate-500 mt-0.5 truncate">{geofence.description}</p>
        )}
        <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-slate-400">
          <span className="flex items-center gap-1">
            <MapPin size={11} />
            {geofence.latitude?.toFixed(4)}, {geofence.longitude?.toFixed(4)}
          </span>
          <span>r = {geofence.radius}m</span>
          <span>Created {formatDateTime(geofence.createdAt)}</span>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button onClick={() => onToggle(geofence)} title={geofence.enabled ? 'Disable' : 'Enable'}
          className="p-2 rounded-lg border border-border text-slate-400 hover:text-white hover:bg-surface-2 transition-colors">
          {geofence.enabled ? <ToggleRight size={14} className="text-emerald-400" /> : <ToggleLeft size={14} />}
        </button>
        <button onClick={() => onEdit(geofence)} title="Edit"
          className="p-2 rounded-lg border border-border text-slate-400 hover:text-white hover:bg-surface-2 transition-colors">
          <Pencil size={14} />
        </button>
        <button onClick={handleDelete} disabled={deleting} title="Delete"
          className="p-2 rounded-lg border border-red-800/40 text-red-500 hover:text-red-300 hover:bg-red-900/20 transition-colors">
          {deleting ? <RefreshCw size={14} className="animate-spin" /> : <Trash2 size={14} />}
        </button>
      </div>
    </div>
  )
}

export default function Geofences() {
  const [geofences, setGeofences] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const { addToast } = useToast()
  // socket is available via useSocket() for future real-time geofence updates

  const load = useCallback(async () => {
    try {
      setLoading(true)
      const res = await geofenceService.getAll()
      setGeofences(res.data.data || [])
    } catch (err) {
      setError('Failed to load geofences')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function handleSave(data) {
    if (editing) {
      await geofenceService.update(editing._id, data)
      addToast({ type: 'info', title: 'Geofence updated', message: data.name })
    } else {
      await geofenceService.create(data)
      addToast({ type: 'info', title: 'Geofence created', message: data.name })
    }
    setShowForm(false)
    setEditing(null)
    load()
  }

  async function handleToggle(gf) {
    await geofenceService.update(gf._id, { enabled: !gf.enabled })
    addToast({
      type: 'info',
      title: `Geofence ${!gf.enabled ? 'enabled' : 'disabled'}`,
      message: gf.name,
    })
    load()
  }

  async function handleDelete(id) {
    await geofenceService.delete(id)
    addToast({ type: 'warn', title: 'Geofence deleted' })
    load()
  }

  function openEdit(gf) {
    setEditing({
      ...gf,
      latitude: String(gf.latitude),
      longitude: String(gf.longitude),
      radius: String(gf.radius),
    })
    setShowForm(true)
  }

  return (
    <div className="p-6 space-y-5">
      {(showForm) && (
        <GeofenceForm
          initial={editing ? { ...editing } : null}
          onSave={handleSave}
          onCancel={() => { setShowForm(false); setEditing(null) }}
        />
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-white">Geofences</h2>
          <p className="text-sm text-slate-400 mt-0.5">{geofences.length} geofences configured</p>
        </div>
        <button onClick={() => { setEditing(null); setShowForm(true) }} className="btn-primary">
          <Plus size={14} /> New Geofence
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-40">
          <RefreshCw size={18} className="animate-spin text-slate-500" />
        </div>
      ) : error ? (
        <div className="bg-red-900/20 border border-red-800/40 rounded-xl p-4 flex items-center gap-3">
          <AlertTriangle size={16} className="text-red-400" />
          <p className="text-sm text-red-300">{error}</p>
          <button onClick={load} className="btn-secondary ml-auto text-xs"><RefreshCw size={12} /> Retry</button>
        </div>
      ) : geofences.length === 0 ? (
        <div className="card py-16 text-center">
          <Shield size={36} className="text-slate-600 mx-auto mb-3" />
          <p className="text-slate-400 font-medium">No geofences yet</p>
          <p className="text-sm text-slate-500 mt-1">Create your first geofence to start monitoring vehicles</p>
          <button onClick={() => setShowForm(true)} className="btn-primary mt-4 mx-auto">
            <Plus size={14} /> Create Geofence
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {geofences.map((gf) => (
            <GeofenceCard
              key={gf._id}
              geofence={gf}
              onEdit={openEdit}
              onToggle={handleToggle}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}
    </div>
  )
}
