/**
 * Alerts.jsx — Persistent Alert Management, Search, RBAC Actions & Live History.
 */
import React, { useState, useEffect, useCallback } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Bell,
  RefreshCw,
  AlertTriangle,
  Check,
  CheckCheck,
  CheckCircle2,
  ArrowUpRight,
  ArrowDownRight,
  WifiOff,
  MapPin,
  Search,
  Lock,
} from 'lucide-react'
import { alertService } from '../services/alertService'
import { vehicleService } from '../services/vehicleService'
import { useAuth } from '../context/AuthContext'
import { useEventStream } from '../context/EventStreamContext'
import { useNotifications } from '../context/NotificationContext'
import { useToast } from '../context/ToastContext'
import { formatDateTime, formatDistanceToNow } from '../utils/time'
import { SkeletonTable } from '../components/MotionPrimitives'

const STATUS_OPTS = ['ALL', 'New', 'Acknowledged', 'Resolved']
const SEVERITY_OPTS = ['ALL', 'critical', 'warning', 'info']
const EVENT_OPTS = [
  { value: 'ALL', label: 'All Types' },
  { value: 'geofence_enter', label: 'Geofence Entry' },
  { value: 'geofence_exit', label: 'Geofence Exit' },
  { value: 'route_deviation', label: 'Route Deviation' },
  { value: 'vehicle_offline', label: 'Vehicle Offline' },
]
const PAGE_SIZE = 15

function SeverityBadge({ severity }) {
  const map = {
    critical: 'bg-status-critical/15 text-status-critical-text border-status-critical/30',
    warning:  'bg-status-warning/15 text-status-warning-text border-status-warning/30',
    info:     'bg-brand-soft text-brand border-brand-border',
  }
  return (
    <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase border ${map[severity] || map.info}`}>
      {severity}
    </span>
  )
}

function WorkflowStatusBadge({ status }) {
  const map = {
    New:          'bg-brand-soft text-brand border-brand-border',
    Acknowledged: 'bg-status-warning/15 text-status-warning-text border-status-warning/30',
    Resolved:     'bg-inset text-ink-secondary border-edge',
  }
  return (
    <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${map[status] || map.New}`}>
      {status}
    </span>
  )
}

function EventTypeLabel({ type }) {
  const map = {
    geofence_enter:  { label: 'Geofence Entry', Icon: ArrowUpRight, color: 'text-brand' },
    geofence_exit:   { label: 'Geofence Exit', Icon: ArrowDownRight, color: 'text-status-warning-text' },
    route_deviation: { label: 'Route Deviation', Icon: AlertTriangle, color: 'text-status-warning-text' },
    vehicle_offline: { label: 'Vehicle Offline', Icon: WifiOff, color: 'text-status-critical-text' },
  }
  const cfg = map[type] || { label: type, Icon: Bell, color: 'text-ink-muted' }
  const Icon = cfg.Icon
  return (
    <span className="inline-flex items-center gap-1.5 text-ink-primary font-medium">
      <Icon size={13} className={cfg.color} />
      <span>{cfg.label}</span>
    </span>
  )
}

