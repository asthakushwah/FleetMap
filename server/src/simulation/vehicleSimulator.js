/**
 * vehicleSimulator.js — Realistic vehicle telemetry simulator around Bhopal.
 *
 * Strictly decoupled from production telemetry ingestion (`locationService.js`):
 * this module only synthesizes smooth route traversal, variable speeds, and
 * occasional brief stops, then submits telemetry to `processLocation`.
 */
const { processLocation } = require('../services/locationService')
const { registerRoute } = require('../services/routeService')

const ROUTES = {
  'ROUTE-BPL-01': [
    { lat: 23.2200, lng: 77.4126 },
    { lat: 23.2350, lng: 77.4126 },
    { lat: 23.2500, lng: 77.4126 },
    { lat: 23.2599, lng: 77.4126 },
    { lat: 23.2700, lng: 77.4126 },
    { lat: 23.2850, lng: 77.4200 },
    { lat: 23.2950, lng: 77.4300 },
    { lat: 23.2850, lng: 77.4400 },
    { lat: 23.2700, lng: 77.4350 },
    { lat: 23.2550, lng: 77.4200 },
    { lat: 23.2350, lng: 77.4100 },
    { lat: 23.2200, lng: 77.4126 },
  ],
  'ROUTE-BPL-02': [
    { lat: 23.2750, lng: 77.3800 },
    { lat: 23.2700, lng: 77.3950 },
    { lat: 23.2650, lng: 77.4050 },
    { lat: 23.2620, lng: 77.4126 },
    { lat: 23.2599, lng: 77.4200 },
    { lat: 23.2580, lng: 77.4350 },
    { lat: 23.2600, lng: 77.4500 },
    { lat: 23.2700, lng: 77.4600 },
    { lat: 23.2800, lng: 77.4500 },
    { lat: 23.2850, lng: 77.4200 },
    { lat: 23.2800, lng: 77.4000 },
    { lat: 23.2750, lng: 77.3800 },
  ],
  'ROUTE-BPL-03': [
    { lat: 23.2400, lng: 77.3900 },
    { lat: 23.2450, lng: 77.4000 },
    { lat: 23.2520, lng: 77.4100 },
    { lat: 23.2580, lng: 77.4126 },
    { lat: 23.2640, lng: 77.4180 },
    { lat: 23.2700, lng: 77.4300 },
    { lat: 23.2750, lng: 77.4450 },
    { lat: 23.2680, lng: 77.4550 },
    { lat: 23.2550, lng: 77.4500 },
    { lat: 23.2450, lng: 77.4400 },
    { lat: 23.2380, lng: 77.4200 },
    { lat: 23.2400, lng: 77.3900 },
  ],
  'ROUTE-CITY-01': [
    { lat: 23.2800, lng: 77.4500 },
    { lat: 23.2900, lng: 77.4600 },
    { lat: 23.3000, lng: 77.4700 },
    { lat: 23.3100, lng: 77.4750 },
    { lat: 23.3050, lng: 77.4600 },
    { lat: 23.2950, lng: 77.4500 },
    { lat: 23.2850, lng: 77.4450 },
    { lat: 23.2800, lng: 77.4500 },
  ],
  'ROUTE-CITY-02': [
    { lat: 23.2300, lng: 77.4600 },
    { lat: 23.2400, lng: 77.4700 },
    { lat: 23.2500, lng: 77.4800 },
    { lat: 23.2600, lng: 77.4750 },
    { lat: 23.2550, lng: 77.4600 },
    { lat: 23.2450, lng: 77.4500 },
    { lat: 23.2300, lng: 77.4600 },
  ],
}

for (const [routeId, waypoints] of Object.entries(ROUTES)) {
  registerRoute(routeId, waypoints)
}

const vehicleState = {}
let interval = null

function mapVehicle(row) {
  return {
    _id:             row.id || row._id,
    name:            row.name,
    vehicleId:       row.vehicle_id || row.vehicleId,
    status:          row.status,
    latitude:        row.latitude,
    longitude:       row.longitude,
    assignedRouteId: row.assigned_route_id || row.assignedRouteId || null,
  }
}

function initVehicleState(vehicle, routeId) {
  const isStationaryIdle = vehicle.status === 'idle' && !vehicle.assignedRouteId
  vehicleState[vehicle._id.toString()] = {
    vehicle,
    routeId: isStationaryIdle ? null : routeId,
    waypointIndex: 0,
    progress: 0,
    baseSpeed: 36 + Math.random() * 22,
    currentSpeed: isStationaryIdle ? 0 : 42,
    stopTicksRemaining: 0,
    ticksSinceStop: 0,
  }
}

