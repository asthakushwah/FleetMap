/**
 * driverService.js — Persistent driver assignment management for vehicles.
 *
 * Uses `vehicles.driver_name`/`driver_phone` when migration 004 is applied,
 * and falls back seamlessly to `notifications` system metadata in Supabase so
 * driver assignments persist across restarts without breaking older schemas.
 */
const { supabase } = require('../models/db')

const DEFAULT_DRIVERS = {
  'FM-001': { driverName: 'Vikram Singh',   driverPhone: '+91 98260 11001' },
  'FM-002': { driverName: 'Ananya Verma',   driverPhone: '+91 98260 11002' },
  'FM-003': { driverName: 'Karan Malhotra', driverPhone: '+91 98260 11003' },
  'FM-004': { driverName: 'Deepak Nair',    driverPhone: '+91 98260 11004' },
  'FM-005': { driverName: 'Suresh Yadav',   driverPhone: '+91 98260 11005' },
  'FM-006': { driverName: 'Neha Joshi',     driverPhone: '+91 98260 11006' },
  'FM-007': { driverName: 'Manish Tiwari',  driverPhone: '+91 98260 11007' },
  'FM-008': { driverName: 'Unassigned',     driverPhone: '' },
}

async function getAllDriverAssignments() {
  const map = new Map()
  try {
    const { data, error } = await supabase
      .from('notifications')
      .select('vehicle_id, metadata, created_at')
      .eq('type', 'system')
      .eq('title', 'driver_assignment')
      .order('created_at', { ascending: false })

    if (!error && Array.isArray(data)) {
      for (const row of data) {
        if (row.vehicle_id && !map.has(row.vehicle_id)) {
          map.set(row.vehicle_id, {
            driverName:  row.metadata?.driverName || '',
            driverPhone: row.metadata?.driverPhone || '',
          })
        }
      }
    }
  } catch {
    // non-fatal
  }
  return map
}

function resolveDriverForVehicle(vehicleRow, assignmentMap) {
  if (vehicleRow.driver_name !== undefined && vehicleRow.driver_name !== null) {
    return {
      driverName:  vehicleRow.driver_name,
      driverPhone: vehicleRow.driver_phone || '',
    }
  }
  const stored = assignmentMap?.get(vehicleRow.id)
  if (stored) return stored
  const fallback = DEFAULT_DRIVERS[vehicleRow.vehicle_id]
  return fallback || { driverName: '', driverPhone: '' }
}

async function setDriverAssignment(vehicleId, { driverName = '', driverPhone = '' }) {
  // Attempt direct column update if migration 004 was applied
  try {
    const { error } = await supabase
      .from('vehicles')
      .update({
        driver_name:  driverName || null,
        driver_phone: driverPhone || null,
      })
      .eq('id', vehicleId)

    if (!error) {
      return { driverName, driverPhone }
    }
  } catch {
    // column does not exist yet -> persist via system metadata record
  }

  // Delete prior assignment rows for this vehicle and insert fresh state
  await supabase
    .from('notifications')
    .delete()
    .eq('type', 'system')
    .eq('title', 'driver_assignment')
    .eq('vehicle_id', vehicleId)

  await supabase.from('notifications').insert({
    vehicle_id: vehicleId,
    type:       'system',
    severity:   'info',
    title:      'driver_assignment',
    message:    driverName ? `Driver assigned: ${driverName}` : 'Driver unassigned',
    read:       true,
    metadata:   { driverName, driverPhone },
  })

  return { driverName, driverPhone }
}

module.exports = {
  getAllDriverAssignments,
  resolveDriverForVehicle,
  setDriverAssignment,
}
