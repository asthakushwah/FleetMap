/**
 * dashboardController.js — Aggregate stats from Supabase.
 */
const { supabase } = require('../models/db')

exports.getStats = async (req, res, next) => {
  try {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const todayISO = today.toISOString()

    const [
      vehiclesRes,
      geofencesRes,
      vehiclesInsideRes,
      eventsTodayRes,
      recentEventsRes,
      vehicleActivityRes,
      deviationsTodayRes,
    ] = await Promise.all([
      supabase.from('vehicles').select('status'),
      supabase.from('geofences').select('enabled'),
      supabase.from('vehicle_geofence_states').select('id', { count: 'exact' }).eq('is_inside', true),
      supabase.from('geofence_events').select('id', { count: 'exact' }).gte('timestamp', todayISO),
      supabase.from('geofence_events').select('*').order('timestamp', { ascending: false }).limit(6),
      supabase.from('vehicles').select('*').order('last_update', { ascending: false }).limit(10),
      supabase.from('route_deviations').select('id', { count: 'exact' }).gte('timestamp', todayISO),
    ])

    // Check for errors
    for (const r of [vehiclesRes, geofencesRes, vehiclesInsideRes, eventsTodayRes, recentEventsRes, vehicleActivityRes, deviationsTodayRes]) {
      if (r.error) throw r.error
    }

    const vehicles = vehiclesRes.data || []
    const geofences = geofencesRes.data || []

    const fromDbVehicle = (row) => ({
      _id: row.id, name: row.name, registrationNumber: row.registration_number,
      status: row.status, speed: row.speed, lastUpdate: row.last_update,
    })
    const fromDbEvent = (row) => ({
      _id: row.id, vehicleId: row.vehicle_id, vehicleName: row.vehicle_name,
      geofenceId: row.geofence_id, geofenceName: row.geofence_name,
      eventType: row.event_type, timestamp: row.timestamp,
    })

    res.json({
      success: true,
      data: {
        vehicles: {
          total:   vehicles.length,
          active:  vehicles.filter((v) => v.status === 'active').length,
          idle:    vehicles.filter((v) => v.status === 'idle').length,
          offline: vehicles.filter((v) => v.status === 'offline').length,
        },
        geofences: {
          total:          geofences.length,
          enabled:        geofences.filter((g) => g.enabled).length,
          vehiclesInside: vehiclesInsideRes.count || 0,
        },
        events: { today: eventsTodayRes.count || 0 },
        deviations: { today: deviationsTodayRes.count || 0 },
        recentEvents:    (recentEventsRes.data || []).map(fromDbEvent),
        vehicleActivity: (vehicleActivityRes.data || []).map(fromDbVehicle),
      },
    })
  } catch (err) { next(err) }
}
