/**
 * eventController.js — Geofence event query handlers using Supabase.
 */
const { supabase } = require('../models/db')

function fromDb(row) {
  return {
    _id:               row.id,
    vehicleId:         row.vehicle_id,
    vehicleName:       row.vehicle_name,
    geofenceId:        row.geofence_id,
    geofenceName:      row.geofence_name,
    eventType:         row.event_type,
    latitude:          row.latitude,
    longitude:         row.longitude,
    distanceFromCenter: row.distance_from_center,
    timestamp:         row.timestamp,
  }
}

exports.getAll = async (req, res, next) => {
  try {
    const { eventType, vehicleId, geofenceId, limit = 50, page = 1 } = req.query
    const lim  = Math.min(parseInt(limit), 200)
    const from = (parseInt(page) - 1) * lim
    const to   = from + lim - 1

    let query = supabase
      .from('geofence_events')
      .select('*', { count: 'exact' })
      .order('timestamp', { ascending: false })
      .range(from, to)

    if (eventType && ['ENTER', 'EXIT'].includes(eventType)) query = query.eq('event_type', eventType)
    if (vehicleId)  query = query.eq('vehicle_id', vehicleId)
    if (geofenceId) query = query.eq('geofence_id', geofenceId)

    const { data, error, count } = await query
    if (error) throw error
    res.json({
      success: true,
      data: data.map(fromDb),
      total: count,
      page: parseInt(page),
      limit: lim,
    })
  } catch (err) { next(err) }
}

exports.getById = async (req, res, next) => {
  try {
    const { data, error } = await supabase
      .from('geofence_events').select('*').eq('id', req.params.id).single()
    if (error || !data) return res.status(404).json({ success: false, message: 'Event not found' })
    res.json({ success: true, data: fromDb(data) })
  } catch (err) { next(err) }
}
