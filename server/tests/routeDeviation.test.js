/**
 * routeDeviation.test.js — Pure unit tests for route deviation logic.
 *
 * These tests use no MongoDB and run instantly.
 */
const { distanceToRoute } = require('../src/services/routeService')

describe('distanceToRoute', () => {
  test('returns ~0 when vehicle is at the first waypoint', () => {
    const waypoints = [
      { lat: 23.2599, lng: 77.4126 },
      { lat: 23.2700, lng: 77.4200 },
    ]
    const d = distanceToRoute(23.2599, 77.4126, waypoints)
    expect(d).toBeCloseTo(0, 0)
  })

  test('returns ~0 when vehicle is at the second waypoint', () => {
    const waypoints = [
      { lat: 23.2599, lng: 77.4126 },
      { lat: 23.2700, lng: 77.4200 },
    ]
    const d = distanceToRoute(23.2700, 77.4200, waypoints)
    expect(d).toBeCloseTo(0, 0)
  })

  test('returns Infinity for an empty route', () => {
    const d = distanceToRoute(23.2599, 77.4126, [])
    expect(d).toBe(Infinity)
  })

  test('returns ~0 when vehicle is on the line segment midpoint between two waypoints', () => {
    const waypoints = [
      { lat: 23.2500, lng: 77.4126 },
      { lat: 23.2700, lng: 77.4126 },
    ]
    const d = distanceToRoute(23.2600, 77.4126, waypoints)
    expect(d).toBeLessThan(5)
  })

  test('returns positive distance when vehicle is off-route', () => {
    const waypoints = [
      { lat: 23.2599, lng: 77.4126 },
      { lat: 23.2700, lng: 77.4126 },
    ]
    // ~5 km east of the route
    const d = distanceToRoute(23.2599, 77.5000, waypoints)
    expect(d).toBeGreaterThan(1000) // at least 1 km away
  })
})
