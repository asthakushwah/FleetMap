/**
 * geofenceController.js — Polygon & circular geofence CRUD using Supabase.
 */
const { supabase } = require('../models/db')
const { z } = require('zod')
const { getPolygonBounds, circleToPolygon, normalizePolygon } = require('../utils/geometry')

const vertexSchema = z.union([
  z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)]),
  z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  }),
])

const geofenceSchema = z.object({
  name:         z.string().trim().min(1, 'Name is required'),
  description:  z.string().optional().default(''),
  polygon:      z.array(vertexSchema).min(3, 'Polygon requires at least 3 points').optional(),
  latitude:     z.number().min(-90).max(90).optional(),
  longitude:    z.number().min(-180).max(180).optional(),
  radius:       z.number().positive().max(100000).optional(),
  enabled:      z.boolean().optional().default(true),
  monitorEntry: z.boolean().optional().default(true),
  monitorExit:  z.boolean().optional().default(true),
})

const patchSchema = geofenceSchema.partial()

function parseStoredMetadata(row) {
  let polygon = null
  let notes = row.description || ''
  let monitorEntry = row.monitor_entry !== undefined ? Boolean(row.monitor_entry) : true
  let monitorExit = row.monitor_exit !== undefined ? Boolean(row.monitor_exit) : true

  if (Array.isArray(row.polygon_coordinates) && row.polygon_coordinates.length >= 3) {
    polygon = normalizePolygon(row.polygon_coordinates)
  } else if (row.description && row.description.startsWith('{')) {
    try {
      const parsed = JSON.parse(row.description)
      if (Array.isArray(parsed.vertices) && parsed.vertices.length >= 3) {
        polygon = normalizePolygon(parsed.vertices)
      }
      if (typeof parsed.notes === 'string') notes = parsed.notes
      if (typeof parsed.monitorEntry === 'boolean') monitorEntry = parsed.monitorEntry
      if (typeof parsed.monitorExit === 'boolean') monitorExit = parsed.monitorExit
    } catch {
      // plain text description
    }
  }

  if (!polygon && row.latitude != null && row.longitude != null) {
    polygon = circleToPolygon(row.latitude, row.longitude, row.radius || 500, 16)
  }

  return { polygon, notes, monitorEntry, monitorExit }
}

function fromDb(row) {
  if (!row) return null
  const { polygon, notes, monitorEntry, monitorExit } = parseStoredMetadata(row)
  return {
    _id:          row.id,
    name:         row.name,
    description:  notes,
    geometryType: 'polygon',
    polygon,
    latitude:     row.latitude,
    longitude:    row.longitude,
    radius:       row.radius,
    enabled:      row.enabled,
    monitorEntry,
    monitorExit,
    createdAt:    row.created_at,
    updatedAt:    row.updated_at,
  }
}

function buildDbPayload(parsed, existingRow = null) {
  const payload = {}
  if (parsed.name !== undefined) payload.name = parsed.name
  if (parsed.enabled !== undefined) payload.enabled = parsed.enabled

  let existingMeta = { notes: '', polygon: null, monitorEntry: true, monitorExit: true }
  if (existingRow) {
    existingMeta = parseStoredMetadata(existingRow)
  }

  const nextNotes = parsed.description !== undefined ? parsed.description : existingMeta.notes
  const nextMonitorEntry =
    parsed.monitorEntry !== undefined ? parsed.monitorEntry : existingMeta.monitorEntry
  const nextMonitorExit =
    parsed.monitorExit !== undefined ? parsed.monitorExit : existingMeta.monitorExit

  let nextVertices = existingMeta.polygon

  if (parsed.polygon && parsed.polygon.length >= 3) {
    const normalized = normalizePolygon(parsed.polygon)
    const bounds = getPolygonBounds(normalized)
    payload.latitude = bounds.latitude
    payload.longitude = bounds.longitude
    payload.radius = bounds.radius
    nextVertices = normalized
  } else {
    if (parsed.latitude !== undefined) payload.latitude = parsed.latitude
    if (parsed.longitude !== undefined) payload.longitude = parsed.longitude
    if (parsed.radius !== undefined) payload.radius = parsed.radius
    if (!nextVertices && payload.latitude != null && payload.longitude != null) {
      nextVertices = circleToPolygon(payload.latitude, payload.longitude, payload.radius || 500, 16)
    }
  }

  payload.description = JSON.stringify({
    type: 'polygon',
    vertices: nextVertices || [],
    notes: nextNotes,
    monitorEntry: nextMonitorEntry,
    monitorExit: nextMonitorExit,
  })

  return payload
}

exports.getAll = async (req, res, next) => {
  try {
    const { data, error } = await supabase
      .from('geofences')
      .select('*')
      .order('created_at', { ascending: false })
    if (error) throw error
    res.json({ success: true, data: data.map(fromDb), total: data.length })
  } catch (err) {
    next(err)
  }
}

exports.getById = async (req, res, next) => {
  try {
    const { data, error } = await supabase
      .from('geofences')
      .select('*')
      .eq('id', req.params.id)
      .single()
    if (error || !data) {
      return res.status(404).json({ success: false, message: 'Geofence not found' })
    }
    res.json({ success: true, data: fromDb(data) })
  } catch (err) {
    next(err)
  }
}

exports.create = async (req, res, next) => {
  try {
    const parsed = geofenceSchema.parse(req.body)
    if (!parsed.polygon && (parsed.latitude == null || parsed.longitude == null || parsed.radius == null)) {
      return res.status(400).json({
        success: false,
        message: 'Provide either polygon vertices (at least 3) or center coordinates + radius.',
      })
    }

    const dbPayload = buildDbPayload(parsed)
    const { data, error } = await supabase
      .from('geofences')
      .insert(dbPayload)
      .select()
      .single()

    if (error) throw error
    res.status(201).json({ success: true, data: fromDb(data) })
  } catch (err) {
    if (err.name === 'ZodError') {
      return res.status(400).json({ success: false, message: err.errors[0]?.message || err.errors })
    }
    next(err)
  }
}

exports.update = async (req, res, next) => {
  try {
    const parsed = patchSchema.parse(req.body)
    const { data: existing, error: fetchErr } = await supabase
      .from('geofences')
      .select('*')
      .eq('id', req.params.id)
      .single()

    if (fetchErr || !existing) {
      return res.status(404).json({ success: false, message: 'Geofence not found' })
    }

    const dbPayload = buildDbPayload(parsed, existing)
    const { data, error } = await supabase
      .from('geofences')
      .update(dbPayload)
      .eq('id', req.params.id)
      .select()
      .single()

    if (error || !data) {
      return res.status(404).json({ success: false, message: 'Geofence not found' })
    }
    res.json({ success: true, data: fromDb(data) })
  } catch (err) {
    if (err.name === 'ZodError') {
      return res.status(400).json({ success: false, message: err.errors[0]?.message || err.errors })
    }
    next(err)
  }
}

exports.delete = async (req, res, next) => {
  try {
    const { error } = await supabase.from('geofences').delete().eq('id', req.params.id)
    if (error) throw error
    res.json({ success: true, message: 'Geofence deleted' })
  } catch (err) {
    next(err)
  }
}
