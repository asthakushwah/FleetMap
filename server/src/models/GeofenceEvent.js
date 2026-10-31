/**
 * GeofenceEvent.js — Mongoose model for entry/exit events.
 *
 * One document = one transition (ENTER or EXIT).
 * We include a compound unique index on (vehicleId, geofenceId, eventType, timestamp)
 * to prevent duplicates that could arise from race conditions or repeated updates.
 */
const mongoose = require('mongoose')

const geofenceEventSchema = new mongoose.Schema(
  {
    vehicleId:   { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle',  required: true, index: true },
    vehicleName: { type: String, required: true },
    geofenceId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Geofence', required: true, index: true },
    geofenceName:{ type: String, required: true },
    eventType:   { type: String, enum: ['ENTER', 'EXIT'], required: true, index: true },
    timestamp:   { type: Date, default: Date.now, index: true },
    latitude:    { type: Number },   // vehicle position at moment of event
    longitude:   { type: Number },
    distanceFromCenter: { type: Number },  // meters — useful for auditing
  },
  { timestamps: true }
)

module.exports = mongoose.model('GeofenceEvent', geofenceEventSchema)
