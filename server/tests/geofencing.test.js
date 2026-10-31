/**
 * geofencing.test.js — Integration tests for the geofence detection engine.
 *
 * These tests use an in-memory MongoDB (via mongodb-memory-server or
 * a real local instance) to verify that:
 * - ENTER events fire when a vehicle crosses inward
 * - EXIT events fire when a vehicle crosses outward
 * - No duplicate events for repeated updates
 * - First observation inside a geofence does NOT fire an event
 * - Disabled geofences do NOT generate events
 * - Multiple vehicles and geofences work independently
 * - Invalid coordinates are rejected
 */
const mongoose = require('mongoose')
const { processLocationUpdate } = require('../src/services/geofenceService')
const Vehicle = require('../src/models/Vehicle')
const Geofence = require('../src/models/Geofence')
const GeofenceEvent = require('../src/models/GeofenceEvent')
const VehicleGeofenceState = require('../src/models/VehicleGeofenceState')

// Test database URI — uses a separate DB to avoid touching real data
const TEST_DB = process.env.TEST_MONGODB_URI || 'mongodb://localhost:27017/fleetmap_test'

// Bhopal Warehouse
const GF_CENTER = { lat: 23.2599, lng: 77.4126 }
const GF_RADIUS = 1000

beforeAll(async () => {
  await mongoose.connect(TEST_DB)
})

afterAll(async () => {
  await mongoose.connection.close()
})

beforeEach(async () => {
  // Clear test data before each test
  await Promise.all([
    Vehicle.deleteMany({}),
    Geofence.deleteMany({}),
    GeofenceEvent.deleteMany({}),
    VehicleGeofenceState.deleteMany({}),
  ])
})

async function createVehicle(overrides = {}) {
  return Vehicle.create({
    vehicleId: `TEST-${Date.now()}`,
    name: 'Test Vehicle',
    registrationNumber: `TST-${Date.now()}`,
    vehicleType: 'truck',
    status: 'active',
    ...overrides,
  })
}

async function createGeofence(overrides = {}) {
  return Geofence.create({
    name: 'Test Geofence',
    latitude: GF_CENTER.lat,
    longitude: GF_CENTER.lng,
    radius: GF_RADIUS,
    enabled: true,
    ...overrides,
  })
}

// Point clearly outside the 1000m radius
const OUTSIDE = { lat: 23.2200, lng: 77.4126 }
// Point clearly inside the 1000m radius (center)
const INSIDE  = { lat: 23.2599, lng: 77.4126 }

