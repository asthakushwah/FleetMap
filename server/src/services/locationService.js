/**
 * locationService.js — Production telemetry ingestion pipeline.
 *
 * Updates vehicle state in Supabase, records location history, detects status
 * transitions, broadcasts SSE events, and evaluates geofence & route rules.
 */
const { supabase } = require('../models/db')
const { processLocationUpdate } = require('./geofenceService')
const { checkRouteDeviation } = require('./routeService')
const { recordLocation } = require('./historyService')
const { createAlert } = require('./alertService')
const sseService = require('./sseService')

async function processLocation(vehicleIdOrDoc, lat, lng, speed, heading, io = null, explicitStatus = null) {
  let vehicle

  if (typeof vehicleIdOrDoc === 'string') {
    const { data, error } = await supabase
      .from('vehicles')
      .select('*')
      .eq('id', vehicleIdOrDoc)
      .single()
    if (error || !data) {
      console.warn('[LocationService] Vehicle not found:', vehicleIdOrDoc)
      return null
    }
    vehicle = { _id: data.id, name: data.name, assignedRouteId: data.assigned_route_id, ...data }
  } else {
    vehicle = vehicleIdOrDoc
    if (!vehicle._id && vehicle.id) vehicle._id = vehicle.id
  }

  if (!vehicle || !vehicle._id) return null

  const previousStatus = vehicle.status || 'offline'
  const numericSpeed = Number(speed || 0)
  const newStatus = explicitStatus || (numericSpeed > 0 ? 'active' : 'idle')
  const nowIso = new Date().toISOString()

  const { error: updateError } = await supabase
    .from('vehicles')
    .update({
      latitude:    lat,
      longitude:   lng,
      speed:       numericSpeed,
      heading:     Number(heading || 0),
      status:      newStatus,
      last_update: nowIso,
    })
    .eq('id', vehicle._id)

  if (updateError) {
    console.error('[LocationService] Update error:', updateError.message)
    return null
  }

  vehicle.status = newStatus
  vehicle.latitude = lat
  vehicle.longitude = lng
  vehicle.speed = numericSpeed
  vehicle.heading = Number(heading || 0)

  // Record location history breadcrumb
  await recordLocation(vehicle._id, {
    latitude: lat,
    longitude: lng,
    speed: numericSpeed,
    heading: vehicle.heading,
    status: newStatus,
    timestamp: nowIso,
  })

  // Broadcast live position via SSE (and legacy io if provided)
  const locationPayload = {
    vehicleId:      vehicle._id,
    vehicleFleetId: vehicle.vehicle_id || vehicle.vehicleId,
    name:           vehicle.name,
    latitude:       lat,
    longitude:      lng,
    speed:          numericSpeed,
    heading:        vehicle.heading,
    status:         newStatus,
    timestamp:      nowIso,
  }

  sseService.broadcast('vehicle:location', locationPayload)
  if (io) io.emit('vehicle:location', locationPayload)

  // Broadcast status transition + create alert when a vehicle goes offline
  if (previousStatus !== newStatus) {
    const statusPayload = {
      vehicleId:      vehicle._id,
      vehicleFleetId: vehicle.vehicle_id || vehicle.vehicleId,
      name:           vehicle.name,
      previousStatus,
      status:         newStatus,
      timestamp:      nowIso,
    }
    sseService.broadcast('vehicle:status', statusPayload)
    if (io) io.emit('vehicle:status', statusPayload)

    if (newStatus === 'offline') {
      await createAlert({
        vehicleId:   vehicle._id,
        vehicleCode: vehicle.vehicle_id || vehicle.vehicleId || null,
        vehicleName: vehicle.name,
        eventType:   'vehicle_offline',
        severity:    'critical',
        title:       `Vehicle Signal Lost`,
        description: `${vehicle.name} transitioned to offline at ${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        latitude:    lat,
        longitude:   lng,
      })
    }
  }

  // Evaluate point-in-polygon geofence rules
  await processLocationUpdate(vehicle, lat, lng, io)

  // Evaluate genuine route deviation
  const routeId = vehicle.assigned_route_id || vehicle.assignedRouteId
  if (routeId) {
    vehicle.assignedRouteId = routeId
    await checkRouteDeviation(vehicle, lat, lng, io)
  }

  return locationPayload
}

module.exports = { processLocation }
