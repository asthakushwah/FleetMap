/**
 * geofencing.test.js — Unit & engine tests for point-in-polygon geofencing.
 */
const { isPointInPolygon, getPolygonBounds, circleToPolygon } = require('../src/utils/geometry')

// In-memory Supabase store mock for testing geofenceService state transitions
const mockStore = {
  geofences: [],
  geofence_events: [],
  vehicle_geofence_states: [],
  notifications: [],
}

jest.mock('../src/models/db', () => {
  function makeBuilder(table) {
    let filters = []
    let limitVal = null

    const applyFilters = (rows) =>
      rows.filter((r) => filters.every(([col, val]) => r[col] === val))

    const builder = {
      select: () => builder,
      eq: (col, val) => {
        filters.push([col, val])
        return builder
      },
      limit: (n) => {
        limitVal = n
        return builder
      },
      insert: (payload) => {
        const row = {
          id: `${table}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          timestamp: new Date().toISOString(),
          created_at: new Date().toISOString(),
          ...payload,
        }
        mockStore[table].push(row)
        return {
          select: () => ({
            single: async () => ({ data: row, error: null }),
          }),
          then: (resolve) => resolve({ data: [row], error: null }),
        }
      },
      upsert: async (payload) => {
        const idx = mockStore[table].findIndex(
          (r) => r.vehicle_id === payload.vehicle_id && r.geofence_id === payload.geofence_id
        )
        if (idx >= 0) {
          mockStore[table][idx] = { ...mockStore[table][idx], ...payload }
        } else {
          mockStore[table].push({ id: `vgs_${Date.now()}`, ...payload })
        }
        return { data: [payload], error: null }
      },
      then: (resolve) => {
        let rows = applyFilters(mockStore[table])
        if (limitVal != null) rows = rows.slice(0, limitVal)
        resolve({ data: rows, error: null })
      },
    }
    return builder
  }

  return {
    supabase: {
      from: (table) => makeBuilder(table),
    },
  }
})

const { processLocationUpdate } = require('../src/services/geofenceService')

const POLYGON = [
  [23.2665, 77.4055],
  [23.2672, 77.4185],
  [23.2590, 77.4212],
  [23.2530, 77.4158],
  [23.2535, 77.4048],
]

const INSIDE = { lat: 23.2599, lng: 77.4126 }
const OUTSIDE = { lat: 23.2200, lng: 77.4126 }

describe('Geometry utilities', () => {
  test('isPointInPolygon detects interior and exterior coordinates accurately', () => {
    expect(isPointInPolygon(INSIDE.lat, INSIDE.lng, POLYGON)).toBe(true)
    expect(isPointInPolygon(OUTSIDE.lat, OUTSIDE.lng, POLYGON)).toBe(false)
  })

  test('getPolygonBounds computes centroid and enclosing radius', () => {
    const bounds = getPolygonBounds(POLYGON)
    expect(bounds.latitude).toBeGreaterThan(23.25)
    expect(bounds.longitude).toBeGreaterThan(77.40)
    expect(bounds.radius).toBeGreaterThan(400)
  })

  test('circleToPolygon converts circular center+radius to closed polygon vertices', () => {
    const poly = circleToPolygon(23.2599, 77.4126, 1000, 16)
    expect(poly).toHaveLength(16)
    expect(isPointInPolygon(23.2599, 77.4126, poly)).toBe(true)
  })
})

describe('Geofence Detection Engine (Polygon & Deduplication)', () => {
  const vehicle = { _id: 'veh-1', vehicle_id: 'FM-001', name: 'Alpha Truck' }

  beforeEach(() => {
    mockStore.geofences = [
      {
        id: 'gf-1',
        name: 'Bhopal Warehouse',
        description: JSON.stringify({ type: 'polygon', vertices: POLYGON, notes: '' }),
        latitude: 23.2599,
        longitude: 77.4126,
        radius: 900,
        enabled: true,
      },
    ]
    mockStore.geofence_events = []
    mockStore.vehicle_geofence_states = []
    mockStore.notifications = []
  })

  test('first observation inside polygon records state without emitting ENTER', async () => {
    const events = await processLocationUpdate(vehicle, INSIDE.lat, INSIDE.lng)
    expect(events).toHaveLength(0)
    expect(mockStore.vehicle_geofence_states[0].is_inside).toBe(true)
  })

  test('outside -> inside emits one ENTER event and persists one alert', async () => {
    await processLocationUpdate(vehicle, OUTSIDE.lat, OUTSIDE.lng)
    const events = await processLocationUpdate(vehicle, INSIDE.lat, INSIDE.lng)

    expect(events).toHaveLength(1)
    expect(events[0].event_type).toBe('ENTER')
    expect(mockStore.notifications).toHaveLength(1)
    expect(mockStore.notifications[0].type).toBe('geofence_enter')
  })

  test('repeated updates while staying inside do NOT emit duplicate ENTER events', async () => {
    await processLocationUpdate(vehicle, OUTSIDE.lat, OUTSIDE.lng)
    await processLocationUpdate(vehicle, INSIDE.lat, INSIDE.lng)
    const dup1 = await processLocationUpdate(vehicle, 23.2605, 77.4130)
    const dup2 = await processLocationUpdate(vehicle, 23.2585, 77.4115)

    expect(dup1).toHaveLength(0)
    expect(dup2).toHaveLength(0)
    expect(mockStore.geofence_events).toHaveLength(1)
  })

  test('inside -> outside emits one EXIT event', async () => {
    await processLocationUpdate(vehicle, INSIDE.lat, INSIDE.lng)
    const events = await processLocationUpdate(vehicle, OUTSIDE.lat, OUTSIDE.lng)

    expect(events).toHaveLength(1)
    expect(events[0].event_type).toBe('EXIT')
    expect(mockStore.notifications[0].type).toBe('geofence_exit')
  })

  test('disabled geofences are ignored', async () => {
    mockStore.geofences[0].enabled = false
    await processLocationUpdate(vehicle, OUTSIDE.lat, OUTSIDE.lng)
    const events = await processLocationUpdate(vehicle, INSIDE.lat, INSIDE.lng)
    expect(events).toHaveLength(0)
  })

  test('invalid coordinates are rejected safely', async () => {
    const res1 = await processLocationUpdate(vehicle, 999, 77.41)
    const res2 = await processLocationUpdate(vehicle, null, 77.41)
    expect(res1).toHaveLength(0)
    expect(res2).toHaveLength(0)
  })
})
