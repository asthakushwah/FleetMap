/**
 * VehicleGeofenceState.js
 *
 * Tracks whether each vehicle is currently INSIDE or OUTSIDE each geofence.
 *
 * WHY THIS EXISTS:
 * The geofence algorithm must remember the previous state to detect transitions.
 * If a vehicle was inside and is still inside, we do NOT emit another ENTER event.
 * We persist this in MongoDB so it survives server restarts.
 *
 * Each document represents one vehicle-geofence pair.
 * We upsert (find-or-create) this document on every location update.
 */
const mongoose = require('mongoose')

const vehicleGeofenceStateSchema = new mongoose.Schema(
  {
    vehicleId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle',  required: true },
    geofenceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Geofence', required: true },
    isInside:   { type: Boolean, required: true },
    lastChecked:{ type: Date, default: Date.now },
  },
  { timestamps: true }
)

// Compound unique index ensures one state record per vehicle+geofence pair
vehicleGeofenceStateSchema.index({ vehicleId: 1, geofenceId: 1 }, { unique: true })

module.exports = mongoose.model('VehicleGeofenceState', vehicleGeofenceStateSchema)
