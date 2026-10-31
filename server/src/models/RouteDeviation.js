/**
 * RouteDeviation.js — Route deviation event model.
 */
const mongoose = require('mongoose')

const routeDeviationSchema = new mongoose.Schema(
  {
    vehicleId:        { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', required: true, index: true },
    vehicleName:      { type: String, required: true },
    routeId:          { type: String },
    distanceFromRoute:{ type: Number },  // meters
    vehicleLat:       { type: Number },
    vehicleLng:       { type: Number },
    timestamp:        { type: Date, default: Date.now, index: true },
    resolved:         { type: Boolean, default: false },
  },
  { timestamps: true }
)

module.exports = mongoose.model('RouteDeviation', routeDeviationSchema)