export default function Alerts() {
  const [searchParams] = useSearchParams()
  const { subscribe, isConnected } = useEventStream()
  const { refreshNotifications } = useNotifications()
  const { addToast } = useToast()
  const { canManageOperations } = useAuth()

  const [alerts, setAlerts] = useState([])
  const [vehicles, setVehicles] = useState([])
  const [statusCounts, setStatusCounts] = useState({ New: 0, Acknowledged: 0, Resolved: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [updatingId, setUpdatingId] = useState(null)
  const [highlightedId, setHighlightedId] = useState(null)

  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [severityFilter, setSeverityFilter] = useState('ALL')
  const [eventFilter, setEventFilter] = useState('ALL')
  const [vehicleFilter, setVehicleFilter] = useState(searchParams.get('vehicleId') || '')
  const [rangeFilter, setRangeFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
      setPage(1)
    }, 250)
    return () => clearTimeout(timer)
  }, [searchInput])

  const loadAlerts = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const params = {
        status: statusFilter,
        severity: severityFilter,
        eventType: eventFilter,
        range: rangeFilter,
        limit: PAGE_SIZE,
        page,
      }
      if (vehicleFilter) params.vehicleId = vehicleFilter
      if (debouncedSearch) params.search = debouncedSearch

      const res = await alertService.getAll(params)
      setAlerts(res.data.data || [])
      setTotal(res.data.total || 0)
      if (res.data.statusCounts) setStatusCounts(res.data.statusCounts)
    } catch {
      setError('Failed to load alerts from database.')
    } finally {
      setLoading(false)
    }
  }, [statusFilter, severityFilter, eventFilter, vehicleFilter, rangeFilter, debouncedSearch, page])

  useEffect(() => {
    loadAlerts()
  }, [loadAlerts])

  useEffect(() => {
    vehicleService.getAll().then((r) => setVehicles(r.data.data || [])).catch(() => {})
  }, [])

  useEffect(() => {
    let highlightTimer
    const u1 = subscribe('alert:new', (payload) => {
      if (payload?._id || payload?.id) {
        setHighlightedId(payload._id || payload.id)
        clearTimeout(highlightTimer)
        highlightTimer = setTimeout(() => setHighlightedId(null), 3500)
      }
      loadAlerts()
    })
    const u2 = subscribe('alert:updated', () => loadAlerts())
    return () => {
      clearTimeout(highlightTimer)
      u1()
      u2()
    }
  }, [subscribe, loadAlerts])

  async function handleAcknowledge(id) {
    if (!canManageOperations) return
    setUpdatingId(id)
    try {
      const res = await alertService.acknowledge(id)
      const updated = res.data.data
      setAlerts((prev) => prev.map((a) => (a._id === id ? updated : a)))
      await loadAlerts()
      await refreshNotifications()
      addToast({ type: 'info', title: 'Alert Acknowledged', message: updated.title })
    } catch (err) {
      addToast({
        type: 'warn',
        title: 'Update Failed',
        message: err.response?.data?.message || err.message,
      })
    } finally {
      setUpdatingId(null)
    }
  }

  async function handleResolve(id) {
    if (!canManageOperations) return
    setUpdatingId(id)
    try {
      const res = await alertService.resolve(id)
      const updated = res.data.data
      setAlerts((prev) => prev.map((a) => (a._id === id ? updated : a)))
      await loadAlerts()
      await refreshNotifications()
      addToast({ type: 'info', title: 'Alert Resolved', message: updated.title })
    } catch (err) {
      addToast({
        type: 'warn',
        title: 'Update Failed',
        message: err.response?.data?.message || err.message,
      })
    } finally {
      setUpdatingId(null)
    }
  }

  async function handleAcknowledgeAll() {
    if (!canManageOperations) return
    try {
      await alertService.acknowledgeAll()
      await loadAlerts()
      await refreshNotifications()
      addToast({ type: 'info', title: 'Bulk Update', message: 'All new alerts acknowledged.' })
    } catch (err) {
      addToast({
        type: 'warn',
        title: 'Bulk Update Failed',
        message: err.response?.data?.message || err.message,
      })
    }
  }

  function resetFilters() {
    setSearchInput('')
    setDebouncedSearch('')
    setStatusFilter('ALL')
    setSeverityFilter('ALL')
    setEventFilter('ALL')
    setVehicleFilter('')
    setRangeFilter('all')
    setPage(1)
  }

  const totalPages = Math.ceil(total / PAGE_SIZE) || 1
  const hasActiveFilters =
    statusFilter !== 'ALL' ||
    severityFilter !== 'ALL' ||
    eventFilter !== 'ALL' ||
    vehicleFilter ||
    rangeFilter !== 'all' ||
    Boolean(searchInput.trim())

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-lg font-semibold text-ink-primary tracking-tight">
              Alert Management
            </h1>
            <span className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-card border border-edge text-ink-secondary tabular-nums">
              {statusCounts.New} New · {statusCounts.Acknowledged} Ack · {statusCounts.Resolved} Resolved
            </span>
          </div>
          <p className="text-xs text-ink-secondary mt-0.5">
            Search, triage, acknowledge, and resolve persistent geofence, deviation, and signal alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-ink-secondary">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isConnected ? 'bg-status-active' : 'bg-status-critical'
              }`}
            />
            <span className="font-mono text-[11px]">{isConnected ? 'Connected' : 'Reconnecting'}</span>
          </div>

          {canManageOperations ? (
            statusCounts.New > 0 && (
              <button onClick={handleAcknowledgeAll} className="btn-secondary">
                <CheckCheck size={13} />
                <span>Acknowledge All ({statusCounts.New})</span>
              </button>
            )
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-inset border border-edge text-[11px] text-ink-muted">
              <Lock size={12} />
              <span>Read-only role</span>
            </span>
          )}

          <button onClick={loadAlerts} className="btn-secondary">
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <div className="card p-3.5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
          <div className="lg:col-span-3">
            <label className="label">Search</label>
            <div className="relative">
              <Search
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
              />
              <input
                type="text"
                className="input pl-8"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Vehicle, zone, message..."
              />
            </div>
          </div>

          <div className="lg:col-span-2">
            <label className="label">Status</label>
            <select
              className="input"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
            >
              {STATUS_OPTS.map((s) => (
                <option key={s} value={s}>{s === 'ALL' ? 'All Statuses' : s}</option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="label">Severity</label>
            <select
              className="input capitalize"
              value={severityFilter}
              onChange={(e) => {
                setSeverityFilter(e.target.value)
                setPage(1)
              }}
            >
              {SEVERITY_OPTS.map((s) => (
                <option key={s} value={s}>{s === 'ALL' ? 'All Severities' : s}</option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="label">Event Type</label>
            <select
              className="input"
              value={eventFilter}
              onChange={(e) => {
                setEventFilter(e.target.value)
                setPage(1)
              }}
            >
              {EVENT_OPTS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="label">Vehicle</label>
            <select
              className="input"
              value={vehicleFilter}
              onChange={(e) => {
                setVehicleFilter(e.target.value)
                setPage(1)
              }}
            >
              <option value="">All Vehicles ({vehicles.length})</option>
              {vehicles.map((v) => (
                <option key={v._id || v.id} value={v._id || v.id}>
                  {v.name} ({v.vehicleId})
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-1">
            <label className="label">Range</label>
            <select
              className="input"
              value={rangeFilter}
              onChange={(e) => {
                setRangeFilter(e.target.value)
                setPage(1)
              }}
            >
              <option value="all">All</option>
              <option value="today">Today</option>
              <option value="7d">7D</option>
              <option value="30d">30D</option>
            </select>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-between pt-2 border-t border-edge text-[11px]">
            <span className="text-ink-muted font-mono">
              Filtered results: {total}
            </span>
            <button
              onClick={resetFilters}
              className="text-brand hover:underline font-medium"
            >
              Reset filters
            </button>
          </div>
        )}
      </div>

      {loading && alerts.length === 0 ? (
        <SkeletonTable rows={6} />
      ) : error ? (
        <div className="card border-status-critical/40 bg-status-critical/10 text-ink-primary text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AlertTriangle size={16} className="text-status-critical-text shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={loadAlerts} className="btn-secondary text-xs">Retry</button>
        </div>
      ) : alerts.length === 0 ? (
        <div className="card py-14 text-center">
          <Bell size={28} className="text-ink-muted mx-auto mb-2" />
          <p className="text-sm font-medium text-ink-primary">No Alerts Found</p>
          <p className="text-xs text-ink-secondary mt-1">
            {hasActiveFilters
              ? 'Try clearing search or filter criteria to inspect older alerts.'
              : 'Alerts are generated automatically on geofence crossings, route deviations, and signal drops.'}
          </p>
        </div>
      ) : (
        <div className="card p-0 overflow-hidden">
          {/* Mobile Card Layout (< md) */}
          <div className="md:hidden divide-y divide-edge">
            {alerts.map((al) => {
              const busy = updatingId === al._id
              const isFresh = highlightedId === al._id
              return (
                <div
                  key={al._id}
                  className={`p-3.5 space-y-2.5 ${isFresh ? 'bg-brand-soft/35' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <SeverityBadge severity={al.severity} />
                        <WorkflowStatusBadge status={al.status} />
                      </div>
                      <div className="mt-1.5 text-xs font-semibold text-ink-primary">
                        <EventTypeLabel type={al.eventType} />
                      </div>
                      <div className="text-[11px] text-ink-secondary mt-0.5">
                        {al.vehicleName} · {al.geofenceName || 'Corridor'}
                      </div>
                    </div>
                    <span className="text-[11px] font-mono text-ink-muted shrink-0">
                      {formatDistanceToNow(al.timestamp)}
                    </span>
                  </div>
                  {al.description && (
                    <p className="text-[11px] text-ink-muted line-clamp-2">{al.description}</p>
                  )}
                  {canManageOperations && al.status !== 'Resolved' && (
                    <div className="flex items-center gap-2 pt-1">
                      {al.status === 'New' && (
                        <button
                          onClick={() => handleAcknowledge(al._id)}
                          disabled={busy}
                          className="btn-secondary text-[11px] py-1 px-2.5 flex-1"
                        >
                          <Check size={12} />
                          <span>Acknowledge</span>
                        </button>
                      )}
                      <button
                        onClick={() => handleResolve(al._id)}
                        disabled={busy}
                        className="btn-primary text-[11px] py-1 px-2.5 flex-1"
                      >
                        <CheckCircle2 size={12} />
                        <span>Resolve</span>
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {/* Desktop / Tablet Table (>= md) — calibrated to fit 1280px with sidebar open */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-edge bg-table-head text-[10px] uppercase tracking-wider text-ink-secondary font-semibold">
                  <th className="py-2.5 px-3">Vehicle</th>
                  <th className="py-2.5 px-3">Event</th>
                  <th className="py-2.5 px-3">Severity</th>
                  <th className="py-2.5 px-3">Location / Detail</th>
                  <th className="py-2.5 px-3">Time</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Workflow</th>
                </tr>
              </thead>
              <tbody>
                <AnimatePresence initial={false}>
                  {alerts.map((al) => {
                    const busy = updatingId === al._id
                    const isFresh = highlightedId === al._id
                    return (
                      <motion.tr
                        key={al._id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.16 }}
                        className={`table-row ${isFresh ? 'bg-brand-soft/40' : ''}`}
                      >
                        <td className="py-2.5 px-3">
                          {al.vehicleId ? (
                            <Link
                              to={`/vehicles/${al.vehicleId}`}
                              className="font-medium text-ink-primary hover:text-brand block whitespace-nowrap"
                            >
                              {al.vehicleName}
                            </Link>
                          ) : (
                            <span className="font-medium text-ink-primary block whitespace-nowrap">{al.vehicleName}</span>
                          )}
                          <span className="text-[11px] font-mono text-ink-muted">
                            {al.vehicleCode || (al.vehicleId ? String(al.vehicleId).slice(0, 8) : '—')}
                          </span>
                        </td>

                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <EventTypeLabel type={al.eventType} />
                        </td>

                        <td className="py-2.5 px-3">
                          <SeverityBadge severity={al.severity} />
                        </td>

                        <td className="py-2.5 px-3 max-w-[230px]">
                          <div className="text-ink-primary truncate font-medium">
                            {al.geofenceName || 'Corridor'}
                          </div>
                          <div
                            className="text-[11px] text-ink-muted truncate mt-0.5"
                            title={al.description}
                          >
                            {al.description ||
                              (al.location?.latitude != null
                                ? `${al.location.latitude.toFixed(4)}, ${al.location.longitude.toFixed(4)}`
                                : '—')}
                          </div>
                        </td>

                        <td
                          className="py-2.5 px-3 text-ink-muted font-mono text-[11px] whitespace-nowrap"
                          title={formatDateTime(al.timestamp)}
                        >
                          <div>{formatDistanceToNow(al.timestamp)}</div>
                          {al.resolvedAt && (
                            <div className="text-[10px] text-ink-muted">
                              Closed {formatDistanceToNow(al.resolvedAt)}
                            </div>
                          )}
                        </td>

                        <td className="py-2.5 px-3">
                          <WorkflowStatusBadge status={al.status} />
                        </td>

                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          {canManageOperations ? (
                            <div className="flex items-center justify-end gap-1.5">
                              {al.status === 'New' && (
                                <button
                                  onClick={() => handleAcknowledge(al._id)}
                                  disabled={busy}
                                  className="btn-secondary text-[11px] py-1 px-2"
                                  title="Acknowledge alert"
                                >
                                  <Check size={12} />
                                  <span>Ack</span>
                                </button>
                              )}
                              {al.status !== 'Resolved' && (
                                <button
                                  onClick={() => handleResolve(al._id)}
                                  disabled={busy}
                                  className="btn-primary text-[11px] py-1 px-2"
                                  title="Resolve alert"
                                >
                                  <CheckCircle2 size={12} />
                                  <span>Resolve</span>
                                </button>
                              )}
                              {al.status === 'Resolved' && (
                                <span className="text-[11px] text-ink-muted font-mono">Closed</span>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-ink-muted">View only</span>
                          )}
                        </td>
                      </motion.tr>
                    )
                  })}
                </AnimatePresence>
              </tbody>
            </table>
          </div>

          {total > PAGE_SIZE && (
            <div className="px-4 py-3 border-t border-edge bg-table-head flex items-center justify-between text-xs text-ink-secondary">
              <span className="font-mono">
                {((page - 1) * PAGE_SIZE) + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}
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
