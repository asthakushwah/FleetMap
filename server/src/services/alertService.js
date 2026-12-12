/**
 * alertService.js — Persistent alert management backed by Supabase `notifications`.
 *
 * Each alert includes: vehicleId, eventType, severity, timestamp, geofence/location,
 * description, and workflow status ('New' | 'Acknowledged' | 'Resolved').
 */
const { supabase } = require('../models/db')
const sseService = require('./sseService')

function fromDbAlert(row) {
  if (!row) return null
  const meta = row.metadata || {}
  const status = row.status || meta.status || (row.read ? 'Acknowledged' : 'New')
  return {
    _id:            row.id,
    vehicleId:      row.vehicle_id,
    vehicleCode:    meta.vehicleCode || null,
    vehicleName:    row.vehicle_name || 'Unknown Vehicle',
    eventType:      row.type,
    severity:       row.severity || 'info',
    title:          row.title,
    description:    row.message,
    geofenceId:     meta.geofenceId || null,
    geofenceName:   meta.geofenceName || null,
    location:       meta.location || null,
    status,
    read:           Boolean(row.read),
    acknowledgedAt: meta.acknowledgedAt || null,
    resolvedAt:     meta.resolvedAt || null,
    timestamp:      row.created_at,
  }
}

async function createAlert({
  vehicleId = null,
  vehicleCode = null,
  vehicleName = null,
  eventType,
  severity = 'info',
  title,
  description,
  geofenceId = null,
  geofenceName = null,
  latitude = null,
  longitude = null,
  extra = {},
}) {
  const metadata = {
    status: 'New',
    vehicleCode,
    geofenceId,
    geofenceName,
    location: latitude != null && longitude != null ? { latitude, longitude } : null,
    ...extra,
  }

  const { data, error } = await supabase
    .from('notifications')
    .insert({
      vehicle_id:   vehicleId,
      vehicle_name: vehicleName,
      type:         eventType,
      severity,
      title,
      message:      description,
      read:         false,
      metadata,
    })
    .select()
    .single()

  if (error) {
    console.error('[AlertService] Failed to persist alert:', error.message)
    return null
  }

  const formatted = fromDbAlert(data)
  sseService.broadcast('alert:new', formatted)
  return formatted
}

module.exports = { createAlert, fromDbAlert }
