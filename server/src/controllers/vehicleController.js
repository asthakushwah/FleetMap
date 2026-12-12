/**
 * vehicleController.js — Vehicle CRUD, driver assignment, telemetry ingestion, and trip playback.
 */
const { supabase } = require('../models/db')
const { z } = require('zod')
const { processLocation } = require('../services/locationService')
const { getLocationHistory } = require('../services/historyService')
const {
  getAllDriverAssignments,
  resolveDriverForVehicle,
  setDriverAssignment,
} = require('../services/driverService')
const { ROUTES } = require('../simulation/vehicleSimulator')

const vehicleSchema = z.object({
  vehicleId:          z.string().min(1),
  name:               z.string().min(1),
  registrationNumber: z.string().min(1),
  vehicleType:        z.enum(['truck', 'van', 'car', 'motorcycle', 'bus']).optional(),
  status:             z.enum(['active', 'idle', 'offline']).optional(),
  latitude:           z.number().min(-90).max(90).nullable().optional(),
  longitude:          z.number().min(-180).max(180).nullable().optional(),
  speed:              z.number().min(0).optional(),
  heading:            z.number().min(0).max(360).optional(),
  assignedRouteId:    z.string().nullable().optional(),
  driverName:         z.string().optional(),
  driverPhone:        z.string().optional(),
})

const patchSchema = vehicleSchema.partial()

const driverSchema = z.object({
  driverName:  z.string().trim().max(100).default(''),
  driverPhone: z.string().trim().max(40).optional().default(''),
})

const telemetrySchema = z.object({
  latitude:  z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  speed:     z.number().min(0).optional().default(0),
  heading:   z.number().min(0).max(360).optional().default(0),
  status:    z.enum(['active', 'idle', 'offline']).optional(),
})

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

function fromDb(row, assignmentMap = null) {
  if (!row) return null
  const driver = resolveDriverForVehicle(row, assignmentMap)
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
    driverName:         driver.driverName,
    driverPhone:        driver.driverPhone,
    lastUpdate:         row.last_update,
    createdAt:          row.created_at,
    updatedAt:          row.updated_at,
  }
}

exports.getAll = async (req, res, next) => {
  try {
    const { status, search } = req.query
    let query = supabase.from('vehicles').select('*').order('name')
    if (status && ['active', 'idle', 'offline'].includes(status)) {
      query = query.eq('status', status)
    }
    if (search) {
      query = query.or(
        `name.ilike.%${search}%,vehicle_id.ilike.%${search}%,registration_number.ilike.%${search}%`
      )
    }
    const [{ data, error }, assignmentMap] = await Promise.all([
      query,
      getAllDriverAssignments(),
    ])
    if (error) throw error
    res.json({
      success: true,
      data: data.map((row) => fromDb(row, assignmentMap)),
      total: data.length,
    })
  } catch (err) {
    next(err)
  }
}

exports.getById = async (req, res, next) => {
  try {
    const [{ data, error }, assignmentMap] = await Promise.all([
      supabase.from('vehicles').select('*').eq('id', req.params.id).single(),
      getAllDriverAssignments(),
    ])
    if (error || !data) {
      return res.status(404).json({ success: false, message: 'Vehicle not found' })
    }
    res.json({ success: true, data: fromDb(data, assignmentMap) })
  } catch (err) {
    next(err)
  }
}

exports.create = async (req, res, next) => {
  try {
    const parsed = vehicleSchema.parse(req.body)
    const { data, error } = await supabase
      .from('vehicles')
      .insert(toDb(parsed))
      .select()
      .single()
    if (error) throw error

    if (parsed.driverName !== undefined || parsed.driverPhone !== undefined) {
      await setDriverAssignment(data.id, {
        driverName:  parsed.driverName || '',
        driverPhone: parsed.driverPhone || '',
      })
    }

    const assignmentMap = await getAllDriverAssignments()
    res.status(201).json({ success: true, data: fromDb(data, assignmentMap) })
  } catch (err) {
    if (err.name === 'ZodError') {
      return res.status(400).json({ success: false, message: err.errors })
    }
    next(err)
  }
}