describe('Geofence Detection Engine', () => {
  test('first observation inside geofence does NOT generate an ENTER event', async () => {
    const vehicle = await createVehicle()
    const geofence = await createGeofence()

    // First update — vehicle is already inside
    await processLocationUpdate(vehicle, INSIDE.lat, INSIDE.lng, null)

    const events = await GeofenceEvent.find({})
    expect(events.length).toBe(0)

    // State should be recorded as inside
    const state = await VehicleGeofenceState.findOne({ vehicleId: vehicle._id, geofenceId: geofence._id })
    expect(state.isInside).toBe(true)
  })

  test('first observation outside geofence does NOT generate an EXIT event', async () => {
    const vehicle = await createVehicle()
    await createGeofence()

    await processLocationUpdate(vehicle, OUTSIDE.lat, OUTSIDE.lng, null)

    const events = await GeofenceEvent.find({})
    expect(events.length).toBe(0)
  })

  test('outside → inside transition generates one ENTER event', async () => {
    const vehicle = await createVehicle()
    await createGeofence()

    // First update: outside (sets initial state)
    await processLocationUpdate(vehicle, OUTSIDE.lat, OUTSIDE.lng, null)
    // Second update: inside (should trigger ENTER)
    await processLocationUpdate(vehicle, INSIDE.lat, INSIDE.lng, null)

    const events = await GeofenceEvent.find({})
    expect(events.length).toBe(1)
    expect(events[0].eventType).toBe('ENTER')
    expect(events[0].vehicleName).toBe('Test Vehicle')
  })

  test('inside → outside transition generates one EXIT event', async () => {
    const vehicle = await createVehicle()
    await createGeofence()

    await processLocationUpdate(vehicle, OUTSIDE.lat, OUTSIDE.lng, null)  // init outside
    await processLocationUpdate(vehicle, INSIDE.lat, INSIDE.lng, null)    // ENTER
    await processLocationUpdate(vehicle, OUTSIDE.lat, OUTSIDE.lng, null)  // EXIT

    const events = await GeofenceEvent.find({}).sort({ timestamp: 1 })
    expect(events.length).toBe(2)
    expect(events[0].eventType).toBe('ENTER')
    expect(events[1].eventType).toBe('EXIT')
  })

  test('repeated updates inside do NOT generate duplicate ENTER events', async () => {
    const vehicle = await createVehicle()
    await createGeofence()

    await processLocationUpdate(vehicle, OUTSIDE.lat, OUTSIDE.lng, null)  // init
    await processLocationUpdate(vehicle, INSIDE.lat, INSIDE.lng, null)    // ENTER
    await processLocationUpdate(vehicle, INSIDE.lat, INSIDE.lng, null)    // still inside
    await processLocationUpdate(vehicle, INSIDE.lat, INSIDE.lng, null)    // still inside

    const events = await GeofenceEvent.find({})
    expect(events.length).toBe(1)  // Only one ENTER
    expect(events[0].eventType).toBe('ENTER')
  })

  test('repeated updates outside do NOT generate duplicate EXIT events', async () => {
    const vehicle = await createVehicle()
    await createGeofence()

    await processLocationUpdate(vehicle, OUTSIDE.lat, OUTSIDE.lng, null)  // init
    await processLocationUpdate(vehicle, INSIDE.lat, INSIDE.lng, null)    // ENTER
    await processLocationUpdate(vehicle, OUTSIDE.lat, OUTSIDE.lng, null)  // EXIT
    await processLocationUpdate(vehicle, OUTSIDE.lat, OUTSIDE.lng, null)  // still outside
    await processLocationUpdate(vehicle, OUTSIDE.lat, OUTSIDE.lng, null)  // still outside

    const events = await GeofenceEvent.find({}).sort({ timestamp: 1 })
    expect(events.length).toBe(2)
  })

  test('disabled geofences do NOT generate events', async () => {
    const vehicle = await createVehicle()
    await createGeofence({ enabled: false })

    await processLocationUpdate(vehicle, OUTSIDE.lat, OUTSIDE.lng, null)
    await processLocationUpdate(vehicle, INSIDE.lat, INSIDE.lng, null)

    const events = await GeofenceEvent.find({})
    expect(events.length).toBe(0)
  })

  test('multiple vehicles trigger independent events per geofence', async () => {
    const v1 = await createVehicle({ vehicleId: 'V1', name: 'Vehicle 1', registrationNumber: 'V1-REG' })
    const v2 = await createVehicle({ vehicleId: 'V2', name: 'Vehicle 2', registrationNumber: 'V2-REG' })
    await createGeofence()

    await processLocationUpdate(v1, OUTSIDE.lat, OUTSIDE.lng, null)
    await processLocationUpdate(v2, OUTSIDE.lat, OUTSIDE.lng, null)

    await processLocationUpdate(v1, INSIDE.lat, INSIDE.lng, null)  // v1 enters
    await processLocationUpdate(v2, INSIDE.lat, INSIDE.lng, null)  // v2 enters

    const events = await GeofenceEvent.find({}).sort({ vehicleName: 1 })
    expect(events.length).toBe(2)
    expect(events.map((e) => e.vehicleName).sort()).toEqual(['Vehicle 1', 'Vehicle 2'])
  })

  test('one vehicle triggers events independently for multiple geofences', async () => {
    const vehicle = await createVehicle()
    const gf1 = await createGeofence({ name: 'GF1' })
    const gf2 = await createGeofence({
      name: 'GF2',
      latitude: 23.2900,
      longitude: 77.4500,
    })

    // Vehicle starts outside both
    await processLocationUpdate(vehicle, 23.2200, 77.4126, null)

    // Move inside GF1 only
    await processLocationUpdate(vehicle, INSIDE.lat, INSIDE.lng, null)

    const events = await GeofenceEvent.find({})
    // Only GF1 should have an ENTER event (vehicle is outside GF2)
    expect(events.length).toBe(1)
    expect(events[0].geofenceName).toBe('GF1')
    expect(events[0].eventType).toBe('ENTER')
  })

  test('invalid coordinates are rejected (returns empty array)', async () => {
    const vehicle = await createVehicle()
    await createGeofence()

    const result = await processLocationUpdate(vehicle, 999, 999, null)
    expect(result).toEqual([])

    const events = await GeofenceEvent.find({})
    expect(events.length).toBe(0)
  })

  test('null coordinates are rejected', async () => {
    const vehicle = await createVehicle()
    await createGeofence()

    const result = await processLocationUpdate(vehicle, null, null, null)
    expect(result).toEqual([])
  })

  test('event includes distance from center', async () => {
    const vehicle = await createVehicle()
    await createGeofence()

    await processLocationUpdate(vehicle, OUTSIDE.lat, OUTSIDE.lng, null)
    await processLocationUpdate(vehicle, INSIDE.lat, INSIDE.lng, null)

    const event = await GeofenceEvent.findOne({ eventType: 'ENTER' })
    expect(event).not.toBeNull()
    expect(event.distanceFromCenter).toBeGreaterThanOrEqual(0)
    expect(event.latitude).toBeCloseTo(INSIDE.lat, 4)
  })
})


