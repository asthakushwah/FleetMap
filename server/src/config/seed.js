/**
 * seed.js — Seeds Supabase with realistic Bhopal vehicles and polygon geofences.
 * Safe to run multiple times (uses upsert).
 *
 * Run: cd server && npm run seed
 */
require('dotenv').config()
const { createClient } = require('@supabase/supabase-js')
const { getPolygonBounds } = require('../utils/geometry')

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

const VEHICLES = [
  { vehicle_id: 'FM-001', name: 'Alpha Truck',     registration_number: 'MP09-AA-0001', vehicle_type: 'truck', status: 'active',  latitude: 23.2200, longitude: 77.4126, speed: 45, heading: 0,   assigned_route_id: 'ROUTE-BPL-01' },
  { vehicle_id: 'FM-002', name: 'Beta Van',        registration_number: 'MP09-BB-0002', vehicle_type: 'van',   status: 'active',  latitude: 23.2750, longitude: 77.3800, speed: 52, heading: 90,  assigned_route_id: 'ROUTE-BPL-02' },
  { vehicle_id: 'FM-003', name: 'Gamma Delivery',  registration_number: 'MP09-CC-0003', vehicle_type: 'van',   status: 'active',  latitude: 23.2400, longitude: 77.3900, speed: 38, heading: 45,  assigned_route_id: 'ROUTE-BPL-03' },
  { vehicle_id: 'FM-004', name: 'Delta Express',   registration_number: 'MP09-DD-0004', vehicle_type: 'truck', status: 'active',  latitude: 23.2800, longitude: 77.4500, speed: 58, heading: 135, assigned_route_id: 'ROUTE-CITY-01' },
  { vehicle_id: 'FM-005', name: 'Epsilon Cargo',   registration_number: 'MP09-EE-0005', vehicle_type: 'truck', status: 'active',  latitude: 23.2300, longitude: 77.4600, speed: 41, heading: 270, assigned_route_id: 'ROUTE-CITY-02' },
  { vehicle_id: 'FM-006', name: 'Zeta Patrol',     registration_number: 'MP09-FF-0006', vehicle_type: 'car',   status: 'idle',    latitude: 23.2599, longitude: 77.4126, speed: 0,  heading: 0,   assigned_route_id: 'ROUTE-BPL-01' },
  { vehicle_id: 'FM-007', name: 'Eta Logistics',   registration_number: 'MP09-GG-0007', vehicle_type: 'van',   status: 'idle',    latitude: 23.2700, longitude: 77.4300, speed: 0,  heading: 0,   assigned_route_id: null },
  { vehicle_id: 'FM-008', name: 'Theta Freight',   registration_number: 'MP09-HH-0008', vehicle_type: 'truck', status: 'offline', latitude: 23.2450, longitude: 77.3950, speed: 0,  heading: 0,   assigned_route_id: null },
]

function buildPolygonGeofence(name, notes, polygon) {
  const bounds = getPolygonBounds(polygon)
  return {
    name,
    description: JSON.stringify({
      type: 'polygon',
      vertices: polygon,
      notes,
    }),
    latitude: bounds.latitude,
    longitude: bounds.longitude,
    radius: bounds.radius,
    enabled: true,
  }
}

const GEOFENCES = [
  buildPolygonGeofence(
    'Bhopal Warehouse',
    'Central distribution yard & cross-dock terminal',
    [
      [23.2665, 77.4055],
      [23.2672, 77.4185],
      [23.2590, 77.4212],
      [23.2530, 77.4158],
      [23.2535, 77.4048],
    ]
  ),
  buildPolygonGeofence(
    'Northern Depot',
    'North Bhopal staging and fuel depot perimeter',
    [
      [23.3105, 77.4545],
      [23.3112, 77.4660],
      [23.3015, 77.4675],
      [23.2995, 77.4540],
    ]
  ),
  buildPolygonGeofence(
    'Southern Terminal',
    'Southern corridor freight inspection zone',
    [
      [23.2240, 77.4110],
      [23.2245, 77.4280],
      [23.2110, 77.4275],
      [23.2115, 77.4100],
    ]
  ),
]

async function seed() {
  console.log('[Seed] Connecting to Supabase...')

  for (const v of VEHICLES) {
    const { error } = await supabase
      .from('vehicles')
      .upsert(v, { onConflict: 'vehicle_id' })
    if (error) console.error(`[Seed] Vehicle error (${v.name}):`, error.message)
    else console.log(`[Seed] Vehicle: ${v.name}`)
  }

  for (const g of GEOFENCES) {
    const { data: existing } = await supabase
      .from('geofences')
      .select('id')
      .eq('name', g.name)
      .maybeSingle()

    let error
    if (existing) {
      const res = await supabase.from('geofences').update(g).eq('id', existing.id)
      error = res.error
    } else {
      const res = await supabase.from('geofences').insert(g)
      error = res.error
    }
    if (error) console.error(`[Seed] Geofence error (${g.name}):`, error.message)
    else console.log(`[Seed] Geofence polygon: ${g.name}`)
  }

  console.log('\n[Seed] Done!')
}

if (require.main === module) {
  seed().catch((err) => {
    console.error('[Seed] Fatal error:', err)
    process.exit(1)
  })
}

module.exports = { GEOFENCES, VEHICLES }
