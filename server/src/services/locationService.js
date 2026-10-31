/**
 * locationService.js — Processes vehicle location updates using Supabase.
 */
const { supabase } = require('../models/db')
const { processLocationUpdate } = require('./geofenceService')
const { checkRouteDeviation } = require('./routeService')

async function processLocation(vehicleIdOrDoc, lat, lng, speed, heading, io) {
  let vehicle

  // Accept either a UUID string or an already-loaded vehicle object
  if (typeof vehicleIdOrDoc === 'string') {
    const { data, error } = await supabase
      .from('vehicles').select('*').eq('id', vehicleIdOrDoc).single()
    if (error || !data) {
      console.warn('[LocationService] Vehicle not found:', vehicleIdOrDoc)
      return
    }
    vehicle = { _id: data.id, name: data.name, assignedRouteId: data.assigned_route_id, ...data }
  } else {
    vehicle = vehicleIdOrDoc
  }

  if (!vehicle) return

  // 1. Update vehicle location in Supabase
  const newStatus = speed > 0 ? 'active' : (vehicle.status || 'idle')
  const { error: updateError } = await supabase
    .from('vehicles')
    .update({
      latitude:    lat,
      longitude:   lng,
      speed:       speed || 0,
      heading:     heading || 0,
      status:      newStatus,
      last_update: new Date().toISOString(),
    })
    .eq('id', vehicle._id)

  if (updateError) {
    console.error('[LocationService] Update error:', updateError.message)
    return
  }

  vehicle.status = newStatus

  // 2. Broadcast location to Socket.IO clients
  if (io) {
    io.emit('vehicle:location', {
      vehicleId:      vehicle._id,
      vehicleFleetId: vehicle.vehicle_id || vehicle.vehicleId,
      name:           vehicle.name,
      latitude:       lat,
      longitude:      lng,
      speed:          speed || 0,
      heading:        heading || 0,
      status:         newStatus,
      timestamp:      new Date().toISOString(),
    })
  }

  // 3. Run geofence detection
  await processLocationUpdate(vehicle, lat, lng, io)

  // 4. Check route deviation
  const routeId = vehicle.assigned_route_id || vehicle.assignedRouteId
  if (routeId) {
    vehicle.assignedRouteId = routeId
    await checkRouteDeviation(vehicle, lat, lng, io)
  }
}

module.exports = { processLocation }
