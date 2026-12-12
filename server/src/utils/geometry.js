/**
 * geometry.js — Geospatial utilities for point-in-polygon geofencing and
 * point-to-route-segment distance calculation.
 */
const { haversineDistance } = require('./haversine')

/**
 * Normalize a vertex from [lat, lng] or { lat, lng } to [lat, lng].
 */
function normalizePoint(pt) {
  if (Array.isArray(pt) && pt.length >= 2) {
    return [Number(pt[0]), Number(pt[1])]
  }
  if (pt && typeof pt === 'object' && pt.lat != null && pt.lng != null) {
    return [Number(pt.lat), Number(pt.lng)]
  }
  return null
}

/**
 * Normalize an array of polygon vertices to [[lat, lng], ...].
 */
function normalizePolygon(vertices) {
  if (!Array.isArray(vertices)) return []
  return vertices
    .map(normalizePoint)
    .filter((pt) => pt && !Number.isNaN(pt[0]) && !Number.isNaN(pt[1]))
}

/**
 * Point-in-polygon check using the ray-casting algorithm.
 * Works accurately at city/regional scales without external dependencies.
 *
 * @param {number} lat
 * @param {number} lng
 * @param {Array<[number, number]>} polygon - Array of [lat, lng] vertices
 * @returns {boolean}
 */
function isPointInPolygon(lat, lng, polygon) {
  const poly = normalizePolygon(polygon)
  if (poly.length < 3) return false

  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0]
    const yi = poly[i][1]
    const xj = poly[j][0]
    const yj = poly[j][1]

    // Check if point lies cleanly on an edge/vertex
    const onSegment =
      Math.abs((xj - xi) * (lng - yi) - (yj - yi) * (lat - xi)) < 1e-12 &&
      lat >= Math.min(xi, xj) - 1e-12 &&
      lat <= Math.max(xi, xj) + 1e-12 &&
      lng >= Math.min(yi, yj) - 1e-12 &&
      lng <= Math.max(yi, yj) + 1e-12
    if (onSegment) return true

    const intersect =
      yi > lng !== yj > lng &&
      lat < ((xj - xi) * (lng - yi)) / (yj - yi) + xi
    if (intersect) inside = !inside
  }
  return inside
}

/**
 * Compute centroid and enclosing radius (in meters) for a polygon.
 */
function getPolygonBounds(polygon) {
  const poly = normalizePolygon(polygon)
  if (poly.length === 0) {
    return { latitude: 0, longitude: 0, radius: 500 }
  }

  let sumLat = 0
  let sumLng = 0
  for (const [lat, lng] of poly) {
    sumLat += lat
    sumLng += lng
  }
  const centroidLat = sumLat / poly.length
  const centroidLng = sumLng / poly.length

  let maxDist = 0
  for (const [lat, lng] of poly) {
    const d = haversineDistance(centroidLat, centroidLng, lat, lng)
    if (d > maxDist) maxDist = d
  }

  return {
    latitude: Number(centroidLat.toFixed(6)),
    longitude: Number(centroidLng.toFixed(6)),
    radius: Math.max(50, Math.round(maxDist)),
  }
}

/**
 * Convert a circular geofence into a 16-vertex geographic polygon approximation.
 */
function circleToPolygon(centerLat, centerLng, radiusMeters, sides = 16) {
  const vertices = []
  const earthRadius = 6_371_000
  const latRad = (centerLat * Math.PI) / 180

  for (let i = 0; i < sides; i++) {
    const angle = (2 * Math.PI * i) / sides
    const dLat = (radiusMeters * Math.cos(angle)) / earthRadius
    const dLng = (radiusMeters * Math.sin(angle)) / (earthRadius * Math.cos(latRad))
    vertices.push([
      Number((centerLat + (dLat * 180) / Math.PI).toFixed(6)),
      Number((centerLng + (dLng * 180) / Math.PI).toFixed(6)),
    ])
  }
  return vertices
}

/**
 * Distance in meters from a point to a route segment [p1, p2].
 */
function pointToSegmentDistance(lat, lng, p1, p2) {
  const refLatRad = (lat * Math.PI) / 180
  const metersPerDegLat = 111_132.92
  const metersPerDegLng = 111_319.49 * Math.cos(refLatRad)

  const ax = (p1.lng - lng) * metersPerDegLng
  const ay = (p1.lat - lat) * metersPerDegLat
  const bx = (p2.lng - lng) * metersPerDegLng
  const by = (p2.lat - lat) * metersPerDegLat

  const dx = bx - ax
  const dy = by - ay
  const lenSq = dx * dx + dy * dy

  if (lenSq === 0) {
    return haversineDistance(lat, lng, p1.lat, p1.lng)
  }

  let t = -(ax * dx + ay * dy) / lenSq
  t = Math.max(0, Math.min(1, t))

  const projLat = p1.lat + t * (p2.lat - p1.lat)
  const projLng = p1.lng + t * (p2.lng - p1.lng)
  return haversineDistance(lat, lng, projLat, projLng)
}

module.exports = {
  normalizePolygon,
  isPointInPolygon,
  getPolygonBounds,
  circleToPolygon,
  pointToSegmentDistance,
}
