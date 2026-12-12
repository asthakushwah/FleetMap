/**
 * historyService.js — Vehicle location history & trip distance/duration computation.
 */
const { supabase } = require('../models/db')
const { haversineDistance } = require('../utils/haversine')

const MAX_BUFFER_POINTS = 120
const memoryHistory = new Map()
let persistentTableAvailable = null

function pushToMemory(vehicleId, entry) {
  const key = String(vehicleId)
  const list = memoryHistory.get(key) || []
  const last = list[0]
  if (
    last &&
    Math.abs(last.latitude - entry.latitude) < 1e-6 &&
    Math.abs(last.longitude - entry.longitude) < 1e-6 &&
    last.status === entry.status
  ) {
    return
  }
  list.unshift(entry)
  if (list.length > MAX_BUFFER_POINTS) {
    list.length = MAX_BUFFER_POINTS
  }
  memoryHistory.set(key, list)
}

async function recordLocation(vehicleId, { latitude, longitude, speed, heading, status, timestamp }) {
  if (!vehicleId || latitude == null || longitude == null) return

  const recordedAt = timestamp || new Date().toISOString()
  const entry = {
    latitude,
    longitude,
    speed: speed || 0,
    heading: heading || 0,
    status: status || 'active',
    recordedAt,
  }

  pushToMemory(vehicleId, entry)

  if (persistentTableAvailable === false) return

  try {
    const { error } = await supabase.from('vehicle_location_history').insert({
      vehicle_id:  vehicleId,
      latitude,
      longitude,
      speed:       entry.speed,
      heading:     entry.heading,
      status:      entry.status,
      recorded_at: recordedAt,
    })
    if (error) {
      if (error.code === 'PGRST205' || /vehicle_location_history/i.test(error.message || '')) {
        persistentTableAvailable = false
      }
    } else {
      persistentTableAvailable = true
    }
  } catch {
    // Non-fatal
  }
}

function computeTripMetrics(pointsAscending) {
  if (!Array.isArray(pointsAscending) || pointsAscending.length < 2) {
    return { totalDistanceKm: 0, durationSeconds: 0 }
  }
  let meters = 0
  for (let i = 1; i < pointsAscending.length; i++) {
    const a = pointsAscending[i - 1]
    const b = pointsAscending[i]
    if (a.latitude != null && a.longitude != null && b.latitude != null && b.longitude != null) {
      meters += haversineDistance(a.latitude, a.longitude, b.latitude, b.longitude)
    }
  }
  const firstTs = new Date(pointsAscending[0].recordedAt).getTime()
  const lastTs = new Date(pointsAscending[pointsAscending.length - 1].recordedAt).getTime()
  const durationSeconds = Number.isFinite(firstTs) && Number.isFinite(lastTs)
    ? Math.max(0, Math.round((lastTs - firstTs) / 1000))
    : 0

  return {
    totalDistanceKm: Math.round((meters / 1000) * 100) / 100,
    durationSeconds,
  }
}

function buildSimulatedRoutePlayback(routeWaypoints, { from, to }) {
  if (!Array.isArray(routeWaypoints) || routeWaypoints.length < 2) return []
  const endMs = to ? new Date(to).getTime() : Date.now()
  const startMs = from ? new Date(from).getTime() : endMs - 45 * 60 * 1000
  const span = Math.max(60_000, endMs - startMs)

  // Interpolate 3 points per segment for smooth playback
  const expanded = []
  for (let i = 0; i < routeWaypoints.length - 1; i++) {
    const p1 = routeWaypoints[i]
    const p2 = routeWaypoints[i + 1]
    for (let s = 0; s < 3; s++) {
      const t = s / 3
      expanded.push({
        latitude:  Number((p1.lat + (p2.lat - p1.lat) * t).toFixed(6)),
        longitude: Number((p1.lng + (p2.lng - p1.lng) * t).toFixed(6)),
      })
    }
  }
  const last = routeWaypoints[routeWaypoints.length - 1]
  expanded.push({ latitude: last.lat, longitude: last.lng })

  return expanded.map((pt, idx) => {
    const ratio = expanded.length > 1 ? idx / (expanded.length - 1) : 0
    const ts = new Date(startMs + Math.round(span * ratio)).toISOString()
    return {
      latitude:   pt.latitude,
      longitude:  pt.longitude,
      speed:      idx === expanded.length - 1 ? 0 : Math.round(34 + ((idx * 7) % 18)),
      heading:    0,
      status:     idx === expanded.length - 1 ? 'idle' : 'active',
      recordedAt: ts,
      simulated:  true,
    }
  })
}

