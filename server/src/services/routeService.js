/**
 * routeService.js — Route deviation detection using Supabase.
 */
const { supabase } = require('../models/db')
const { haversineDistance } = require('../utils/haversine')

const deviationState = {}
const THRESHOLD = parseInt(process.env.ROUTE_DEVIATION_THRESHOLD_METERS || '300', 10)
let routeRegistry = {}

function distanceToRoute(lat, lng, waypoints) {
  if (!waypoints || waypoints.length === 0) return Infinity
  let minDist = Infinity
  for (const wp of waypoints) {
    const d = haversineDistance(lat, lng, wp.lat, wp.lng)
    if (d < minDist) minDist = d
  }
  return minDist
}

function registerRoute(routeId, waypoints) {
  routeRegistry[routeId] = waypoints
}

function getRoute(routeId) {
  return routeRegistry[routeId] || null
}

async function checkRouteDeviation(vehicle, lat, lng, io) {
  const waypoints = getRoute(vehicle.assignedRouteId)
  if (!waypoints || waypoints.length === 0) return

  const dist = distanceToRoute(lat, lng, waypoints)
  const vehicleKey = vehicle._id.toString()
  const wasDeviating = deviationState[vehicleKey] || false

  if (dist > THRESHOLD && !wasDeviating) {
    deviationState[vehicleKey] = true
    const { data: deviation } = await supabase
      .from('route_deviations')
      .insert({
        vehicle_id:          vehicle._id,
        vehicle_name:        vehicle.name,
        route_id:            vehicle.assignedRouteId,
        distance_from_route: dist,
        vehicle_lat:         lat,
        vehicle_lng:         lng,
      })
      .select().single()

    if (io && deviation) {
      io.emit('route:deviation', {
        _id:              deviation.id,
        vehicleId:        vehicle._id,
        vehicleName:      vehicle.name,
        routeId:          vehicle.assignedRouteId,
        distanceFromRoute: dist,
        timestamp:        deviation.timestamp,
      })
    }

  } else if (dist <= THRESHOLD && wasDeviating) {
    deviationState[vehicleKey] = false
    await supabase
      .from('route_deviations')
      .update({ resolved: true })
      .eq('vehicle_id', vehicle._id)
      .eq('resolved', false)
  }
}

module.exports = { checkRouteDeviation, distanceToRoute, registerRoute, getRoute }
