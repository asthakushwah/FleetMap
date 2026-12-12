/**
 * routeService.js — Genuine point-to-segment route deviation detection.
 */
const { supabase } = require('../models/db')
const { haversineDistance } = require('../utils/haversine')
const { pointToSegmentDistance } = require('../utils/geometry')
const sseService = require('./sseService')
const { createAlert } = require('./alertService')

const deviationState = {}
const THRESHOLD = parseInt(process.env.ROUTE_DEVIATION_THRESHOLD_METERS || '300', 10)
const routeRegistry = {}

/**
 * Compute minimum distance in meters from (lat, lng) to any segment along waypoints.
 */
function distanceToRoute(lat, lng, waypoints) {
  if (!waypoints || waypoints.length === 0) return Infinity
  if (waypoints.length === 1) {
    return haversineDistance(lat, lng, waypoints[0].lat, waypoints[0].lng)
  }

  let minDist = Infinity
  for (let i = 0; i < waypoints.length - 1; i++) {
    const d = pointToSegmentDistance(lat, lng, waypoints[i], waypoints[i + 1])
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

async function checkRouteDeviation(vehicle, lat, lng, io = null) {
  const waypoints = getRoute(vehicle.assignedRouteId)
  if (!waypoints || waypoints.length === 0) return

  const vehicleDbId = vehicle._id || vehicle.id
  if (!vehicleDbId) return

  const dist = distanceToRoute(lat, lng, waypoints)
  const vehicleKey = vehicleDbId.toString()
  const wasDeviating = deviationState[vehicleKey] || false

  if (dist > THRESHOLD && !wasDeviating) {
    deviationState[vehicleKey] = true
    const { data: deviation } = await supabase
      .from('route_deviations')
      .insert({
        vehicle_id:          vehicleDbId,
        vehicle_name:        vehicle.name,
        route_id:            vehicle.assignedRouteId,
        distance_from_route: dist,
        vehicle_lat:         lat,
        vehicle_lng:         lng,
      })
      .select()
      .single()

    if (deviation) {
      const payload = {
        _id:               deviation.id,
        vehicleId:         vehicleDbId,
        vehicleName:       vehicle.name,
        routeId:           vehicle.assignedRouteId,
        distanceFromRoute: dist,
        timestamp:         deviation.timestamp,
      }
      sseService.broadcast('route:deviation', payload)
      if (io) io.emit('route:deviation', payload)

      await createAlert({
        vehicleId:   vehicleDbId,
        vehicleCode: vehicle.vehicle_id || vehicle.vehicleId || null,
        vehicleName: vehicle.name,
        eventType:   'route_deviation',
        severity:    'warning',
        title:       `Route Deviation (${vehicle.assignedRouteId})`,
        description: `${vehicle.name} deviated ${Math.round(dist)}m from corridor ${vehicle.assignedRouteId}`,
        latitude:    lat,
        longitude:   lng,
        extra:       { routeId: vehicle.assignedRouteId, distanceFromRoute: Math.round(dist) },
      })
    }
  } else if (dist <= THRESHOLD && wasDeviating) {
    deviationState[vehicleKey] = false
    await supabase
      .from('route_deviations')
      .update({ resolved: true })
      .eq('vehicle_id', vehicleDbId)
      .eq('resolved', false)
  }
}

module.exports = { checkRouteDeviation, distanceToRoute, registerRoute, getRoute }
