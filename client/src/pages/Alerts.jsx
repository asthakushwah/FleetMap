/**
 * Alerts.jsx — Geofence event history with filters.
 *
 * Displays all ENTER/EXIT events stored in MongoDB. Updates in real time
 * when new events arrive via Socket.IO.
 */
import React, { useState, useEffect, useCallback } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Bell, ArrowUpRight, ArrowDownRight, Filter,
  RefreshCw, AlertTriangle, ExternalLink,
} from 'lucide-react'
import { eventService } from '../services/eventService'
import { vehicleService } from '../services/vehicleService'
import { geofenceService } from '../services/geofenceService'
import { useSocket } from '../context/SocketContext'
import { formatDateTime, formatDistanceToNow } from '../utils/time'

const EVENT_TYPE_OPTS = ['ALL', 'ENTER', 'EXIT']

export default function Alerts() {
  const [searchParams] = useSearchParams()
  const { socket } = useSocket()

  const [events, setEvents] = useState([])
  const [vehicles, setVehicles] = useState([])
  const [geofences, setGeofences] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  // Filters
  const [typeFilter, setTypeFilter] = useState('ALL')
  const [vehicleFilter, setVehicleFilter] = useState(searchParams.get('vehicleId') || '')
  const [geofenceFilter, setGeofenceFilter] = useState('')
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const PAGE_SIZE = 20

  const loadEvents = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const params = {
        limit: PAGE_SIZE,
        page,
      }
      if (typeFilter !== 'ALL') params.eventType = typeFilter
      if (vehicleFilter) params.vehicleId = vehicleFilter
      if (geofenceFilter) params.geofenceId = geofenceFilter

      const res = await eventService.getAll(params)
      setEvents(res.data.data || [])
      setTotal(res.data.total || 0)
    } catch (err) {
      setError('Failed to load events')
    } finally {
      setLoading(false)
    }
  }, [typeFilter, vehicleFilter, geofenceFilter, page])

  useEffect(() => {
    loadEvents()
    vehicleService.getAll().then((r) => setVehicles(r.data.data || [])).catch(() => {})
    geofenceService.getAll().then((r) => setGeofences(r.data.data || [])).catch(() => {})
  }, [loadEvents])

  // Live events prepended to the top
  useEffect(() => {
    function onNewEvent(event) {
      setEvents((prev) => [event, ...prev.slice(0, PAGE_SIZE - 1)])
      setTotal((t) => t + 1)
    }
    socket.on('geofence:enter', onNewEvent)
    socket.on('geofence:exit', onNewEvent)
    return () => {
      socket.off('geofence:enter', onNewEvent)
      socket.off('geofence:exit', onNewEvent)
    }
  }, [socket])

  function resetFilters() {
    setTypeFilter('ALL')
    setVehicleFilter('')
    setGeofenceFilter('')
    setPage(1)
  }

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-white">Alerts & Events</h2>
          <p className="text-sm text-slate-400 mt-0.5">{total} total geofence events</p>
        </div>
        <button onClick={loadEvents} className="btn-secondary">
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="card p-4">
        <div className="flex items-center gap-2 mb-3">
          <Filter size={13} className="text-slate-500" />
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Filters</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Type filter */}
          <div>
            <label className="label">Event Type</label>
            <div className="flex gap-1.5">
              {EVENT_TYPE_OPTS.map((t) => (
                <button
                  key={t}
                  onClick={() => { setTypeFilter(t); setPage(1) }}
                  className={`flex-1 text-xs py-1.5 rounded-lg border font-medium transition-colors ${
                    typeFilter === t
                      ? 'bg-navy-700 border-navy-600 text-white'
                      : 'bg-surface-2 border-border text-slate-400 hover:text-white'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Vehicle filter */}
          <div>
            <label className="label">Vehicle</label>
            <select
              className="input"
              value={vehicleFilter}
              onChange={(e) => { setVehicleFilter(e.target.value); setPage(1) }}
            >
              <option value="">All Vehicles</option>
              {vehicles.map((v) => (
                <option key={v._id} value={v._id}>{v.name}</option>
              ))}
            </select>
          </div>

          {/* Geofence filter */}
          <div>
            <label className="label">Geofence</label>
            <select
              className="input"
              value={geofenceFilter}
              onChange={(e) => { setGeofenceFilter(e.target.value); setPage(1) }}
            >
              <option value="">All Geofences</option>
              {geofences.map((g) => (
                <option key={g._id} value={g._id}>{g.name}</option>
              ))}
            </select>
          </div>
        </div>
        {(typeFilter !== 'ALL' || vehicleFilter || geofenceFilter) && (
          <button onClick={resetFilters} className="mt-3 text-xs text-slate-500 hover:text-slate-300">
            Clear filters
          </button>
        )}
      </div>

      {/* Events list */}
      {loading ? (
        <div className="flex items-center justify-center h-40">
          <RefreshCw size={18} className="animate-spin text-slate-500" />
        </div>
      ) : error ? (
        <div className="bg-red-900/20 border border-red-800/40 rounded-xl p-4 flex items-center gap-3">
          <AlertTriangle size={16} className="text-red-400" />
          <p className="text-sm text-red-300">{error}</p>
        </div>
      ) : events.length === 0 ? (
        <div className="card py-16 text-center">
          <Bell size={36} className="text-slate-600 mx-auto mb-3" />
          <p className="text-slate-400 font-medium">No events found</p>
          <p className="text-sm text-slate-500 mt-1">
            Events are recorded when vehicles enter or exit geofences.
          </p>
        </div>
      ) : (
        <div className="card p-0 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Type</th>
                <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Vehicle</th>
                <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider hidden md:table-cell">Geofence</th>
                <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider hidden lg:table-cell">Distance</th>
                <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Time</th>
                <th className="py-3 px-4" />
              </tr>
            </thead>
            <tbody>
              {events.map((ev) => (
                <tr key={ev._id} className="table-row">
                  <td className="py-3 px-4">
                    <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${
                      ev.eventType === 'ENTER'
                        ? 'bg-emerald-900/30 text-emerald-400'
                        : 'bg-red-900/30 text-red-400'
                    }`}>
                      {ev.eventType === 'ENTER' ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}
                      {ev.eventType}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <Link to={`/vehicles/${ev.vehicleId}`} className="text-white hover:text-navy-300 font-medium">
                      {ev.vehicleName}
                    </Link>
                  </td>
                  <td className="py-3 px-4 text-slate-400 hidden md:table-cell">{ev.geofenceName}</td>
                  <td className="py-3 px-4 text-slate-400 font-mono text-xs hidden lg:table-cell">
                    {ev.distanceFromCenter != null ? `${Math.round(ev.distanceFromCenter)}m` : '—'}
                  </td>
                  <td className="py-3 px-4 text-slate-500 text-xs">
                    <span title={formatDateTime(ev.timestamp)}>{formatDistanceToNow(ev.timestamp)}</span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <Link to={`/vehicles/${ev.vehicleId}`} className="text-slate-500 hover:text-navy-400">
                      <ExternalLink size={13} />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Pagination */}
          {total > PAGE_SIZE && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-border">
              <span className="text-xs text-slate-500">
                Showing {((page - 1) * PAGE_SIZE) + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="btn-secondary text-xs py-1 px-3 disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  onClick={() => setPage((p) => p + 1)}
                  disabled={page * PAGE_SIZE >= total}
                  className="btn-secondary text-xs py-1 px-3 disabled:opacity-40"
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
