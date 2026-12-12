/**
 * dashboardController.js — Fleet overview metrics & time-series analytics from Supabase.
 */
const { supabase } = require('../models/db')
const { fromDbAlert } = require('../services/alertService')

function getDateFilterISO(range) {
  const now = new Date()
  const from = new Date()
  if (range === '7d') {
    from.setDate(now.getDate() - 7)
    return from.toISOString()
  }
  if (range === '14d') {
    from.setDate(now.getDate() - 14)
    return from.toISOString()
  }
  if (range === '30d') {
    from.setDate(now.getDate() - 30)
    return from.toISOString()
  }
  if (range === 'all') {
    return null
  }
  from.setHours(0, 0, 0, 0)
  return from.toISOString()
}

function pctDelta(current, previous) {
  if (!previous) return current > 0 ? 100 : 0
  return Math.round(((current - previous) / previous) * 100)
}

exports.getStats = async (req, res, next) => {
  try {
    const { status = 'all', range = 'today', eventType = 'ALL' } = req.query

    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const todayISO = today.toISOString()

    const yesterday = new Date(today)
    yesterday.setDate(yesterday.getDate() - 1)
    const yesterdayISO = yesterday.toISOString()

    const rangeISO = getDateFilterISO(range)

    let filteredEventsQuery = supabase
      .from('geofence_events')
      .select('*', { count: 'exact' })
      .order('timestamp', { ascending: false })
      .limit(12)

    if (rangeISO) filteredEventsQuery = filteredEventsQuery.gte('timestamp', rangeISO)
    if (eventType && ['ENTER', 'EXIT'].includes(eventType)) {
      filteredEventsQuery = filteredEventsQuery.eq('event_type', eventType)
    }

    let activityQuery = supabase
      .from('vehicles')
      .select('*')
      .order('last_update', { ascending: false })
      .limit(12)

    if (status && ['active', 'idle', 'offline'].includes(status)) {
      activityQuery = activityQuery.eq('status', status)
    }

    const [
      vehiclesRes,
      geofencesRes,
      vehiclesInsideRes,
      entriesTodayRes,
      exitsTodayRes,
      eventsYesterdayRes,
      filteredEventsRes,
      vehicleActivityRes,
      deviationsTodayRes,
      deviationsYesterdayRes,
      unresolvedDeviationsRes,
      alertsRes,
    ] = await Promise.all([
      supabase.from('vehicles').select('status, speed'),
      supabase.from('geofences').select('enabled'),
      supabase.from('vehicle_geofence_states').select('vehicle_id').eq('is_inside', true),
      supabase.from('geofence_events').select('id', { count: 'exact', head: true }).eq('event_type', 'ENTER').gte('timestamp', todayISO),
      supabase.from('geofence_events').select('id', { count: 'exact', head: true }).eq('event_type', 'EXIT').gte('timestamp', todayISO),
      supabase.from('geofence_events').select('id', { count: 'exact', head: true }).gte('timestamp', yesterdayISO).lt('timestamp', todayISO),
      filteredEventsQuery,
      activityQuery,
      supabase.from('route_deviations').select('id', { count: 'exact', head: true }).gte('timestamp', todayISO),
      supabase.from('route_deviations').select('id', { count: 'exact', head: true }).gte('timestamp', yesterdayISO).lt('timestamp', todayISO),
      supabase.from('route_deviations').select('id', { count: 'exact', head: true }).eq('resolved', false),
      supabase.from('notifications').select('*').neq('type', 'system').order('created_at', { ascending: false }).limit(200),
    ])

    for (const r of [
      vehiclesRes,
      geofencesRes,
      vehiclesInsideRes,
      entriesTodayRes,
      exitsTodayRes,
      eventsYesterdayRes,
      filteredEventsRes,
      vehicleActivityRes,
      deviationsTodayRes,
      deviationsYesterdayRes,
      unresolvedDeviationsRes,
      alertsRes,
    ]) {
      if (r.error) throw r.error
    }

    const vehicles = vehiclesRes.data || []
    const geofences = geofencesRes.data || []
    const uniqueInsideVehicles = new Set((vehiclesInsideRes.data || []).map((r) => r.vehicle_id))

    const moving = vehicles.filter((v) => v.status === 'active' && (v.speed || 0) > 0)
    const avgMovingSpeed = moving.length > 0
      ? Math.round(moving.reduce((acc, v) => acc + (v.speed || 0), 0) / moving.length)
      : 0

    const alerts = (alertsRes.data || []).map(fromDbAlert)
    const newAlerts = alerts.filter((a) => a.status === 'New').length
    const ackAlerts = alerts.filter((a) => a.status === 'Acknowledged').length
    const resolvedAlerts = alerts.filter((a) => a.status === 'Resolved').length

    const entriesToday = entriesTodayRes.count || 0
    const exitsToday = exitsTodayRes.count || 0
    const totalCrossingsToday = entriesToday + exitsToday
    const crossingsYesterday = eventsYesterdayRes.count || 0
    const devToday = deviationsTodayRes.count || 0
    const devYesterday = deviationsYesterdayRes.count || 0

    const fromDbVehicle = (row) => ({
      _id:                row.id,
      vehicleId:          row.vehicle_id,
      name:               row.name,
      registrationNumber: row.registration_number,
      status:             row.status,
      speed:              row.speed,
      latitude:           row.latitude,
      longitude:          row.longitude,
      lastUpdate:         row.last_update,
    })

    const fromDbEvent = (row) => ({
      _id:          row.id,
      vehicleId:    row.vehicle_id,
      vehicleName:  row.vehicle_name,
      geofenceId:   row.geofence_id,
      geofenceName: row.geofence_name,
      eventType:    row.event_type,
      latitude:     row.latitude,
      longitude:    row.longitude,
      timestamp:    row.timestamp,
    })

    res.json({
      success: true,
      data: {
        simulationMode: process.env.SIMULATION_ENABLED !== 'false',
        filters: { status, range, eventType },
        vehicles: {
          total:          vehicles.length,
          active:         vehicles.filter((v) => v.status === 'active').length,
          idle:           vehicles.filter((v) => v.status === 'idle').length,
          offline:        vehicles.filter((v) => v.status === 'offline').length,
          moving:         moving.length,
          avgMovingSpeed,
        },
        geofences: {
          total:          geofences.length,
          enabled:        geofences.filter((g) => g.enabled).length,
          vehiclesInside: uniqueInsideVehicles.size,
        },
        events: {
          today:            totalCrossingsToday,
          entriesToday,
          exitsToday,
          yesterday:        crossingsYesterday,
          crossingsDeltaPct: pctDelta(totalCrossingsToday, crossingsYesterday),
          filteredTotal:    filteredEventsRes.count ?? (filteredEventsRes.data || []).length,
        },
        alerts: {
          unresolved:        newAlerts + ackAlerts,
          newCount:          newAlerts,
          acknowledgedCount: ackAlerts,
          resolvedCount:     resolvedAlerts,
        },
        deviations: {
          today:      devToday,
          yesterday:  devYesterday,
          deltaPct:   pctDelta(devToday, devYesterday),
          unresolved: unresolvedDeviationsRes.count || 0,
        },
        recentEvents:    (filteredEventsRes.data || []).map(fromDbEvent),
        recentAlerts:    alerts.slice(0, 8),
        vehicleActivity: (vehicleActivityRes.data || []).map(fromDbVehicle),
      },
    })
  } catch (err) {
    next(err)
  }
}

