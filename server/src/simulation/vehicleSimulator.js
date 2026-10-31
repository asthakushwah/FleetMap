/**
 * vehicleSimulator.js — Vehicle movement simulator (Supabase version).
 * Routes and tick logic unchanged. Vehicle objects are mapped from Supabase rows.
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
let ioRef = null

function mapVehicle(row) {
  // Normalize Supabase row to internal vehicle object
  return {
    _id:            row.id || row._id,
    name:           row.name,
    vehicleId:      row.vehicle_id || row.vehicleId,
    status:         row.status,
    assignedRouteId: row.assigned_route_id || row.assignedRouteId || null,
  }
}

function initVehicleState(vehicle, routeId) {
  vehicleState[vehicle._id.toString()] = {
    vehicle,
    routeId,
    waypointIndex: 0,
    progress: 0,
    speed: 40 + Math.random() * 30,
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
  return ((Math.atan2(dLng, dLat) * 180 / Math.PI) + 360) % 360
}

async function tick() {
  const STEP_SIZE = 0.4
  for (const [, state] of Object.entries(vehicleState)) {
    const { vehicle, routeId, speed } = state
    const waypoints = ROUTES[routeId]
    if (!waypoints) continue

    const totalWps = waypoints.length
    const currentIdx = state.waypointIndex
    const nextIdx = (currentIdx + 1) % totalWps
    const current = waypoints[currentIdx]
    const next = waypoints[nextIdx]

    state.progress += STEP_SIZE
    if (state.progress >= 1) {
      state.progress -= 1
      state.waypointIndex = nextIdx
    }

    const pos = interpolate(current, next, Math.min(state.progress, 1))
    const heading = computeHeading(current, next)

    try {
      await processLocation(vehicle, pos.lat, pos.lng, speed, heading, ioRef)
    } catch (err) {
      console.error(`[Simulator] Error processing ${vehicle.name}:`, err.message)
    }
  }
}

function startSimulator(vehicles, io) {
  if (interval) {
    console.log('[Simulator] Already running')
    return
  }
  ioRef = io
  const intervalMs = parseInt(process.env.SIMULATION_INTERVAL_MS || '2000', 10)
  const routeIds = Object.keys(ROUTES)
  let routeIndex = 0

  for (const rawVehicle of vehicles) {
    const vehicle = mapVehicle(rawVehicle)
    if (vehicle.status === 'offline') continue
    const routeId = vehicle.assignedRouteId && ROUTES[vehicle.assignedRouteId]
      ? vehicle.assignedRouteId
      : routeIds[routeIndex % routeIds.length]
    initVehicleState(vehicle, routeId)
    routeIndex++
  }

  interval = setInterval(tick, intervalMs)
  console.log(`[Simulator] Started — ${Object.keys(vehicleState).length} vehicles, interval ${intervalMs}ms`)
}

function stopSimulator() {
  if (interval) { clearInterval(interval); interval = null; console.log('[Simulator] Stopped') }
}

function isRunning() { return interval !== null }

module.exports = { startSimulator, stopSimulator, isRunning, ROUTES }
