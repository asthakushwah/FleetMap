/**
 * geofenceService.js — Core geofencing detection engine using Supabase.
 *
 * ALGORITHM (unchanged from MongoDB version):
 * 1. Fetch all enabled geofences.
 * 2. For each geofence, compute distance using Haversine formula.
 * 3. Load previous inside/outside state from vehicle_geofence_states table.
 * 4. If first time: record state, emit NO event (no false positives on restart).
 * 5. If outside→inside: create ENTER event, broadcast via Socket.IO.
 * 6. If inside→outside: create EXIT event, broadcast via Socket.IO.
 * 7. If unchanged: do nothing.
 * 8. Update stored state.
 */
const { supabase } = require('../models/db')
const { isInsideGeofence } = require('../utils/haversine')

async function processLocationUpdate(vehicle, lat, lng, io) {
  // Validate coordinates
  if (lat == null || lng == null || isNaN(lat) || isNaN(lng)) return []
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return []

  // Fetch all enabled geofences
  const { data: geofences, error: gfError } = await supabase
    .from('geofences').select('*').eq('enabled', true)
  if (gfError) { console.error('[GeofenceService]', gfError.message); return [] }

  const newEvents = []

  for (const geofence of (geofences || [])) {
    const { isInside, distance } = isInsideGeofence(
      lat, lng,
      geofence.latitude, geofence.longitude,
      geofence.radius
    )

    // Look up existing state for this vehicle+geofence pair
    const { data: stateRows } = await supabase
      .from('vehicle_geofence_states')
      .select('*')
      .eq('vehicle_id', vehicle._id)
      .eq('geofence_id', geofence.id)
      .limit(1)

    const existingState = stateRows && stateRows.length > 0 ? stateRows[0] : null

    if (existingState === null) {
      // First observation — record state, no event
      await supabase.from('vehicle_geofence_states').upsert({
        vehicle_id:   vehicle._id,
        geofence_id:  geofence.id,
        is_inside:    isInside,
        last_checked: new Date().toISOString(),
      }, { onConflict: 'vehicle_id,geofence_id' })
      continue
    }

    const wasInside = existingState.is_inside

    if (!wasInside && isInside) {
      // ENTER transition
      const { data: event, error: evErr } = await supabase
        .from('geofence_events')
        .insert({
          vehicle_id:           vehicle._id,
          vehicle_name:         vehicle.name,
          geofence_id:          geofence.id,
          geofence_name:        geofence.name,
          event_type:           'ENTER',
          latitude:             lat,
          longitude:            lng,
          distance_from_center: distance,
        })
        .select().single()

      if (!evErr && event) {
        newEvents.push(event)
        if (io) {
          io.emit('geofence:enter', {
            _id:               event.id,
            vehicleId:         vehicle._id,
            vehicleName:       vehicle.name,
            geofenceId:        geofence.id,
            geofenceName:      geofence.name,
            eventType:         'ENTER',
            timestamp:         event.timestamp,
            latitude:          lat,
            longitude:         lng,
            distanceFromCenter: distance,
          })
        }
      }

    } else if (wasInside && !isInside) {
      // EXIT transition
      const { data: event, error: evErr } = await supabase
        .from('geofence_events')
        .insert({
          vehicle_id:           vehicle._id,
          vehicle_name:         vehicle.name,
          geofence_id:          geofence.id,
          geofence_name:        geofence.name,
          event_type:           'EXIT',
          latitude:             lat,
          longitude:            lng,
          distance_from_center: distance,
        })
        .select().single()

      if (!evErr && event) {
        newEvents.push(event)
        if (io) {
          io.emit('geofence:exit', {
            _id:               event.id,
            vehicleId:         vehicle._id,
            vehicleName:       vehicle.name,
            geofenceId:        geofence.id,
            geofenceName:      geofence.name,
            eventType:         'EXIT',
            timestamp:         event.timestamp,
            latitude:          lat,
            longitude:         lng,
            distanceFromCenter: distance,
          })
        }
      }
    }

    // Always update state
    await supabase.from('vehicle_geofence_states').upsert({
      vehicle_id:   vehicle._id,
      geofence_id:  geofence.id,
      is_inside:    isInside,
      last_checked: new Date().toISOString(),
    }, { onConflict: 'vehicle_id,geofence_id' })
  }

  return newEvents
}

module.exports = { processLocationUpdate }
