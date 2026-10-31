/**
 * Geofence.js — Mongoose model for circular geofences.
 *
 * A geofence is a named circle on the map. The backend service
 * computes whether any vehicle is inside it on each location update.
 */
const mongoose = require('mongoose')

const geofenceSchema = new mongoose.Schema(
  {
    name:        { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    latitude:    { type: Number, required: true, min: -90,   max: 90   },
    longitude:   { type: Number, required: true, min: -180,  max: 180  },
    radius:      { type: Number, required: true, min: 1,     max: 100000 },  // meters
    enabled:     { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
)

module.exports = mongoose.model('Geofence', geofenceSchema)
