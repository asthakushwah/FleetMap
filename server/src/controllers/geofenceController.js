/**
 * geofenceController.js — Geofence CRUD using Supabase.
 */
const { supabase } = require('../models/db')
const { z } = require('zod')

const geofenceSchema = z.object({
  name:        z.string().min(1, 'Name is required'),
  description: z.string().optional().default(''),
  latitude:    z.number().min(-90).max(90),
  longitude:   z.number().min(-180).max(180),
  radius:      z.number().positive().max(100000),
  enabled:     z.boolean().optional().default(true),
})

const patchSchema = geofenceSchema.partial()

function fromDb(row) {
  if (!row) return null
  return {
    _id:         row.id,
    name:        row.name,
    description: row.description,
    latitude:    row.latitude,
    longitude:   row.longitude,
    radius:      row.radius,
    enabled:     row.enabled,
    createdAt:   row.created_at,
    updatedAt:   row.updated_at,
  }
}

exports.getAll = async (req, res, next) => {
  try {
    const { data, error } = await supabase
      .from('geofences').select('*').order('created_at', { ascending: false })
    if (error) throw error
    res.json({ success: true, data: data.map(fromDb), total: data.length })
  } catch (err) { next(err) }
}

exports.getById = async (req, res, next) => {
  try {
    const { data, error } = await supabase
      .from('geofences').select('*').eq('id', req.params.id).single()
    if (error || !data) return res.status(404).json({ success: false, message: 'Geofence not found' })
    res.json({ success: true, data: fromDb(data) })
  } catch (err) { next(err) }
}

exports.create = async (req, res, next) => {
  try {
    const parsed = geofenceSchema.parse(req.body)
    const { data, error } = await supabase
      .from('geofences').insert(parsed).select().single()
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
      .from('geofences').update(parsed).eq('id', req.params.id).select().single()
    if (error || !data) return res.status(404).json({ success: false, message: 'Geofence not found' })
    res.json({ success: true, data: fromDb(data) })
  } catch (err) {
    if (err.name === 'ZodError') return res.status(400).json({ success: false, message: err.errors })
    next(err)
  }
}

exports.delete = async (req, res, next) => {
  try {
    const { error } = await supabase.from('geofences').delete().eq('id', req.params.id)
    if (error) throw error
    res.json({ success: true, message: 'Geofence deleted' })
  } catch (err) { next(err) }
}
