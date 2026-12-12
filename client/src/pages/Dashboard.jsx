/**
 * Dashboard.jsx — Midnight Cockpit Operations Command Center & Recharts Analytics.
 *
 * All KPI metrics and time-series data come directly from Supabase PostgreSQL
 * via `/api/dashboard/stats` and `/api/dashboard/analytics` plus live SSE events.
 */
import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Truck,
  Activity,
  WifiOff,
  Shield,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  MapPin,
  ChevronRight,
  Navigation,
  Check,
  Filter,
  BarChart3,
  History,
  TrendingUp,
  TrendingDown,
  Clock,
} from 'lucide-react'
import { MapContainer, TileLayer, Polygon, Marker, Popup, Tooltip as LeafletTooltip } from 'react-leaflet'
import L from 'leaflet'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  ComposedChart,
  Bar,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
} from 'recharts'
import { dashboardService } from '../services/dashboardService'
import { geofenceService } from '../services/geofenceService'
import { alertService } from '../services/alertService'
import { useEventStream } from '../context/EventStreamContext'
import { useVehicles } from '../context/VehicleContext'
import { useAuth } from '../context/AuthContext'
import { useNotifications } from '../context/NotificationContext'
import StatusBadge from '../components/StatusBadge'
import {
  AnimatedNumber,
  StaggerGrid,
  StaggerCard,
  SkeletonCard,
  SkeletonTable,
} from '../components/MotionPrimitives'
import { formatDistanceToNow, formatDateTime } from '../utils/time'
import { THEME_COLORS } from '../utils/themeTokens'

const BHOPAL_CENTER = [23.2599, 77.4126]

function LiveClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  const dateStr = now.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
  const timeStr = now.toLocaleTimeString('en-US', { hour12: false })
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-ink-secondary tabular-nums">
      <Clock size={12} className="text-brand" />
      <span>{dateStr}</span>
      <span className="text-ink-muted">·</span>
      <span className="text-ink-primary font-medium">{timeStr}</span>
    </span>
  )
}

function createPreviewMarker(status) {
  const color =
    status === 'active'
      ? THEME_COLORS.active
      : status === 'idle'
        ? THEME_COLORS.warning
        : THEME_COLORS.offline
  return L.divIcon({
    className: 'fleetmap-preview-pin',
    html: `<div style="width:12px;height:12px;border-radius:50%;background:${color};border:2px solid #080D16;box-shadow:0 1px 4px rgba(0,0,0,0.6);"></div>`,
    iconSize: [12, 12],
    iconAnchor: [6, 6],
  })
}

function CockpitChartTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null
  return (
    <div className="bg-card border border-edge-strong rounded-lg px-3 py-2 shadow-popover text-[11px] space-y-1">
      <div className="font-semibold text-ink-primary border-b border-edge pb-1">{label}</div>
      {payload.map((item) => (
        <div key={item.dataKey} className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-ink-secondary">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: item.color }}
            />
            {item.name}
          </span>
          <span className="font-mono font-semibold text-ink-primary tabular-nums">
            {item.value}
            {item.unit || ''}
          </span>
        </div>
      ))}
    </div>
  )
}

