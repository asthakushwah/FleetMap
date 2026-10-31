/**
 * seed.js — Seeds Supabase with vehicles and geofences.
 * Safe to run multiple times (uses upsert).
 *
 * Run: cd server && npm run seed
 */
require('dotenv').config()
const { createClient } = require('@supabase/supabase-js')

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

const VEHICLES = [
  { vehicle_id: 'FM-001', name: 'Alpha Truck',     registration_number: 'MP09-AA-0001', vehicle_type: 'truck', status: 'active', latitude: 23.2200, longitude: 77.4126, speed: 45, heading: 0,   assigned_route_id: 'ROUTE-BPL-01' },
  { vehicle_id: 'FM-002', name: 'Beta Van',         registration_number: 'MP09-BB-0002', vehicle_type: 'van',   status: 'active', latitude: 23.2750, longitude: 77.3800, speed: 55, heading: 90,  assigned_route_id: 'ROUTE-BPL-02' },
  { vehicle_id: 'FM-003', name: 'Gamma Delivery',   registration_number: 'MP09-CC-0003', vehicle_type: 'van',   status: 'active', latitude: 23.2400, longitude: 77.3900, speed: 38, heading: 45,  assigned_route_id: 'ROUTE-BPL-03' },
  { vehicle_id: 'FM-004', name: 'Delta Express',    registration_number: 'MP09-DD-0004', vehicle_type: 'truck', status: 'active', latitude: 23.2800, longitude: 77.4500, speed: 62, heading: 135, assigned_route_id: 'ROUTE-CITY-01' },
  { vehicle_id: 'FM-005', name: 'Epsilon Cargo',    registration_number: 'MP09-EE-0005', vehicle_type: 'truck', status: 'active', latitude: 23.2300, longitude: 77.4600, speed: 41, heading: 270, assigned_route_id: 'ROUTE-CITY-02' },
  { vehicle_id: 'FM-006', name: 'Zeta Patrol',      registration_number: 'MP09-FF-0006', vehicle_type: 'car',   status: 'idle',   latitude: 23.2599, longitude: 77.4126, speed: 0,  heading: 0,   assigned_route_id: null },
  { vehicle_id: 'FM-007', name: 'Eta Logistics',    registration_number: 'MP09-GG-0007', vehicle_type: 'van',   status: 'idle',   latitude: 23.2700, longitude: 77.4300, speed: 0,  heading: 0,   assigned_route_id: null },
  { vehicle_id: 'FM-008', name: 'Theta Freight',    registration_number: 'MP09-HH-0008', vehicle_type: 'truck', status: 'offline',latitude: 23.2450, longitude: 77.3950, speed: 0,  heading: 0,   assigned_route_id: null },
]

const GEOFENCES = [
  { name: 'Bhopal Warehouse',  description: 'Main distribution warehouse', latitude: 23.2599, longitude: 77.4126, radius: 1000, enabled: true },
  { name: 'Northern Depot',    description: 'Secondary depot in the north', latitude: 23.3050, longitude: 77.4600, radius: 500,  enabled: true },
  { name: 'Southern Terminal', description: 'Freight terminal at the south', latitude: 23.2150, longitude: 77.4200, radius: 750,  enabled: true },
]

async function seed() {
  console.log('[Seed] Connecting to Supabase...')

  // Upsert vehicles
  for (const v of VEHICLES) {
    const { error } = await supabase
      .from('vehicles')
      .upsert(v, { onConflict: 'vehicle_id' })
    if (error) console.error(`[Seed] Vehicle error (${v.name}):`, error.message)
    else console.log(`[Seed] Vehicle: ${v.name}`)
  }

  // Upsert geofences
  for (const g of GEOFENCES) {
    const { error } = await supabase
      .from('geofences')
      .upsert(g, { onConflict: 'name' })
    if (error) console.error(`[Seed] Geofence error (${g.name}):`, error.message)
    else console.log(`[Seed] Geofence: ${g.name}`)
  }

  console.log('\n[Seed] Done! Start the server with: npm run dev')
}

seed().catch((err) => {
  console.error('[Seed] Fatal error:', err)
  process.exit(1)
})
