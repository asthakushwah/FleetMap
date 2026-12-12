require('dotenv').config()
const http = require('http')
const app = require('./app')
const { connectDB, supabase } = require('./config/database')
const { startSimulator } = require('./simulation/vehicleSimulator')

const PORT = process.env.PORT || 3001

async function main() {
  await connectDB()

  const server = http.createServer(app)

  server.listen(PORT, () => {
    console.log(`[Server] FleetMap API running on port ${PORT} (SSE real-time active)`)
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
        startSimulator(activeVehicles)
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
