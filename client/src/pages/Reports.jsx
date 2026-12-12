/**
 * Reports.jsx — Enterprise Fleet Analytics & Operations Reporting.
 *
 * Provides vehicle utilization metrics, distance calculations, geofence activity,
 * active vs. idle analysis, and direct CSV data exports.
 */
import React, { useState, useEffect } from 'react'
import {
  BarChart3,
  Download,
  Calendar,
  Truck,
  Shield,
  Clock,
  TrendingUp,
  Activity,
  RefreshCw,
  AlertTriangle,
  ArrowUpRight,
  ExternalLink,
} from 'lucide-react'
import { reportService } from '../services/reportService'
import StatusBadge from '../components/StatusBadge'

export default function Reports() {
  const [range, setRange] = useState('7d')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const loadData = async (selectedRange) => {
    try {
      setLoading(true)
      setError(null)
      const res = await reportService.getSummary(selectedRange)
      setData(res.data.data)
    } catch (err) {
      setError('Failed to load fleet reports. Please ensure backend is running.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData(range)
  }, [range])

  const handleExport = () => {
    window.open(reportService.getExportUrl(range), '_blank')
  }

  const summary = data?.summary || {}
  const vehicleReports = data?.vehicleReports || []
  const geofenceStats = data?.geofenceStats || []

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
              Fleet Reports & Analytics
            </h1>
            <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-sky-100 text-sky-800">
              Operational Ledger
            </span>
          </div>
          <p className="text-xs md:text-sm text-slate-500 mt-1">
            Historical vehicle utilization, distance estimations, and geofence operational metrics.
          </p>
        </div>

        {/* Date Filter & Export Controls */}
        <div className="flex items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 shadow-subtle text-xs">
            {[
              { id: 'today', label: 'Today' },
              { id: '7d', label: 'Last 7 Days' },
              { id: '30d', label: 'Last 30 Days' },
            ].map((btn) => (
              <button
                key={btn.id}
                onClick={() => setRange(btn.id)}
                className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                  range === btn.id
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <button
            onClick={handleExport}
            className="btn-primary"
            title="Download CSV report"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>

          <button
            onClick={() => loadData(range)}
            disabled={loading}
            className="p-2 rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            title="Refresh analytics"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {loading && !data ? (
        <div className="flex flex-col items-center justify-center h-64 space-y-3">
          <RefreshCw size={24} className="animate-spin text-sky-600" />
          <p className="text-xs text-slate-500 font-medium">Aggregating fleet telemetry logs...</p>
        </div>
      ) : error ? (
        <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-3">
          <AlertTriangle size={18} className="text-rose-600 shrink-0" />
          <span className="text-xs font-medium">{error}</span>
        </div>
      ) : (
        <>
          {/* Top KPI Metric Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="card">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-medium uppercase tracking-wider">Fleet Utilization</span>
                <TrendingUp size={16} className="text-sky-600" />
              </div>
              <div className="text-2xl font-bold text-slate-900">
                {summary.utilizationRate ?? 0}%
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                {summary.activeVehicles ?? 0} active out of {summary.totalVehicles ?? 0} total units
              </p>
            </div>

            <div className="card">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-medium uppercase tracking-wider">Total Est. Distance</span>
                <Truck size={16} className="text-emerald-600" />
              </div>
              <div className="text-2xl font-bold text-slate-900">
                {summary.totalDistanceKm ?? 0} <span className="text-sm font-normal text-slate-500">km</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Calculated across all tracked routes
              </p>
            </div>

            <div className="card">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-medium uppercase tracking-wider">Geofence Crossings</span>
                <Shield size={16} className="text-amber-600" />
              </div>
              <div className="text-2xl font-bold text-slate-900">
                {summary.totalEventsCount ?? 0}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Verified ENTER and EXIT events
              </p>
            </div>

            <div className="card">
              <div className="flex items-center justify-between text-slate-500 mb-2">
                <span className="text-xs font-medium uppercase tracking-wider">Route Deviations</span>
                <Activity size={16} className="text-rose-600" />
              </div>
              <div className="text-2xl font-bold text-slate-900">
                {summary.totalDeviationsCount ?? 0}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Out-of-corridor alert incidents
              </p>
            </div>
          </div>

          {/* Vehicle Performance Breakdown Table */}
          <div className="card p-0 overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Vehicle Utilization & Distance Ledger</h2>
                <p className="text-xs text-slate-500 mt-0.5">Performance breakdown by vehicle unit for selected timeframe</p>
              </div>
              <span className="text-xs font-mono text-slate-500">
                {vehicleReports.length} Units Tracked
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
                    <th className="py-3 px-4">Vehicle</th>
                    <th className="py-3 px-4">Registration</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Current Speed</th>
                    <th className="py-3 px-4">Est. Distance</th>
                    <th className="py-3 px-4">Active / Idle Time</th>
                    <th className="py-3 px-4 text-center">Geofence Events</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {vehicleReports.map((v) => (
                    <tr key={v.id} className="table-row">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{v.name}</div>
                        <div className="text-[11px] font-mono text-slate-500">{v.vehicleId}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600">
                        {v.registrationNumber}
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge status={v.status} />
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700">
                        {v.currentSpeed ? `${Math.round(v.currentSpeed)} km/h` : '0 km/h'}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                        {v.distanceKm} km
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div className="w-20 bg-slate-100 rounded-full h-2 overflow-hidden flex">
                            <div
                              className="bg-emerald-500 h-full"
                              style={{ width: `${(v.activeHours / (v.activeHours + v.idleHours || 1)) * 100}%` }}
                              title={`Active: ${v.activeHours}h`}
                            />
                            <div
                              className="bg-amber-400 h-full"
                              style={{ width: `${(v.idleHours / (v.activeHours + v.idleHours || 1)) * 100}%` }}
                              title={`Idle: ${v.idleHours}h`}
                            />
                          </div>
                          <span className="text-[11px] text-slate-500 font-mono">
                            {v.activeHours}h / {v.idleHours}h
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-center font-mono text-slate-700 font-medium">
                        {v.geofenceEventsCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Geofence Activity Summary */}
          <div className="card p-0 overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Geofence Boundary Activity</h2>
                <p className="text-xs text-slate-500 mt-0.5">Entry and exit crossings detected per perimeter zone</p>
              </div>
            </div>

            <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
              {geofenceStats.map((gf) => (
                <div key={gf.id} className="p-3.5 rounded-lg border border-slate-200 bg-white">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-semibold text-xs text-slate-900">{gf.name}</span>
                    <span className="text-[11px] font-mono text-slate-500">{gf.radius}m radius</span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-600 mt-3 pt-2 border-t border-slate-100">
                    <div className="flex items-center gap-1.5 text-emerald-700 font-medium">
                      <span>{gf.enters} Enters</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-rose-700 font-medium">
                      <span>{gf.exits} Exits</span>
                    </div>
                    <div className="font-semibold text-slate-900">
                      {gf.totalEvents} Total
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
