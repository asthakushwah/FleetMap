/**
 * app.js — Express application factory with JWT RBAC & SSE routes.
 */
require('dotenv').config()
const express = require('express')
const cors = require('cors')
const { apiLimiter } = require('./middleware/rateLimiter')
const errorHandler = require('./middleware/errorHandler')
const { requireAuth } = require('./middleware/auth')

const authRoutes      = require('./routes/auth')
const vehicleRoutes   = require('./routes/vehicles')
const geofenceRoutes  = require('./routes/geofences')
const eventRoutes     = require('./routes/events')
const alertRoutes     = require('./routes/alerts')
const dashboardRoutes = require('./routes/dashboard')
const reportRoutes    = require('./routes/reports')

const app = express()

const allowedOrigins = [
  process.env.CLIENT_URL || 'http://localhost:5173',
  'http://localhost:3000',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
]

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true)
      const isAllowed =
        allowedOrigins.some((o) => origin.startsWith(o)) ||
        /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
      if (isAllowed) {
        callback(null, true)
      } else {
        callback(new Error(`CORS: origin ${origin} not allowed`))
      }
    },
    credentials: true,
  })
)

app.use(express.json())
app.use(express.urlencoded({ extended: true }))

app.use('/api', (req, res, next) => {
  if (req.path === '/events/stream') return next()
  return apiLimiter(req, res, next)
})

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'FleetMap API is running',
    simulationMode: process.env.SIMULATION_ENABLED !== 'false',
    realtime: 'sse',
    auth: 'jwt-rbac',
    timestamp: new Date(),
  })
})

app.use('/api/auth',      authRoutes)
app.use('/api/vehicles',  vehicleRoutes)
app.use('/api/geofences', geofenceRoutes)
app.use('/api/events',    eventRoutes)
app.use('/api/alerts',    alertRoutes)
app.use('/api/dashboard', dashboardRoutes)
app.use('/api/reports',   requireAuth, reportRoutes)

app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.method} ${req.path} not found` })
})

app.use(errorHandler)

module.exports = app