async function getLocationHistory(
  vehicleId,
  { limit = 50, from = null, to = null, order = 'desc', includeSimulated = false, routeWaypoints = null } = {}
) {
  const capped = Math.min(Math.max(1, parseInt(limit, 10) || 50), 300)
  const fromMs = from ? new Date(from).getTime() : null
  const toMs = to ? new Date(to).getTime() : null

  let rows = []

  if (persistentTableAvailable !== false) {
    try {
      let query = supabase
        .from('vehicle_location_history')
        .select('latitude, longitude, speed, heading, status, recorded_at')
        .eq('vehicle_id', vehicleId)
        .order('recorded_at', { ascending: false })
        .limit(capped)

      if (from) query = query.gte('recorded_at', new Date(from).toISOString())
      if (to) query = query.lte('recorded_at', new Date(to).toISOString())

      const { data, error } = await query
      if (!error && Array.isArray(data) && data.length > 0) {
        persistentTableAvailable = true
        rows = data.map((row) => ({
          latitude:   row.latitude,
          longitude:  row.longitude,
          speed:      row.speed,
          heading:    row.heading,
          status:     row.status,
          recordedAt: row.recorded_at,
          simulated:  false,
        }))
      } else if (error && (error.code === 'PGRST205' || /vehicle_location_history/i.test(error.message || ''))) {
        persistentTableAvailable = false
      }
    } catch {
      // fallback
    }
  }

  if (rows.length === 0) {
    const mem = memoryHistory.get(String(vehicleId)) || []
    rows = mem
      .filter((pt) => {
        const ts = new Date(pt.recordedAt).getTime()
        if (fromMs != null && ts < fromMs) return false
        if (toMs != null && ts > toMs) return false
        return true
      })
      .slice(0, capped)
      .map((pt) => ({ ...pt, simulated: false }))
  }

  if (rows.length === 0) {
    let evQuery = supabase
      .from('geofence_events')
      .select('latitude, longitude, timestamp')
      .eq('vehicle_id', vehicleId)
      .not('latitude', 'is', null)
      .order('timestamp', { ascending: false })
      .limit(capped)

    if (from) evQuery = evQuery.gte('timestamp', new Date(from).toISOString())
    if (to) evQuery = evQuery.lte('timestamp', new Date(to).toISOString())

    const { data: evRows } = await evQuery
    rows = (evRows || []).map((row) => ({
      latitude:   row.latitude,
      longitude:  row.longitude,
      speed:      null,
      heading:    null,
      status:     null,
      recordedAt: row.timestamp,
      simulated:  false,
    }))
  }

  let isSimulated = false
  if (includeSimulated && rows.length < 2 && Array.isArray(routeWaypoints) && routeWaypoints.length >= 2) {
    rows = buildSimulatedRoutePlayback(routeWaypoints, { from, to })
    isSimulated = true
  }

  const ascending = [...rows].sort(
    (a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime()
  )
  const metrics = computeTripMetrics(ascending)
  const ordered = order === 'asc' ? ascending : [...ascending].reverse()

  return {
    points: ordered,
    totalDistanceKm: metrics.totalDistanceKm,
    durationSeconds: metrics.durationSeconds,
    isSimulated,
  }
}

module.exports = { recordLocation, getLocationHistory, computeTripMetrics }
