/**
 * Dashboard.jsx
 *
 * Fleet overview backed by real application data from /api/dashboard/stats.
 * Shows counts, recent events, and a live vehicle activity table.
 */
import React, { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import {
  Truck, Shield, Bell, TrendingUp,
  ArrowUpRight, ArrowDownRight, Activity,
  RefreshCw, Map, AlertTriangle, Clock,
} from 'lucide-react'
import { dashboardService } from '../services/dashboardService'
import { useSocket } from '../context/SocketContext'
import StatusBadge from '../components/StatusBadge'
import { formatDistanceToNow } from '../utils/time'

function StatCard({ icon: Icon, label, value, sub, color = 'blue' }) {
  const colors = {
    blue:   'bg-navy-900/50 text-navy-400 border-navy-700/40',
    green:  'bg-emerald-900/20 text-emerald-400 border-emerald-800/30',
    amber:  'bg-amber-900/20 text-amber-400 border-amber-800/30',
    slate:  'bg-slate-800/40 text-slate-400 border-slate-700/30',
    red:    'bg-red-900/20 text-red-400 border-red-800/30',
  }
  return (
    <div className="stat-card">
      <div className="flex items-center justify-between mb-3">
        <div className={`w-9 h-9 rounded-lg border flex items-center justify-center ${colors[color]}`}>
          <Icon size={16} />
        </div>
      </div>
      <p className="text-3xl font-bold text-white">{value ?? '—'}</p>
      <p className="text-sm text-slate-400 mt-0.5">{label}</p>
      {sub && <p className="text-xs text-slate-500 mt-1">{sub}</p>}
    </div>
  )
}

function EventRow({ event }) {
  const isEnter = event.eventType === 'ENTER'
  return (
    <div className="flex items-center gap-3 py-2.5 border-b border-border last:border-0">
      <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
        isEnter ? 'bg-emerald-900/30 text-emerald-400' : 'bg-red-900/30 text-red-400'
      }`}>
        {isEnter ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm text-white font-medium truncate">{event.vehicleName}</p>
        <p className="text-xs text-slate-400 truncate">
          {isEnter ? 'Entered' : 'Exited'} {event.geofenceName}
        </p>
      </div>
      <p className="text-xs text-slate-500 shrink-0">
        {formatDistanceToNow(event.timestamp)}
      </p>
    </div>
  )
}

export default function Dashboard() {
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const { socket, isConnected } = useSocket()

  const loadStats = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const res = await dashboardService.getStats()
      setStats(res.data.data)
    } catch (err) {
      setError('Failed to load dashboard data. Is the backend running?')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadStats()
  }, [loadStats])

  // Refresh stats whenever a new geofence event fires
  useEffect(() => {
    const refresh = () => loadStats()
    socket.on('geofence:enter', refresh)
    socket.on('geofence:exit', refresh)
    return () => {
      socket.off('geofence:enter', refresh)
      socket.off('geofence:exit', refresh)
    }
  }, [socket, loadStats])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="flex items-center gap-3 text-slate-400">
          <RefreshCw size={18} className="animate-spin" />
          <span className="text-sm">Loading dashboard…</span>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="p-6">
        <div className="bg-red-900/20 border border-red-800/40 rounded-xl p-5 flex items-start gap-3">
          <AlertTriangle size={18} className="text-red-400 mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-semibold text-red-300">Backend Unavailable</p>
            <p className="text-sm text-red-400/70 mt-1">{error}</p>
            <button onClick={loadStats} className="btn-secondary mt-3 text-xs">
              <RefreshCw size={13} /> Retry
            </button>
          </div>
        </div>
      </div>
    )
  }

  const v = stats?.vehicles || {}
  const geo = stats?.geofences || {}
  const ev = stats?.events || {}

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-white">Fleet Overview</h2>
          <p className="text-sm text-slate-400 mt-0.5">
            {isConnected ? 'Live data · updates in real time' : 'Offline · last known data'}
          </p>
        </div>
        <button onClick={loadStats} className="btn-secondary">
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={Truck}    label="Total Vehicles"     value={v.total}   color="blue" />
        <StatCard icon={Activity} label="Active"             value={v.active}  color="green" />
        <StatCard icon={Clock}    label="Idle"               value={v.idle}    color="amber" />
        <StatCard icon={Truck}    label="Offline"            value={v.offline} color="slate" />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={Shield}         label="Geofences"       value={geo.total}   color="blue"  sub={`${geo.enabled} enabled`} />
        <StatCard icon={ArrowUpRight}   label="Vehicles Inside" value={geo.vehiclesInside} color="green" />
        <StatCard icon={Bell}           label="Events Today"    value={ev.today}    color="amber" />
        <StatCard icon={AlertTriangle}  label="Deviations Today" value={stats?.deviations?.today ?? 0} color="red" />
      </div>

      {/* Bottom section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Recent events */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Bell size={14} className="text-slate-400" />
              Recent Geofence Events
            </h3>
            <Link to="/alerts" className="text-xs text-navy-400 hover:text-navy-300">
              View all →
            </Link>
          </div>
          {stats?.recentEvents?.length > 0 ? (
            <div>
              {stats.recentEvents.map((ev) => (
                <EventRow key={ev._id} event={ev} />
              ))}
            </div>
          ) : (
            <div className="py-8 text-center">
              <Bell size={24} className="text-slate-600 mx-auto mb-2" />
              <p className="text-sm text-slate-500">No events yet</p>
              <p className="text-xs text-slate-600 mt-1">Events appear as vehicles cross geofences</p>
            </div>
          )}
        </div>

        {/* Vehicle activity */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <TrendingUp size={14} className="text-slate-400" />
              Vehicle Activity
            </h3>
            <Link to="/vehicles" className="text-xs text-navy-400 hover:text-navy-300">
              View fleet →
            </Link>
          </div>
          {stats?.vehicleActivity?.length > 0 ? (
            <div className="space-y-2">
              {stats.vehicleActivity.slice(0, 8).map((v) => (
                <Link
                  key={v._id}
                  to={`/vehicles/${v._id}`}
                  className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-surface-2 transition-colors"
                >
                  <div className="w-8 h-8 rounded-lg bg-navy-800 border border-navy-700 flex items-center justify-center shrink-0">
                    <Truck size={13} className="text-navy-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-white font-medium truncate">{v.name}</p>
                    <p className="text-xs text-slate-500 truncate">{v.registrationNumber}</p>
                  </div>
                  <StatusBadge status={v.status} />
                </Link>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center">
              <Truck size={24} className="text-slate-600 mx-auto mb-2" />
              <p className="text-sm text-slate-500">No vehicles found</p>
            </div>
          )}
        </div>
      </div>

      {/* Quick link to map */}
      <Link
        to="/map"
        className="flex items-center justify-between p-4 bg-navy-900/30 border border-navy-700/40 rounded-xl hover:bg-navy-900/50 transition-colors group"
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-navy-700/50 rounded-lg flex items-center justify-center">
            <Map size={16} className="text-navy-300" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Open Live Map</p>
            <p className="text-xs text-slate-400">Track all vehicles in real time</p>
          </div>
        </div>
        <ArrowUpRight size={16} className="text-slate-500 group-hover:text-navy-400 transition-colors" />
      </Link>
    </div>
  )
}
