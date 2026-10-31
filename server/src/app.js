/**
 * app.js — Express application factory.
 *
 * Separating the Express app from server.js (which actually starts listening)
 * makes the app importable in tests without binding to a port.
 */
require('dotenv').config()
const express = require('express')
const cors = require('cors')
const { apiLimiter } = require('./middleware/rateLimiter')
const errorHandler = require('./middleware/errorHandler')

const vehicleRoutes   = require('./routes/vehicles')
const geofenceRoutes  = require('./routes/geofences')
const eventRoutes     = require('./routes/events')
const dashboardRoutes = require('./routes/dashboard')

const app = express()

// ─── Middleware ───────────────────────────────────────────────────────────────

const allowedOrigins = [
  process.env.CLIENT_URL || 'http://localhost:5173',
  'http://localhost:3000',
  'http://localhost:5173',
]

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (e.g. curl, Postman) and configured origins
    if (!origin || allowedOrigins.some((o) => origin.startsWith(o))) {
      callback(null, true)
    } else {
      callback(new Error(`CORS: origin ${origin} not allowed`))
    }
  },
  credentials: true,
}))

app.use(express.json())
app.use(express.urlencoded({ extended: true }))
app.use('/api', apiLimiter)

// ─── Health check ─────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'FleetMap API is running', timestamp: new Date() })
})

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use('/api/vehicles',   vehicleRoutes)
app.use('/api/geofences',  geofenceRoutes)
app.use('/api/events',     eventRoutes)
app.use('/api/dashboard',  dashboardRoutes)

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.method} ${req.path} not found` })
})

// Central error handler (must have 4 parameters)
app.use(errorHandler)

module.exports = app
