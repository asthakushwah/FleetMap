/**
 * Vehicles.jsx — Fleet vehicle list with search and status filters.
 */
import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, Truck, ArrowUpRight, RefreshCw, AlertTriangle } from 'lucide-react'
import { useVehicles } from '../context/VehicleContext'
import StatusBadge from '../components/StatusBadge'
import { formatDistanceToNow } from '../utils/time'

const STATUS_FILTERS = ['all', 'active', 'idle', 'offline']

export default function Vehicles() {
  const { vehicles, loading, error, refetch } = useVehicles()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  const filtered = vehicles.filter((v) => {
    const matchesSearch =
      v.name.toLowerCase().includes(search.toLowerCase()) ||
      v.registrationNumber?.toLowerCase().includes(search.toLowerCase()) ||
      v.vehicleId?.toLowerCase().includes(search.toLowerCase())
    const matchesStatus = statusFilter === 'all' || v.status === statusFilter
    return matchesSearch && matchesStatus
  })

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="flex items-center gap-3 text-slate-400">
          <RefreshCw size={18} className="animate-spin" />
          <span className="text-sm">Loading vehicles…</span>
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
            <p className="text-sm font-semibold text-red-300">Could not load vehicles</p>
            <button onClick={refetch} className="btn-secondary mt-3 text-xs">
              <RefreshCw size={13} /> Retry
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-white">Fleet Vehicles</h2>
          <p className="text-sm text-slate-400 mt-0.5">{vehicles.length} vehicles registered</p>
        </div>
        <button onClick={refetch} className="btn-secondary">
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            id="vehicle-search"
            type="text"
            placeholder="Search by name, ID, or registration…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input pl-9"
          />
        </div>
        <div className="flex gap-2">
          {STATUS_FILTERS.map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors capitalize ${
                statusFilter === s
                  ? 'bg-navy-700 border-navy-600 text-white'
                  : 'bg-surface border-border text-slate-400 hover:text-white hover:bg-surface-2'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="card py-16 text-center">
          <Truck size={32} className="text-slate-600 mx-auto mb-3" />
          <p className="text-slate-400 font-medium">No vehicles found</p>
          <p className="text-sm text-slate-500 mt-1">Try adjusting your search or filters</p>
        </div>
      ) : (
        <div className="card p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Vehicle</th>
                  <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                  <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider hidden md:table-cell">Type</th>
                  <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider hidden lg:table-cell">Speed</th>
                  <th className="text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider hidden lg:table-cell">Last Update</th>
                  <th className="py-3 px-4" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((vehicle) => (
                  <tr key={vehicle._id} className="table-row">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-navy-800 border border-navy-700 flex items-center justify-center shrink-0">
                          <Truck size={13} className="text-navy-400" />
                        </div>
                        <div>
                          <p className="font-medium text-white">{vehicle.name}</p>
                          <p className="text-xs text-slate-500">{vehicle.registrationNumber}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={vehicle.status} />
                    </td>
                    <td className="py-3 px-4 text-slate-400 hidden md:table-cell capitalize">
                      {vehicle.vehicleType || '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-300 hidden lg:table-cell font-mono text-xs">
                      {vehicle.speed != null ? `${vehicle.speed.toFixed(1)} km/h` : '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-500 text-xs hidden lg:table-cell">
                      {vehicle.lastUpdate ? formatDistanceToNow(vehicle.lastUpdate) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Link
                        to={`/vehicles/${vehicle._id}`}
                        className="inline-flex items-center gap-1 text-xs text-navy-400 hover:text-navy-300"
                      >
                        Details <ArrowUpRight size={12} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
