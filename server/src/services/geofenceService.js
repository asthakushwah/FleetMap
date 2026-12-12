/**
 * geofenceService.js — Core point-in-polygon geofencing engine using Supabase.
 *
 * Evaluates polygon boundaries via ray-casting, respects monitorEntry/monitorExit
 * settings, prevents duplicate ENTER/EXIT events using `vehicle_geofence_states`,
 * persists events and alerts, and broadcasts updates via SSE.
 */
const { supabase } = require('../models/db')
const { haversineDistance } = require('../utils/haversine')
const { isPointInPolygon, circleToPolygon, normalizePolygon } = require('../utils/geometry')
const sseService = require('./sseService')
const { createAlert } = require('./alertService')

function extractGeofenceConfig(geofence) {
  let polygon = null
  let monitorEntry = geofence.monitor_entry !== undefined ? Boolean(geofence.monitor_entry) : true
  let monitorExit = geofence.monitor_exit !== undefined ? Boolean(geofence.monitor_exit) : true

  if (Array.isArray(geofence.polygon_coordinates) && geofence.polygon_coordinates.length >= 3) {
    polygon = normalizePolygon(geofence.polygon_coordinates)
  }
  if (geofence.description && geofence.description.startsWith('{')) {
    try {
      const parsed = JSON.parse(geofence.description)
      if (!polygon && Array.isArray(parsed.vertices) && parsed.vertices.length >= 3) {
        polygon = normalizePolygon(parsed.vertices)
      }
      if (typeof parsed.monitorEntry === 'boolean') monitorEntry = parsed.monitorEntry
      if (typeof parsed.monitorExit === 'boolean') monitorExit = parsed.monitorExit
    } catch {
      // fall through
    }
  }
  if (!polygon) {
    polygon = circleToPolygon(geofence.latitude, geofence.longitude, geofence.radius || 500, 16)
  }

  return { polygon, monitorEntry, monitorExit }
}

async function processLocationUpdate(vehicle, lat, lng, io = null) {
  if (lat == null || lng == null || Number.isNaN(Number(lat)) || Number.isNaN(Number(lng))) {
    return []
  }
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return []
  }

  const vehicleDbId = vehicle._id || vehicle.id
  if (!vehicleDbId) return []

  const { data: geofences, error: gfError } = await supabase
    .from('geofences')
    .select('*')
    .eq('enabled', true)

  if (gfError) {
    console.error('[GeofenceService]', gfError.message)
    return []
  }

  const newEvents = []

  for (const geofence of geofences || []) {
    const { polygon, monitorEntry, monitorExit } = extractGeofenceConfig(geofence)
    const isInside = isPointInPolygon(lat, lng, polygon)
    const distance = haversineDistance(lat, lng, geofence.latitude, geofence.longitude)

    const { data: stateRows } = await supabase
      .from('vehicle_geofence_states')
      .select('*')
      .eq('vehicle_id', vehicleDbId)
      .eq('geofence_id', geofence.id)
      .limit(1)

    const existingState = stateRows && stateRows.length > 0 ? stateRows[0] : null

    if (existingState === null) {
      await supabase.from('vehicle_geofence_states').upsert(
        {
          vehicle_id:   vehicleDbId,
          geofence_id:  geofence.id,
          is_inside:    isInside,
          last_checked: new Date().toISOString(),
        },
        { onConflict: 'vehicle_id,geofence_id' }
      )
      continue
    }

    const wasInside = existingState.is_inside
    let transition = null
    if (!wasInside && isInside && monitorEntry) transition = 'ENTER'
    else if (wasInside && !isInside && monitorExit) transition = 'EXIT'

    if (transition) {
      const { data: event, error: evErr } = await supabase
        .from('geofence_events')
        .insert({
          vehicle_id:           vehicleDbId,
          vehicle_name:         vehicle.name,
          geofence_id:          geofence.id,
          geofence_name:        geofence.name,
          event_type:           transition,
          latitude:             lat,
          longitude:            lng,
          distance_from_center: distance,
        })
        .select()
        .single()

      if (!evErr && event) {
        newEvents.push(event)

        const payload = {
          _id:                event.id,
          vehicleId:          vehicleDbId,
          vehicleCode:        vehicle.vehicle_id || vehicle.vehicleId || null,
          vehicleName:        vehicle.name,
          geofenceId:         geofence.id,
          geofenceName:       geofence.name,
          eventType:          transition,
          timestamp:          event.timestamp,
          latitude:           lat,
          longitude:          lng,
          distanceFromCenter: distance,
        }

        const sseEventName = transition === 'ENTER' ? 'geofence:enter' : 'geofence:exit'
        sseService.broadcast(sseEventName, payload)
        if (io) io.emit(sseEventName, payload)

        await createAlert({
          vehicleId:    vehicleDbId,
          vehicleCode:  vehicle.vehicle_id || vehicle.vehicleId || null,
          vehicleName:  vehicle.name,
          eventType:    transition === 'ENTER' ? 'geofence_enter' : 'geofence_exit',
          severity:     transition === 'EXIT' ? 'warning' : 'info',
          title:        transition === 'ENTER' ? `Entered ${geofence.name}` : `Exited ${geofence.name}`,
          description:  `${vehicle.name} ${transition === 'ENTER' ? 'entered' : 'exited'} geofence zone "${geofence.name}"`,
          geofenceId:   geofence.id,
          geofenceName: geofence.name,
          latitude:     lat,
          longitude:    lng,
          extra:        { distanceFromCenter: Math.round(distance) },
        })
      }
    }

    if (wasInside !== isInside) {
      await supabase.from('vehicle_geofence_states').upsert(
        {
          vehicle_id:   vehicleDbId,
          geofence_id:  geofence.id,
          is_inside:    isInside,
          last_checked: new Date().toISOString(),
        },
        { onConflict: 'vehicle_id,geofence_id' }
      )
    }
  }

  return newEvents
}

module.exports = {
  processLocationUpdate,
  extractGeofencePolygon: (gf) => extractGeofenceConfig(gf).polygon,
  extractGeofenceConfig,
}