function interpolate(wp1, wp2, t) {
  return {
    lat: wp1.lat + (wp2.lat - wp1.lat) * t,
    lng: wp1.lng + (wp2.lng - wp1.lng) * t,
  }
}

function computeHeading(wp1, wp2) {
  const dLng = wp2.lng - wp1.lng
  const dLat = wp2.lat - wp1.lat
  return ((Math.atan2(dLng, dLat) * 180) / Math.PI + 360) % 360
}

async function tick() {
  const STEP_SIZE = 0.16

  for (const [, state] of Object.entries(vehicleState)) {
    const { vehicle, routeId } = state

    // Stationary idle vehicle (no assigned route) emits gentle idle heartbeat
    if (!routeId || !ROUTES[routeId]) {
      if (vehicle.latitude != null && vehicle.longitude != null) {
        try {
          await processLocation(vehicle, vehicle.latitude, vehicle.longitude, 0, 0, null, 'idle')
        } catch (err) {
          console.error(`[Simulator] Error processing stationary ${vehicle.name}:`, err.message)
        }
      }
      continue
    }

    const waypoints = ROUTES[routeId]
    const totalWps = waypoints.length
    const currentIdx = state.waypointIndex
    const nextIdx = (currentIdx + 1) % totalWps
    const current = waypoints[currentIdx]
    const next = waypoints[nextIdx]

    // Simulate brief realistic delivery/traffic stops
    if (state.stopTicksRemaining > 0) {
      state.stopTicksRemaining -= 1
      state.currentSpeed = 0
      const pos = interpolate(current, next, Math.min(state.progress, 1))
      const heading = computeHeading(current, next)
      try {
        await processLocation(vehicle, pos.lat, pos.lng, 0, heading, null, 'idle')
      } catch (err) {
        console.error(`[Simulator] Error processing stop ${vehicle.name}:`, err.message)
      }
      continue
    }

    state.ticksSinceStop += 1
    state.progress += STEP_SIZE

    if (state.progress >= 1) {
      state.progress -= 1
      state.waypointIndex = nextIdx
      // Trigger occasional short stop at waypoint (~15% chance after >= 10 ticks)
      if (state.ticksSinceStop >= 10 && Math.random() < 0.15) {
        state.stopTicksRemaining = 3
        state.ticksSinceStop = 0
      }
    }

    // Smooth speed fluctuation around baseSpeed
    const delta = (Math.random() - 0.5) * 6
    state.currentSpeed = Math.round(Math.max(24, Math.min(68, state.baseSpeed + delta)))

    const pos = interpolate(waypoints[state.waypointIndex], waypoints[(state.waypointIndex + 1) % totalWps], Math.min(state.progress, 1))
    const heading = computeHeading(waypoints[state.waypointIndex], waypoints[(state.waypointIndex + 1) % totalWps])

    try {
      await processLocation(vehicle, pos.lat, pos.lng, state.currentSpeed, heading, null, 'active')
    } catch (err) {
      console.error(`[Simulator] Error processing ${vehicle.name}:`, err.message)
    }
  }
}

function startSimulator(vehicles) {
  if (interval) {
    console.log('[Simulator] Already running')
    return
  }

  const intervalMs = parseInt(process.env.SIMULATION_INTERVAL_MS || '2500', 10)
  const routeIds = Object.keys(ROUTES)
  let routeIndex = 0

  for (const rawVehicle of vehicles) {
    const vehicle = mapVehicle(rawVehicle)
    if (vehicle.status === 'offline') continue

    const routeId =
      vehicle.assignedRouteId && ROUTES[vehicle.assignedRouteId]
        ? vehicle.assignedRouteId
        : vehicle.status === 'idle'
          ? null
          : routeIds[routeIndex % routeIds.length]

    initVehicleState(vehicle, routeId)
    routeIndex++
  }

  interval = setInterval(tick, intervalMs)
  console.log(`[Simulator] Started — ${Object.keys(vehicleState).length} vehicles, interval ${intervalMs}ms`)
}

function stopSimulator() {
  if (interval) {
    clearInterval(interval)
    interval = null
    console.log('[Simulator] Stopped')
  }
}

function isRunning() {
  return interval !== null
}

module.exports = { startSimulator, stopSimulator, isRunning, ROUTES }
