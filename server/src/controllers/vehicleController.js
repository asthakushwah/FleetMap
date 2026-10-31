/**
 * vehicleController.js — Vehicle CRUD using Supabase.
 */
const { supabase } = require('../models/db')
const { z } = require('zod')

const vehicleSchema = z.object({
  vehicleId:          z.string().min(1),
  name:               z.string().min(1),
  registrationNumber: z.string().min(1),
  vehicleType:        z.enum(['truck', 'van', 'car', 'motorcycle', 'bus']).optional(),
  status:             z.enum(['active', 'idle', 'offline']).optional(),
  latitude:           z.number().optional(),
  longitude:          z.number().optional(),
})

const patchSchema = vehicleSchema.partial()

// Map camelCase API fields to snake_case DB columns
function toDb(obj) {
  const map = {
    vehicleId:          'vehicle_id',
    name:               'name',
    registrationNumber: 'registration_number',
    vehicleType:        'vehicle_type',
    status:             'status',
    latitude:           'latitude',
    longitude:          'longitude',
    speed:              'speed',
    heading:            'heading',
    assignedRouteId:    'assigned_route_id',
    lastUpdate:         'last_update',
  }
  const result = {}
  for (const [key, val] of Object.entries(obj)) {
    if (map[key]) result[map[key]] = val
  }
  return result
}

// Map snake_case DB row to camelCase API response
function fromDb(row) {
  if (!row) return null
  return {
    _id:                row.id,
    vehicleId:          row.vehicle_id,
    name:               row.name,
    registrationNumber: row.registration_number,
    vehicleType:        row.vehicle_type,
    status:             row.status,
    latitude:           row.latitude,
    longitude:          row.longitude,
    speed:              row.speed,
    heading:            row.heading,
    assignedRouteId:    row.assigned_route_id,
    lastUpdate:         row.last_update,
    createdAt:          row.created_at,
    updatedAt:          row.updated_at,
  }
}

exports.getAll = async (req, res, next) => {
  try {
    const { status, search } = req.query
    let query = supabase.from('vehicles').select('*').order('name')
    if (status) query = query.eq('status', status)
    if (search) {
      query = query.or(
        `name.ilike.%${search}%,vehicle_id.ilike.%${search}%,registration_number.ilike.%${search}%`
      )
    }
    const { data, error } = await query
    if (error) throw error
    res.json({ success: true, data: data.map(fromDb), total: data.length })
  } catch (err) { next(err) }
}

exports.getById = async (req, res, next) => {
  try {
    const { data, error } = await supabase
      .from('vehicles').select('*').eq('id', req.params.id).single()
    if (error || !data) return res.status(404).json({ success: false, message: 'Vehicle not found' })
    res.json({ success: true, data: fromDb(data) })
  } catch (err) { next(err) }
}

exports.create = async (req, res, next) => {
  try {
    const parsed = vehicleSchema.parse(req.body)
    const { data, error } = await supabase
      .from('vehicles').insert(toDb(parsed)).select().single()
    if (error) throw error
    res.status(201).json({ success: true, data: fromDb(data) })
  } catch (err) {
    if (err.name === 'ZodError') return res.status(400).json({ success: false, message: err.errors })
    next(err)
  }
}

exports.update = async (req, res, next) => {
  try {
    const parsed = patchSchema.parse(req.body)
    const { data, error } = await supabase
      .from('vehicles').update(toDb(parsed)).eq('id', req.params.id).select().single()
    if (error || !data) return res.status(404).json({ success: false, message: 'Vehicle not found' })
    res.json({ success: true, data: fromDb(data) })
  } catch (err) {
    if (err.name === 'ZodError') return res.status(400).json({ success: false, message: err.errors })
    next(err)
  }
}

exports.delete = async (req, res, next) => {
  try {
    const { error } = await supabase.from('vehicles').delete().eq('id', req.params.id)
    if (error) throw error
    res.json({ success: true, message: 'Vehicle deleted' })
  } catch (err) { next(err) }
}

exports.getHistory = async (req, res, next) => {
  try {
    const { limit = 50, page = 1 } = req.query
    const from = (parseInt(page) - 1) * parseInt(limit)
    const to = from + parseInt(limit) - 1
    const { data, error } = await supabase
      .from('geofence_events')
      .select('*')
      .eq('vehicle_id', req.params.id)
      .order('timestamp', { ascending: false })
      .range(from, to)
    if (error) throw error
    res.json({ success: true, data: data.map(fromDbEvent) })
  } catch (err) { next(err) }
}

function fromDbEvent(row) {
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

exports.fromDb = fromDb
exports.toDb = toDb