function StatusDonutRecharts({ active, idle, offline, total }) {
  const chartData = useMemo(
    () => [
      { name: 'Active', value: active, color: THEME_COLORS.active },
      { name: 'Idle', value: idle, color: THEME_COLORS.warning },
      { name: 'Offline', value: offline, color: THEME_COLORS.offline },
    ],
    [active, idle, offline]
  )

  const hasData = total > 0

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4">
      <div className="relative w-32 h-32 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={hasData ? chartData : [{ name: 'Empty', value: 1, color: THEME_COLORS.borderEdge }]}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={38}
              outerRadius={54}
              paddingAngle={hasData ? 3 : 0}
              stroke="none"
              isAnimationActive={false}
            >
              {(hasData ? chartData : [{ color: THEME_COLORS.borderEdge }]).map((entry, idx) => (
                <Cell key={`cell-${idx}`} fill={entry.color} />
              ))}
            </Pie>
            {hasData && <RechartsTooltip content={<CockpitChartTooltip />} />}
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-bold font-mono text-ink-primary tabular-nums">{total}</span>
          <span className="text-[10px] uppercase tracking-wider text-ink-muted">Units</span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2">
        {chartData.map((seg) => {
          const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0
          return (
            <div key={seg.name} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: seg.color }} />
                  <span className="text-ink-secondary">{seg.name}</span>
                </div>
                <div className="font-mono tabular-nums text-ink-primary">
                  {seg.value} <span className="text-ink-muted text-[11px]">({pct}%)</span>
                </div>
              </div>
              <div className="h-1 w-full rounded-full bg-inset overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${pct}%`, backgroundColor: seg.color }}
                />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default function Dashboard() {
  const [data, setData] = useState(null)
  const [analytics, setAnalytics] = useState(null)
  const [geofences, setGeofences] = useState([])
  const [loading, setLoading] = useState(true)
  const [analyticsLoading, setAnalyticsLoading] = useState(true)
  const [error, setError] = useState(null)
  const [lastSyncedAt, setLastSyncedAt] = useState(null)

  const [statusFilter, setStatusFilter] = useState('all')
  const [rangeFilter, setRangeFilter] = useState('today')
  const [eventTypeFilter, setEventTypeFilter] = useState('ALL')
  const [analyticsRange, setAnalyticsRange] = useState('7d')
  const [feedTab, setFeedTab] = useState('alerts')

  const navigate = useNavigate()
  const { subscribe, isConnected } = useEventStream()
  const { vehicles: liveVehicles, selectVehicle } = useVehicles()
  const { canManageOperations } = useAuth()
  const { refreshNotifications } = useNotifications()

  const loadDashboard = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const [statsRes, gfRes] = await Promise.all([
        dashboardService.getStats({
          status: statusFilter,
          range: rangeFilter,
          eventType: eventTypeFilter,
        }),
        geofenceService.getAll().catch(() => ({ data: { data: [] } })),
      ])
      setData(statsRes.data.data)
      setGeofences(gfRes.data.data || [])
      setLastSyncedAt(new Date().toISOString())
    } catch {
      setError('Failed to load operational metrics. Verify backend connectivity.')
    } finally {
      setLoading(false)
    }
  }, [statusFilter, rangeFilter, eventTypeFilter])

  const loadAnalytics = useCallback(async () => {
    try {
      setAnalyticsLoading(true)
      const res = await dashboardService.getAnalytics({ range: analyticsRange })
      setAnalytics(res.data.data)
    } catch {
      setAnalytics(null)
    } finally {
      setAnalyticsLoading(false)
    }
  }, [analyticsRange])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  useEffect(() => {
    loadAnalytics()
  }, [loadAnalytics])

  useEffect(() => {
    const refreshStats = () => {
      dashboardService
        .getStats({ status: statusFilter, range: rangeFilter, eventType: eventTypeFilter })
        .then((res) => {
          setData(res.data.data)
          setLastSyncedAt(new Date().toISOString())
        })
        .catch(() => {})
    }

    const u1 = subscribe('geofence:enter', refreshStats)
    const u2 = subscribe('geofence:exit', refreshStats)
    const u3 = subscribe('alert:new', refreshStats)
    const u4 = subscribe('alert:updated', refreshStats)
    const u5 = subscribe('vehicle:status', refreshStats)
    return () => {
      u1()
      u2()
      u3()
      u4()
      u5()
    }
  }, [subscribe, statusFilter, rangeFilter, eventTypeFilter])

  const vehiclesStats = data?.vehicles || { total: 0, active: 0, idle: 0, offline: 0, avgMovingSpeed: 0 }
  const geofenceStats = data?.geofences || { total: 0, enabled: 0, vehiclesInside: 0 }
  const eventsStats = data?.events || { today: 0, entriesToday: 0, exitsToday: 0, crossingsDeltaPct: 0, filteredTotal: 0 }
  const alertsStats = data?.alerts || { unresolved: 0, newCount: 0, acknowledgedCount: 0, resolvedCount: 0 }
  const deviationsStats = data?.deviations || { today: 0, yesterday: 0, deltaPct: 0, unresolved: 0 }
  const recentEvents = data?.recentEvents || []
  const recentAlerts = data?.recentAlerts || []

  const filteredLiveVehicles = useMemo(() => {
    const source = liveVehicles.length > 0 ? liveVehicles : data?.vehicleActivity || []
    const list =
      statusFilter === 'all' ? source : source.filter((v) => v.status === statusFilter)
    return [...list]
      .sort((a, b) => new Date(b.lastUpdate || 0) - new Date(a.lastUpdate || 0))
      .slice(0, 8)
  }, [liveVehicles, data, statusFilter])

  const liveAvgSpeed = useMemo(() => {
    const moving = liveVehicles.filter((v) => v.status === 'active' && (v.speed || 0) > 0)
    if (moving.length > 0) {
      return Math.round(moving.reduce((acc, v) => acc + (v.speed || 0), 0) / moving.length)
    }
    return vehiclesStats.avgMovingSpeed || 0
  }, [liveVehicles, vehiclesStats.avgMovingSpeed])

  const activePct =
    vehiclesStats.total > 0 ? Math.round((vehiclesStats.active / vehiclesStats.total) * 100) : 0

  async function handleQuickAcknowledge(alertId) {
    if (!canManageOperations) return
    try {
      await alertService.acknowledge(alertId)
      loadDashboard()
      refreshNotifications()
    } catch {
      // handled on Alerts page
    }
  }

  const seriesData = analytics?.series || []
  const hasYesterdayDeviations = deviationsStats.yesterday > 0 || deviationsStats.today > 0

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-[1440px] mx-auto">
      {/* Hero Command Header */}
      <div className="bg-card border border-edge rounded-xl p-4 md:px-5 md:py-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-lg font-semibold text-ink-primary tracking-tight">
              Fleet Operations Command
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
            <LiveClock />
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-ink-secondary">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isConnected ? 'bg-status-active' : 'bg-status-critical'
                }`}
              />
              {isConnected ? 'Connected' : 'Reconnecting'}
            </span>
            {lastSyncedAt && (
              <span className="font-mono text-[11px]">
                Synced {formatDistanceToNow(lastSyncedAt)}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="relative flex items-center">
            <Filter size={12} className="text-ink-muted absolute left-2.5 pointer-events-none" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input w-auto pl-7 pr-2 py-1.5 text-xs"
              aria-label="Filter by vehicle status"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="idle">Idle</option>
              <option value="offline">Offline</option>
            </select>
          </div>

          <select
            value={rangeFilter}
            onChange={(e) => setRangeFilter(e.target.value)}
            className="input w-auto py-1.5 px-2.5 text-xs"
            aria-label="Filter by date range"
          >
            <option value="today">Today</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="all">All Time</option>
          </select>

          <select
            value={eventTypeFilter}
            onChange={(e) => setEventTypeFilter(e.target.value)}
            className="input w-auto py-1.5 px-2.5 text-xs"
            aria-label="Filter by geofence event type"
          >
            <option value="ALL">All Events</option>
            <option value="ENTER">Entries Only</option>
            <option value="EXIT">Exits Only</option>
          </select>

          <button
            onClick={() => {
              loadDashboard()
              loadAnalytics()
            }}
            disabled={loading}
            className="btn-secondary py-1.5 px-2.5"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Sync</span>
          </button>

          <Link to="/history" className="btn-secondary py-1.5 px-2.5 hidden 2xl:inline-flex">
            <History size={13} />
            <span>Playback</span>
          </Link>

          <Link to="/map" className="btn-primary py-1.5 px-3 whitespace-nowrap shrink-0">
            <MapPin size={13} />
            <span>Open Map</span>
          </Link>
        </div>
      </div>

      {loading && !data ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {Array.from({ length: 5 }).map((_, idx) => (
              <SkeletonCard key={idx} />
            ))}
          </div>
          <SkeletonTable rows={5} />
        </div>
      ) : error ? (
        <div className="card border-status-critical/40 bg-status-critical/10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertTriangle size={18} className="text-status-critical-text shrink-0" />
            <div>
              <p className="text-xs font-semibold text-ink-primary">Backend Connection Issue</p>
              <p className="text-xs text-ink-secondary mt-0.5">{error}</p>
            </div>
          </div>
          <button onClick={loadDashboard} className="btn-secondary text-xs shrink-0">
            Retry
          </button>
        </div>
      ) : (
        <>
          {/* 5 Signature Cockpit Metric Cards */}
          <StaggerGrid className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {/* Total Vehicles */}
            <StaggerCard className="bg-card border border-edge hover:border-edge-strong rounded-xl p-4 relative overflow-hidden transition-colors">
              <div className="absolute top-0 left-0 right-0 h-[2px] bg-brand" />
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                  Total Vehicles
                </span>
                <div className="w-7 h-7 rounded-md bg-brand-soft border border-brand-border flex items-center justify-center">
                  <Truck size={14} className="text-brand" />
                </div>
              </div>
              <div className="mt-2.5 flex items-baseline justify-between gap-2">
                <span className="text-2xl font-bold font-mono text-ink-primary tabular-nums">
                  <AnimatedNumber value={vehiclesStats.total} />
                </span>
                <span className="text-[11px] font-mono text-brand tabular-nums">
                  {activePct}% active
                </span>
              </div>
              <div className="mt-2 pt-2 border-t border-edge flex items-center justify-between text-[11px] text-ink-muted">
                <span>Registered fleet</span>
                <Link to="/vehicles" className="text-brand hover:underline font-medium">
                  View all →
                </Link>
              </div>
            </StaggerCard>

            {/* Active Vehicles */}
            <StaggerCard className="bg-card border border-edge hover:border-edge-strong rounded-xl p-4 relative overflow-hidden transition-colors">
              <div className="absolute top-0 left-0 right-0 h-[2px] bg-status-active" />
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                  Active Vehicles
                </span>
                <div className="w-7 h-7 rounded-md bg-status-active/10 border border-status-active/30 flex items-center justify-center">
                  <Activity size={14} className="text-status-active-text" />
                </div>
              </div>
              <div className="mt-2.5 flex items-baseline justify-between gap-2">
                <span className="text-2xl font-bold font-mono text-status-active-text tabular-nums">
                  <AnimatedNumber value={vehiclesStats.active} />
                </span>
                <span className="text-[11px] font-mono text-ink-secondary tabular-nums">
                  {liveAvgSpeed} km/h avg
                </span>
              </div>
              <div className="mt-2 pt-2 border-t border-edge flex items-center justify-between text-[11px] text-ink-muted">
                <span>Online & moving</span>
                <span className="font-mono text-ink-secondary">{vehiclesStats.idle} idle</span>
              </div>
            </StaggerCard>

            {/* Offline Vehicles */}
            <StaggerCard className="bg-card border border-edge hover:border-edge-strong rounded-xl p-4 relative overflow-hidden transition-colors">
              <div
                className={`absolute top-0 left-0 right-0 h-[2px] ${
                  vehiclesStats.offline > 0 ? 'bg-status-critical' : 'bg-status-offline'
                }`}
              />
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                  Offline Vehicles
                </span>
                <div
                  className={`w-7 h-7 rounded-md flex items-center justify-center border ${
                    vehiclesStats.offline > 0
                      ? 'bg-status-critical/10 border-status-critical/30 text-status-critical-text'
                      : 'bg-inset border-edge text-ink-muted'
                  }`}
                >
                  <WifiOff size={14} />
                </div>
              </div>
              <div className="mt-2.5 flex items-baseline justify-between gap-2">
                <span
                  className={`text-2xl font-bold font-mono tabular-nums ${
                    vehiclesStats.offline > 0 ? 'text-status-critical-text' : 'text-ink-primary'
                  }`}
                >
                  <AnimatedNumber value={vehiclesStats.offline} />
                </span>
                <span className="text-[11px] font-mono text-ink-muted tabular-nums">
                  {vehiclesStats.total > 0
                    ? Math.round((vehiclesStats.offline / vehiclesStats.total) * 100)
                    : 0}
                  % share
                </span>
              </div>
              <div className="mt-2 pt-2 border-t border-edge flex items-center justify-between text-[11px] text-ink-muted">
                <span>Unresolved alerts</span>
                <Link to="/alerts" className="text-ink-secondary hover:text-brand font-mono">
                  {alertsStats.unresolved} open
                </Link>
              </div>
            </StaggerCard>

            {/* Geofences */}
            <StaggerCard className="bg-card border border-edge hover:border-edge-strong rounded-xl p-4 relative overflow-hidden transition-colors">
              <div className="absolute top-0 left-0 right-0 h-[2px] bg-brand/80" />
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                  Geofences
                </span>
                <div className="w-7 h-7 rounded-md bg-brand-soft border border-brand-border flex items-center justify-center">
                  <Shield size={14} className="text-brand" />
                </div>
              </div>
              <div className="mt-2.5 flex items-baseline justify-between gap-2">
                <span className="text-2xl font-bold font-mono text-ink-primary tabular-nums">
                  <AnimatedNumber value={geofenceStats.enabled} />
                  <span className="text-xs font-normal text-ink-muted ml-1">
                    /{geofenceStats.total}
                  </span>
                </span>
                <span className="text-[11px] font-mono text-brand tabular-nums">
                  {geofenceStats.vehiclesInside} inside now
                </span>
              </div>
              <div className="mt-2 pt-2 border-t border-edge flex items-center justify-between text-[11px] text-ink-muted">
                <span>Crossings today</span>
                <Link to="/geofences" className="text-brand hover:underline font-mono">
                  {eventsStats.today} events
                </Link>
              </div>
            </StaggerCard>

            {/* Today's Deviations */}
            <StaggerCard className="bg-card border border-edge hover:border-edge-strong rounded-xl p-4 relative overflow-hidden transition-colors">
              <div
                className={`absolute top-0 left-0 right-0 h-[2px] ${
                  deviationsStats.today > 0 ? 'bg-status-warning' : 'bg-edge-strong'
                }`}
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium uppercase tracking-wider text-ink-muted whitespace-nowrap">
                  Deviations Today
                </span>
                <div className="w-7 h-7 rounded-md bg-status-warning/10 border border-status-warning/30 flex items-center justify-center shrink-0">
                  <AlertTriangle size={14} className="text-status-warning-text" />
                </div>
              </div>
              <div className="mt-2.5 flex items-baseline justify-between gap-2">
                <span className="text-2xl font-bold font-mono text-status-warning-text tabular-nums">
                  <AnimatedNumber value={deviationsStats.today} />
                </span>
                {hasYesterdayDeviations ? (
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-mono text-ink-secondary tabular-nums">
                    {deviationsStats.deltaPct > 0 ? (
                      <TrendingUp size={12} className="text-status-warning-text" />
                    ) : (
                      <TrendingDown size={12} className="text-status-active-text" />
                    )}
                    {deviationsStats.deltaPct > 0 ? '+' : ''}
                    {deviationsStats.deltaPct}% vs yest
                  </span>
                ) : (
                  <span className="text-[11px] text-ink-muted">Corridor</span>
                )}
              </div>
              <div className="mt-2 pt-2 border-t border-edge flex items-center justify-between text-[11px] text-ink-muted">
                <span>Active unresolved</span>
                <span className="font-mono text-ink-secondary">{deviationsStats.unresolved}</span>
              </div>
            </StaggerCard>
          </StaggerGrid>

          {/* Geospatial Command Stage: Live Map + Tabbed Alerts & Activity Timeline */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8 card p-0 overflow-hidden flex flex-col">
              <div className="px-4 py-2.5 border-b border-edge flex items-center justify-between bg-table-head/60">
                <div className="flex items-center gap-2">
                  <Navigation size={14} className="text-brand" />
                  <h2 className="text-xs font-semibold text-ink-primary">
                    Fleet &amp; Geofence Map
                  </h2>
                  <span className="text-[11px] font-mono text-ink-muted hidden sm:inline">
                    · {filteredLiveVehicles.length} units ·{' '}
                    {geofences.filter((g) => g.enabled).length} zones
                  </span>
                </div>

                <Link
                  to="/map"
                  className="text-xs text-brand hover:underline font-medium inline-flex items-center gap-1"
                >
                  <span>Open Full Map</span>
                  <ChevronRight size={13} />
                </Link>
              </div>

              <div className="relative flex-1 min-h-[360px] w-full">
                <MapContainer
                  center={BHOPAL_CENTER}
                  zoom={12}
                  style={{ height: '100%', width: '100%', minHeight: '360px' }}
                  zoomControl={false}
                >
                  <TileLayer
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    attribution="&copy; OpenStreetMap"
                  />

                  {geofences
                    .filter((g) => g.enabled && Array.isArray(g.polygon) && g.polygon.length >= 3)
                    .map((g) => (
                      <Polygon
                        key={g._id || g.id}
                        positions={g.polygon}
                        pathOptions={{
                          color: THEME_COLORS.brand,
                          fillColor: THEME_COLORS.brand,
                          fillOpacity: 0.14,
                          weight: 1.75,
                        }}
                      >
                        <LeafletTooltip direction="center">{g.name}</LeafletTooltip>
                      </Polygon>
                    ))}

                  {(liveVehicles.length > 0 ? liveVehicles : [])
                    .filter((v) => statusFilter === 'all' || v.status === statusFilter)
                    .filter((v) => v.latitude != null && v.longitude != null)
                    .map((v) => {
                      const id = v._id || v.id
                      return (
                        <Marker
                          key={id}
                          position={[v.latitude, v.longitude]}
                          icon={createPreviewMarker(v.status)}
                        >
                          <Popup>
                            <div className="text-xs min-w-[155px]">
                              <div className="font-semibold text-ink-primary">{v.name}</div>
                              <div className="text-[11px] text-ink-secondary font-mono mt-0.5">
                                {v.vehicleId} · {v.speed ? `${Math.round(v.speed)} km/h` : '0 km/h'}
                              </div>
                              <div className="mt-2 flex items-center justify-between gap-2">
                                <StatusBadge status={v.status} />
                                <button
                                  onClick={() => {
                                    selectVehicle(id)
                                    navigate('/map')
                                  }}
                                  className="text-[11px] text-brand hover:underline font-medium"
                                >
                                  Inspect
                                </button>
                              </div>
                            </div>
                          </Popup>
                        </Marker>
                      )
                    })}
                </MapContainer>

                <div className="hidden sm:flex absolute bottom-2.5 left-2.5 z-[1000] bg-[#101927]/95 border border-edge rounded-md px-2.5 py-1 items-center gap-3 text-[11px] text-ink-secondary">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-status-active" />
                    Active
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-status-warning" />
                    Idle
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-status-offline" />
                    Offline
                  </span>
                </div>
              </div>
            </div>

            {/* Right Tabbed Recent Alerts & Activity Timeline */}
            <div className="lg:col-span-4 card p-0 overflow-hidden flex flex-col">
              <div className="px-3.5 py-2 border-b border-edge bg-table-head/60 flex items-center justify-between gap-2">
                <div className="inline-flex rounded-md bg-inset border border-edge p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setFeedTab('alerts')}
                    className={`px-2.5 py-1 rounded font-medium transition-colors ${
                      feedTab === 'alerts'
                        ? 'bg-card-hover text-ink-primary'
                        : 'text-ink-muted hover:text-ink-primary'
                    }`}
                  >
                    Recent Alerts ({alertsStats.unresolved})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFeedTab('crossings')}
                    className={`px-2.5 py-1 rounded font-medium transition-colors ${
                      feedTab === 'crossings'
                        ? 'bg-card-hover text-ink-primary'
                        : 'text-ink-muted hover:text-ink-primary'
                    }`}
                  >
                    Timeline ({eventsStats.filteredTotal})
                  </button>
                </div>

                <Link
                  to={feedTab === 'alerts' ? '/alerts' : '/geofences'}
                  className="text-[11px] text-brand hover:underline font-medium"
                >
                  View all
                </Link>
              </div>

              <div className="divide-y divide-edge/70 flex-1 overflow-y-auto max-h-[360px]">
                {feedTab === 'alerts' ? (
                  recentAlerts.length === 0 ? (
                    <div className="py-14 px-4 text-center text-xs text-ink-muted">
                      No active alerts recorded.
                    </div>
                  ) : (
                    recentAlerts.map((al) => {
                      const dotColor =
                        al.severity === 'critical'
                          ? 'bg-status-critical'
                          : al.severity === 'warning'
                            ? 'bg-status-warning'
                            : 'bg-brand'
                      return (
                        <div
                          key={al._id}
                          className="px-3.5 py-2.5 hover:bg-card-hover/50 transition-colors flex items-start justify-between gap-2.5"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${dotColor}`} />
                              <span className="text-xs font-medium text-ink-primary truncate">
                                {al.title}
                              </span>
                            </div>
                            <p className="text-[11px] text-ink-secondary mt-0.5 truncate pl-3.5">
                              {al.description}
                            </p>
                            <div className="flex items-center gap-2 mt-1 pl-3.5 text-[10px] font-mono text-ink-muted">
                              <span>{formatDistanceToNow(al.timestamp)}</span>
                              <span>·</span>
                              <span>{al.status}</span>
                            </div>
                          </div>

                          {al.status === 'New' && canManageOperations && (
                            <button
                              onClick={() => handleQuickAcknowledge(al._id)}
                              className="btn-secondary text-[11px] py-1 px-2 shrink-0"
                              title="Acknowledge alert"
                            >
                              <Check size={11} />
                              <span>Ack</span>
                            </button>
                          )}
                        </div>
                      )
                    })
                  )
                ) : recentEvents.length === 0 ? (
                  <div className="py-14 px-4 text-center text-xs text-ink-muted">
                    No geofence crossings match the active filter.
                  </div>
                ) : (
                  recentEvents.slice(0, 10).map((ev) => {
                    const isEnter = ev.eventType === 'ENTER'
                    return (
                      <div
                        key={ev._id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-card-hover/50 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`p-1 rounded shrink-0 ${
                              isEnter
                                ? 'bg-brand-soft text-brand'
                                : 'bg-status-warning/15 text-status-warning-text'
                            }`}
                          >
                            {isEnter ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                          </span>
                          <div className="min-w-0">
                            <Link
                              to={`/vehicles/${ev.vehicleId}`}
                              className="font-medium text-ink-primary hover:text-brand truncate block"
                            >
                              {ev.vehicleName}
                            </Link>
                            <span className="text-[11px] text-ink-muted truncate block">
                              {isEnter ? 'Entered' : 'Exited'} {ev.geofenceName}
                            </span>
                          </div>
                        </div>
                        <span
                          className="text-[11px] font-mono text-ink-muted shrink-0 tabular-nums"
                          title={formatDateTime(ev.timestamp)}
                        >
                          {formatDistanceToNow(ev.timestamp)}
                        </span>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          </div>

          {/* Recharts Operational Analytics Suite */}
          <div className="card p-0 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-edge bg-table-head/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 size={14} className="text-brand" />
                <h2 className="text-xs font-semibold text-ink-primary">
                  Telemetry & Utilization Analytics
                </h2>
                <span className="text-[11px] text-ink-muted hidden sm:inline">
                  · Activity volume, distance, utilization & zone traffic
                </span>
              </div>

              <div className="inline-flex rounded-md border border-edge bg-inset p-0.5 text-[11px] self-start sm:self-auto">
                {[
                  { id: 'today', label: 'Today' },
                  { id: '7d', label: '7D' },
                  { id: '14d', label: '14D' },
                  { id: '30d', label: '30D' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => setAnalyticsRange(opt.id)}
                    className={`px-2.5 py-0.5 rounded font-medium transition-colors ${
                      analyticsRange === opt.id
                        ? 'bg-card-hover text-ink-primary'
                        : 'text-ink-muted hover:text-ink-primary'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {analyticsLoading && !analytics ? (
              <div className="h-52 flex items-center justify-center text-xs text-ink-muted">
                Aggregating fleet telemetry analytics...
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-edge">
                {/* Recharts Vehicle Activity Area Chart */}
                <div className="lg:col-span-5 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                      Vehicle Activity Over Time
                    </span>
                    <span className="text-[11px] font-mono text-ink-muted">Entries / Exits</span>
                  </div>
                  <div className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={seriesData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                        <defs>
                          <linearGradient id="fmCyanFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor={THEME_COLORS.brand} stopOpacity={0.32} />
                            <stop offset="95%" stopColor={THEME_COLORS.brand} stopOpacity={0.02} />
                          </linearGradient>
                          <linearGradient id="fmAmberFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor={THEME_COLORS.warning} stopOpacity={0.22} />
                            <stop offset="95%" stopColor={THEME_COLORS.warning} stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke={THEME_COLORS.borderEdge} strokeDasharray="3 3" vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fill: THEME_COLORS.textMuted, fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fill: THEME_COLORS.textMuted, fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                          allowDecimals={false}
                        />
                        <RechartsTooltip content={<CockpitChartTooltip />} />
                        <Area
                          type="monotone"
                          dataKey="entries"
                          name="Entries"
                          stroke={THEME_COLORS.brand}
                          strokeWidth={2}
                          fill="url(#fmCyanFill)"
                          isAnimationActive={false}
                        />
                        <Area
                          type="monotone"
                          dataKey="exits"
                          name="Exits"
                          stroke={THEME_COLORS.warning}
                          strokeWidth={1.75}
                          fill="url(#fmAmberFill)"
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Recharts Fleet Utilization & Distance */}
                <div className="lg:col-span-4 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                      Utilization & Distance
                    </span>
                    <span className="text-[11px] font-mono text-status-active-text">
                      % Util · km
                    </span>
                  </div>
                  <div className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={seriesData} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
                        <CartesianGrid stroke={THEME_COLORS.borderEdge} strokeDasharray="3 3" vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fill: THEME_COLORS.textMuted, fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          yAxisId="left"
                          tick={{ fill: THEME_COLORS.textMuted, fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          yAxisId="right"
                          orientation="right"
                          domain={[0, 100]}
                          hide
                        />
                        <RechartsTooltip content={<CockpitChartTooltip />} />
                        <Bar
                          yAxisId="left"
                          dataKey="distanceKm"
                          name="Distance"
                          unit=" km"
                          fill="rgba(39, 217, 242, 0.45)"
                          radius={[3, 3, 0, 0]}
                          maxBarSize={24}
                          isAnimationActive={false}
                        />
                        <Line
                          yAxisId="right"
                          type="monotone"
                          dataKey="utilizationPct"
                          name="Utilization"
                          unit="%"
                          stroke={THEME_COLORS.active}
                          strokeWidth={2}
                          dot={{ r: 2.5, fill: THEME_COLORS.active, strokeWidth: 0 }}
                          isAnimationActive={false}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Geofence Traffic Summary */}
                <div className="lg:col-span-3 p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-medium uppercase tracking-wider text-ink-muted mb-2.5">
                      Geofence Zone Traffic
                    </div>
                    <div className="space-y-2.5">
                      {(analytics?.geofenceStats || []).length === 0 ? (
                        <div className="text-xs text-ink-muted py-6 text-center">
                          No zone traffic recorded.
                        </div>
                      ) : (
                        (analytics?.geofenceStats || []).slice(0, 5).map((gf) => {
                          const totalTraffic = gf.entries + gf.exits
                          const entryPct = totalTraffic > 0 ? Math.round((gf.entries / totalTraffic) * 100) : 0
                          return (
                            <div key={gf.id} className="space-y-1 text-[11px]">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-ink-secondary truncate font-medium">
                                  {gf.name}
                                </span>
                                <span className="font-mono text-ink-muted tabular-nums shrink-0">
                                  {gf.entries} / {gf.exits}
                                </span>
                              </div>
                              <div className="w-full h-1.5 rounded-full bg-inset overflow-hidden flex">
                                {totalTraffic > 0 && (
                                  <>
                                    <div className="bg-brand h-full" style={{ width: `${entryPct}%` }} />
                                    <div className="bg-status-warning h-full flex-1" />
                                  </>
                                )}
                              </div>
                            </div>
                          )
                        })
                      )}
                    </div>
                  </div>
                  <div className="pt-2.5 border-t border-edge flex items-center justify-between text-[11px] text-ink-muted">
                    <span>Active / Idle</span>
                    <span className="font-mono text-ink-secondary tabular-nums">
                      {analytics?.idleVsActive?.activePct ?? activePct}% /{' '}
                      {analytics?.idleVsActive?.idlePct ?? 0}%
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Lower Stage: Status Distribution Donut & Live Telemetry Table */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-4 card flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-semibold text-ink-primary">
                    Vehicle Status Distribution
                  </h2>
                  <p className="text-[11px] text-ink-muted mt-0.5">
                    Current operational fleet breakdown
                  </p>
                </div>
                <Link
                  to="/vehicles"
                  className="text-xs text-brand hover:underline font-medium inline-flex items-center gap-0.5"
                >
                  <span>Manage</span>
                  <ChevronRight size={13} />
                </Link>
              </div>

              <StatusDonutRecharts
                active={vehiclesStats.active}
                idle={vehiclesStats.idle}
                offline={vehiclesStats.offline}
                total={vehiclesStats.total}
              />

              <div className="pt-3 border-t border-edge flex items-center justify-between text-[11px] text-ink-muted">
                <span>Average Moving Speed</span>
                <span className="font-mono text-brand tabular-nums font-medium">
                  {liveAvgSpeed} km/h
                </span>
              </div>
            </div>

            <div className="lg:col-span-8 card p-0 overflow-hidden flex flex-col">
              <div className="px-4 py-2.5 border-b border-edge bg-table-head/60 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h2 className="text-xs font-semibold text-ink-primary">Fleet Telemetry</h2>
                  <span className="text-[11px] font-mono text-ink-muted hidden sm:inline">
                    · Click row to open vehicle dossier
                  </span>
                </div>
                <Link
                  to="/vehicles"
                  className="text-xs text-brand hover:underline font-medium inline-flex items-center gap-0.5"
                >
                  <span>All vehicles</span>
                  <ChevronRight size={13} />
                </Link>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-edge bg-table-head text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                      <th className="py-2 px-4">Vehicle</th>
                      <th className="py-2 px-4">Status</th>
                      <th className="py-2 px-4">Speed</th>
                      <th className="py-2 px-4 hidden sm:table-cell">Coordinates</th>
                      <th className="py-2 px-4 text-right">Last Update</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLiveVehicles.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-ink-muted">
                          No vehicles match the selected status filter.
                        </td>
                      </tr>
                    ) : (
                      filteredLiveVehicles.map((v) => {
                        const id = v._id || v.id
                        return (
                          <tr
                            key={id}
                            onClick={() => navigate(`/vehicles/${id}`)}
                            className="table-row cursor-pointer"
                          >
                            <td className="py-2 px-4">
                              <div className="font-medium text-ink-primary">{v.name}</div>
                              <div className="text-[11px] font-mono text-ink-muted">
                                {v.vehicleId} · {v.registrationNumber}
                              </div>
                            </td>
                            <td className="py-2 px-4">
                              <StatusBadge status={v.status} />
                            </td>
                            <td className="py-2 px-4 font-mono text-ink-primary tabular-nums">
                              {v.speed != null ? `${Math.round(v.speed)} km/h` : '0 km/h'}
                            </td>
                            <td className="py-2 px-4 font-mono text-[11px] text-ink-secondary hidden sm:table-cell tabular-nums">
                              {v.latitude != null && v.longitude != null
                                ? `${v.latitude.toFixed(4)}, ${v.longitude.toFixed(4)}`
                                : '—'}
                            </td>
                            <td
                              className="py-2 px-4 text-right text-[11px] text-ink-muted font-mono tabular-nums"
                              title={formatDateTime(v.lastUpdate)}
                            >
                              {v.lastUpdate ? formatDistanceToNow(v.lastUpdate) : '—'}
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