exports.update = async (req, res, next) => {
  try {
    const parsed = patchSchema.parse(req.body)
    const dbPatch = toDb(parsed)

    let data
    if (Object.keys(dbPatch).length > 0) {
      const resUpdate = await supabase
        .from('vehicles')
        .update(dbPatch)
        .eq('id', req.params.id)
        .select()
        .single()
      if (resUpdate.error || !resUpdate.data) {
        return res.status(404).json({ success: false, message: 'Vehicle not found' })
      }
      data = resUpdate.data
    } else {
      const resGet = await supabase.from('vehicles').select('*').eq('id', req.params.id).single()
      if (resGet.error || !resGet.data) {
        return res.status(404).json({ success: false, message: 'Vehicle not found' })
      }
      data = resGet.data
    }

    if (parsed.driverName !== undefined || parsed.driverPhone !== undefined) {
      await setDriverAssignment(req.params.id, {
        driverName:  parsed.driverName ?? '',
        driverPhone: parsed.driverPhone ?? '',
      })
    }

    const assignmentMap = await getAllDriverAssignments()
    res.json({ success: true, data: fromDb(data, assignmentMap) })
  } catch (err) {
    if (err.name === 'ZodError') {
      return res.status(400).json({ success: false, message: err.errors })
    }
    next(err)
  }
}

exports.assignDriver = async (req, res, next) => {
  try {
    const parsed = driverSchema.parse(req.body)
    const { data, error } = await supabase
      .from('vehicles')
      .select('*')
      .eq('id', req.params.id)
      .single()

    if (error || !data) {
      return res.status(404).json({ success: false, message: 'Vehicle not found' })
    }

    await setDriverAssignment(req.params.id, parsed)
    const assignmentMap = await getAllDriverAssignments()
    res.json({ success: true, data: fromDb(data, assignmentMap) })
  } catch (err) {
    if (err.name === 'ZodError') {
      return res.status(400).json({ success: false, message: err.errors })
    }
    next(err)
  }
}

exports.delete = async (req, res, next) => {
  try {
    const { error } = await supabase.from('vehicles').delete().eq('id', req.params.id)
    if (error) throw error
    res.json({ success: true, message: 'Vehicle deleted' })
  } catch (err) {
    next(err)
  }
}

exports.getHistory = async (req, res, next) => {
  try {
    const { limit = 50, page = 1 } = req.query
    const lim = Math.min(parseInt(limit, 10) || 50, 200)
    const pg = Math.max(1, parseInt(page, 10) || 1)
    const from = (pg - 1) * lim
    const to = from + lim - 1

    const { data, error } = await supabase
      .from('geofence_events')
      .select('*')
      .eq('vehicle_id', req.params.id)
      .order('timestamp', { ascending: false })
      .range(from, to)

    if (error) throw error
    res.json({ success: true, data: data.map(fromDbEvent) })
  } catch (err) {
    next(err)
  }
}

exports.getLocations = async (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit || '50', 10)
    const from = req.query.from || null
    const to = req.query.to || null
    const order = req.query.order === 'asc' ? 'asc' : 'desc'
    const includeSimulated = req.query.includeSimulated === 'true'

    let routeWaypoints = null
    if (includeSimulated) {
      const { data: v } = await supabase
        .from('vehicles')
        .select('assigned_route_id')
        .eq('id', req.params.id)
        .maybeSingle()
      const routeId = v?.assigned_route_id || 'ROUTE-BPL-01'
      routeWaypoints = ROUTES[routeId] || ROUTES['ROUTE-BPL-01']
    }

    const result = await getLocationHistory(req.params.id, {
      limit,
      from,
      to,
      order,
      includeSimulated,
      routeWaypoints,
    })

    res.json({
      success: true,
      data: result.points,
      total: result.points.length,
      totalDistanceKm: result.totalDistanceKm,
      durationSeconds: result.durationSeconds,
      isSimulated: result.isSimulated,
    })
  } catch (err) {
    next(err)
  }
}

exports.ingestTelemetry = async (req, res, next) => {
  try {
    const parsed = telemetrySchema.parse(req.body)
    const result = await processLocation(
      req.params.id,
      parsed.latitude,
      parsed.longitude,
      parsed.speed,
      parsed.heading,
      null,
      parsed.status || null
    )
    if (!result) {
      return res.status(404).json({ success: false, message: 'Vehicle not found or telemetry failed' })
    }
    res.json({ success: true, data: result })
  } catch (err) {
    if (err.name === 'ZodError') {
      return res.status(400).json({ success: false, message: err.errors })
    }
    next(err)
  }
}

function fromDbEvent(row) {
  return {
    _id:                row.id,
    vehicleId:          row.vehicle_id,
    vehicleName:        row.vehicle_name,
    geofenceId:         row.geofence_id,
    geofenceName:       row.geofence_name,
    eventType:          row.event_type,
    latitude:           row.latitude,
    longitude:          row.longitude,
    distanceFromCenter: row.distance_from_center,
    timestamp:          row.timestamp,
  }
}

exports.fromDb = fromDb
exports.toDb = toDb
