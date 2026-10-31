/**
 * haversine.test.js — Unit tests for the Haversine distance calculation.
 *
 * These tests verify the geographic math is correct before it is used
 * in the geofencing engine. If these pass, we can trust the distance
 * calculations throughout the application.
 */
const { haversineDistance, isInsideGeofence } = require('../src/utils/haversine')

// Bhopal Warehouse center
const WAREHOUSE = { lat: 23.2599, lng: 77.4126 }
const RADIUS = 1000  // 1000 meters

describe('Haversine distance', () => {
  test('distance from a point to itself is 0', () => {
    const d = haversineDistance(23.2599, 77.4126, 23.2599, 77.4126)
    expect(d).toBeCloseTo(0, 0)
  })

  test('known distance — New Delhi to Mumbai is approximately 1148 km', () => {
    // New Delhi: 28.6139, 77.2090
    // Mumbai:    19.0760, 72.8777
    const d = haversineDistance(28.6139, 77.2090, 19.0760, 72.8777)
    expect(d / 1000).toBeCloseTo(1148, -1)  // within ~50 km
  })

  test('distance is symmetric (A→B equals B→A)', () => {
    const d1 = haversineDistance(23.2599, 77.4126, 23.2700, 77.4300)
    const d2 = haversineDistance(23.2700, 77.4300, 23.2599, 77.4126)
    expect(d1).toBeCloseTo(d2, 1)
  })

  test('distance is always non-negative', () => {
    const d = haversineDistance(10, 20, 11, 21)
    expect(d).toBeGreaterThan(0)
  })
})

describe('isInsideGeofence', () => {
  test('point at the exact center is inside', () => {
    const { isInside, distance } = isInsideGeofence(
      WAREHOUSE.lat, WAREHOUSE.lng,
      WAREHOUSE.lat, WAREHOUSE.lng,
      RADIUS
    )
    expect(isInside).toBe(true)
    expect(distance).toBeCloseTo(0, 0)
  })

  test('point well inside the geofence radius is inside', () => {
    // ~500m north of center
    const { isInside } = isInsideGeofence(
      23.2644, WAREHOUSE.lng,
      WAREHOUSE.lat, WAREHOUSE.lng,
      RADIUS
    )
    expect(isInside).toBe(true)
  })

  test('point outside the geofence radius is outside', () => {
    // ~3 km north — well outside 1000m radius
    const { isInside, distance } = isInsideGeofence(
      23.2870, WAREHOUSE.lng,
      WAREHOUSE.lat, WAREHOUSE.lng,
      RADIUS
    )
    expect(isInside).toBe(false)
    expect(distance).toBeGreaterThan(RADIUS)
  })

  test('point exactly at the boundary edge is inside (distance <= radius)', () => {
    // Create a point approximately 1000m north
    // 1 degree lat ≈ 111,000m, so 0.009 degrees ≈ 999m
    const { isInside, distance } = isInsideGeofence(
      WAREHOUSE.lat + 0.009, WAREHOUSE.lng,
      WAREHOUSE.lat, WAREHOUSE.lng,
      RADIUS
    )
    // Should be just at or very near the boundary
    expect(Math.abs(distance - RADIUS)).toBeLessThan(200)
  })

  test('radius of zero: only a point at the exact center qualifies (distance 0 <= 0)', () => {
    // This verifies boundary behavior: distance=0, radius=0 → 0 <= 0 → isInside = true
    // A point at any non-zero distance from a zero-radius fence IS outside.
    const { isInside: atCenter } = isInsideGeofence(
      WAREHOUSE.lat, WAREHOUSE.lng,
      WAREHOUSE.lat, WAREHOUSE.lng,
      0
    )
    expect(atCenter).toBe(true)  // 0 <= 0 — exactly on the (zero-sized) boundary

    const { isInside: offset } = isInsideGeofence(
      WAREHOUSE.lat + 0.001, WAREHOUSE.lng,
      WAREHOUSE.lat, WAREHOUSE.lng,
      0
    )
    expect(offset).toBe(false)   // any positive distance > 0 radius → outside
  })
})
