/**
 * Vehicle.js — Mongoose model for fleet vehicles.
 *
 * Each document represents one physical vehicle.
 * The `location` object is updated in place on every GPS tick — we do NOT
 * insert a new document per update. That avoids unbounded collection growth.
 *
 * Location HISTORY is stored in a separate LocationHistory model.
 */
const mongoose = require('mongoose')

const vehicleSchema = new mongoose.Schema(
  {
    vehicleId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    registrationNumber: { type: String, required: true, trim: true, unique: true },
    vehicleType: {
      type: String,
      enum: ['truck', 'van', 'car', 'motorcycle', 'bus'],
      default: 'truck',
    },
    status: {
      type: String,
      enum: ['active', 'idle', 'offline'],
      default: 'offline',
      index: true,
    },
    latitude:  { type: Number, default: null },
    longitude: { type: Number, default: null },
    speed:     { type: Number, default: 0 },
    heading:   { type: Number, default: 0 },   // degrees 0–360
    lastUpdate: { type: Date, default: null, index: true },

    // Optional assigned route reference
    assignedRouteId: { type: String, default: null },
  },
  { timestamps: true }
)

module.exports = mongoose.model('Vehicle', vehicleSchema)