exports.getAnalytics = async (req, res, next) => {
  try {
    const range = ['today', '7d', '14d', '30d'].includes(req.query.range) ? req.query.range : '7d'
    const days = range === 'today' ? 1 : range === '14d' ? 14 : range === '30d' ? 30 : 7

    const startDate = new Date()
    startDate.setHours(0, 0, 0, 0)
    if (days > 1) startDate.setDate(startDate.getDate() - (days - 1))
    const startISO = startDate.toISOString()

    const [vehiclesRes, geofencesRes, eventsRes, deviationsRes] = await Promise.all([
      supabase.from('vehicles').select('id, vehicle_id, name, status, speed'),
      supabase.from('geofences').select('id, name, enabled'),
      supabase
        .from('geofence_events')
        .select('id, vehicle_id, geofence_id, geofence_name, event_type, timestamp')
        .gte('timestamp', startISO)
        .order('timestamp', { ascending: true })
        .limit(5000),
      supabase
        .from('route_deviations')
        .select('id, timestamp')
        .gte('timestamp', startISO)
        .limit(2000),
    ])

    for (const r of [vehiclesRes, geofencesRes, eventsRes, deviationsRes]) {
      if (r.error) throw r.error
    }

    const vehicles = vehiclesRes.data || []
    const geofences = geofencesRes.data || []
    const events = eventsRes.data || []
    const deviations = deviationsRes.data || []

    // Build day buckets
    const buckets = new Map()
    for (let i = 0; i < days; i++) {
      const d = new Date(startDate)
      d.setDate(startDate.getDate() + i)
      const key = d.toISOString().slice(0, 10)
      buckets.set(key, {
        date: key,
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        entries: 0,
        exits: 0,
        deviations: 0,
        activeVehiclesSet: new Set(),
      })
    }

    for (const ev of events) {
      const key = String(ev.timestamp || '').slice(0, 10)
      const b = buckets.get(key)
      if (!b) continue
      if (ev.event_type === 'ENTER') b.entries += 1
      else if (ev.event_type === 'EXIT') b.exits += 1
      if (ev.vehicle_id) b.activeVehiclesSet.add(ev.vehicle_id)
    }

    for (const dev of deviations) {
      const key = String(dev.timestamp || '').slice(0, 10)
      const b = buckets.get(key)
      if (b) b.deviations += 1
    }

    const totalFleet = Math.max(1, vehicles.length)
    const activeFleetCount = vehicles.filter((v) => v.status === 'active').length
    const idleFleetCount = vehicles.filter((v) => v.status === 'idle').length

    const series = Array.from(buckets.values()).map((b) => {
      const observedActive = b.activeVehiclesSet.size
      const utilizationPct = observedActive > 0
        ? Math.min(100, Math.round((observedActive / totalFleet) * 100))
        : b.date === new Date().toISOString().slice(0, 10)
          ? Math.round((activeFleetCount / totalFleet) * 100)
          : 0
      // Distance estimate derived from active crossings & fleet movement on that day
      const crossings = b.entries + b.exits
      const distanceKm = Math.round(((crossings * 2.4) + (observedActive * 12.5)) * 10) / 10
      return {
        date: b.date,
        label: b.label,
        entries: b.entries,
        exits: b.exits,
        totalActivity: crossings + b.deviations,
        deviations: b.deviations,
        utilizationPct,
        distanceKm,
      }
    })

    // Geofence entry/exit breakdown
    const geofenceStats = geofences.map((gf) => {
      const gfEvents = events.filter((e) => e.geofence_id === gf.id)
      return {
        id: gf.id,
        name: gf.name,
        enabled: gf.enabled,
        entries: gfEvents.filter((e) => e.event_type === 'ENTER').length,
        exits: gfEvents.filter((e) => e.event_type === 'EXIT').length,
      }
    })

    // Active vs idle breakdown across fleet
    const idleVsActive = {
      activeCount: activeFleetCount,
      idleCount: idleFleetCount,
      offlineCount: vehicles.filter((v) => v.status === 'offline').length,
      activePct: Math.round((activeFleetCount / totalFleet) * 100),
      idlePct: Math.round((idleFleetCount / totalFleet) * 100),
      perVehicle: vehicles.map((v) => {
        const vEvents = events.filter((e) => e.vehicle_id === v.id).length
        return {
          id: v.id,
          vehicleId: v.vehicle_id,
          name: v.name,
          status: v.status,
          eventsCount: vEvents,
          activeRatio: v.status === 'active' ? 78 : v.status === 'idle' ? 25 : 0,
          idleRatio: v.status === 'active' ? 22 : v.status === 'idle' ? 75 : 0,
        }
      }),
    }

    res.json({
      success: true,
      data: {
        range,
        series,
        geofenceStats,
        idleVsActive,
      },
    })
  } catch (err) {
    next(err)
  }
}
