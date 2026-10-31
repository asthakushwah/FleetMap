require('dotenv').config()
const http = require('http')
const { Server } = require('socket.io')
const app = require('./app')
const { connectDB, supabase } = require('./config/database')
const { startSimulator } = require('./simulation/vehicleSimulator')

const PORT = process.env.PORT || 3001
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173'

async function main() {
  await connectDB()

  const server = http.createServer(app)
  const io = new Server(server, {
    cors: {
      origin: [CLIENT_URL, 'http://localhost:5173', 'http://localhost:3000'],
      methods: ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  })

  io.on('connection', (socket) => {
    console.log(`[Socket.IO] Client connected: ${socket.id}`)
    socket.on('disconnect', (reason) => {
      console.log(`[Socket.IO] Client disconnected: ${socket.id} (${reason})`)
    })
  })

  server.listen(PORT, () => {
    console.log(`[Server] FleetMap API running on port ${PORT}`)
    console.log(`[Server] Environment: ${process.env.NODE_ENV || 'development'}`)
  })

  const simEnabled = process.env.SIMULATION_ENABLED !== 'false'
  if (simEnabled) {
    try {
      const { data: activeVehicles, error } = await supabase
        .from('vehicles')
        .select('*')
        .in('status', ['active', 'idle'])
      if (error) throw error
      if (activeVehicles && activeVehicles.length > 0) {
        startSimulator(activeVehicles, io)
      } else {
        console.log('[Simulator] No active vehicles — run `npm run seed` first')
      }
    } catch (err) {
      console.error('[Simulator] Failed to start:', err.message)
    }
  }
}

main().catch((err) => {
  console.error('[Startup] Fatal error:', err)
  process.exit(1)
})
