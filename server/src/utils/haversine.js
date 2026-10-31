/**
 * haversine.js — Geographic distance calculation.
 *
 * The Haversine formula calculates the great-circle distance between two
 * points on a sphere given their latitude and longitude in degrees.
 *
 * Why Haversine and not Euclidean distance?
 * On a flat plane, distance = sqrt((x2-x1)^2 + (y2-y1)^2).
 * But latitude and longitude are angles on a sphere. One degree of
 * longitude is about 111 km at the equator but shrinks to 0 near the poles.
 * Haversine accounts for Earth's curvature, giving accurate distances
 * even for points thousands of kilometers apart.
 *
 * For fleet tracking purposes, Haversine is ideal — it's simple, accurate
 * enough, and handles city-scale distances (1–100 km) perfectly.
 */

const EARTH_RADIUS_METERS = 6_371_000  // Mean radius of Earth in meters

/**
 * Convert degrees to radians.
 */
function toRad(degrees) {
  return degrees * (Math.PI / 180)
}

/**
 * Calculate the straight-line distance between two geographic points.
 *
 * @param {number} lat1 - Latitude of point 1 (degrees)
 * @param {number} lon1 - Longitude of point 1 (degrees)
 * @param {number} lat2 - Latitude of point 2 (degrees)
 * @param {number} lon2 - Longitude of point 2 (degrees)
 * @returns {number} Distance in meters
 */
function haversineDistance(lat1, lon1, lat2, lon2) {
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) ** 2

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))

  return EARTH_RADIUS_METERS * c
}

/**
 * Determine whether a point is inside a circular geofence.
 *
 * @param {number} pointLat   - Vehicle latitude
 * @param {number} pointLon   - Vehicle longitude
 * @param {number} centerLat  - Geofence center latitude
 * @param {number} centerLon  - Geofence center longitude
 * @param {number} radiusMeters - Geofence radius
 * @returns {{ isInside: boolean, distance: number }}
 */
function isInsideGeofence(pointLat, pointLon, centerLat, centerLon, radiusMeters) {
  const distance = haversineDistance(pointLat, pointLon, centerLat, centerLon)
  return { isInside: distance <= radiusMeters, distance }
}

module.exports = { haversineDistance, isInsideGeofence, toRad }
