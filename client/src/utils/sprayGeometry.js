/**
 * sprayGeometry.js
 * Computes Leaflet latlng points for sprinkler spray coverage visualization.
 *
 * Pattern angles:
 *   1/4 = 90°  (quarter circle)
 *   1/2 = 180° (half circle)
 *   Full = 360° (full circle)
 *
 * rotation offsets the entire arc. Distance in feet is converted to meters.
 */
import Gv from '../config/appConfig';

const FT_TO_M = Gv.ftToM;

/**
 * Convert degrees to radians.
 */
function toRad(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Get a point at a given bearing and distance (in meters) from a center lat/lng.
 * Uses the Haversine / geodesic approximation.
 * @param {number} lat - Center latitude
 * @param {number} lng - Center longitude
 * @param {number} bearingDeg - Bearing in degrees (0 = north, 90 = east)
 * @param {number} distMeters - Distance in meters
 * @returns {[number, number]} [lat, lng]
 */
function pointAtBearing(lat, lng, bearingDeg, distMeters) {
  const R = 6371000; // Earth radius in meters
  const brng = toRad(bearingDeg);
  const lat1 = toRad(lat);
  const lon1 = toRad(lng);
  const d = distMeters;

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(d / R) +
    Math.cos(lat1) * Math.sin(d / R) * Math.cos(brng)
  );
  const lon2 = lon1 + Math.atan2(
    Math.sin(brng) * Math.sin(d / R) * Math.cos(lat1),
    Math.cos(d / R) - Math.sin(lat1) * Math.sin(lat2)
  );

  return [lat2 * (180 / Math.PI), lon2 * (180 / Math.PI)];
}

/**
 * Generate spray arc polygon(s) for a sprinkler.
 * Returns an array of polygon point-arrays (one polygon per arc lobe).
 * Most patterns return a single polygon; 'Center Strip' returns two
 * (a 45° lobe on the left and a 45° lobe on the right, 180° apart).
 *
 * @param {number} lat - Center latitude
 * @param {number} lng - Center longitude
 * @param {number} distanceFeet - Spray distance in feet
 * @param {string} pattern - '1/4', '1/2', 'Full', or 'Center Strip'
 * @param {number} rotation - Rotation offset in degrees (0-360, where 0 = north)
 * @param {number} segments - Number of segments for the arc per 90° (default 24)
 * @returns {[number, number][][]} Array of polygon point arrays
 */
export function getSprayArcPoints(lat, lng, distanceFeet, pattern, rotation = 0, segments = 24) {
  const distM = distanceFeet * FT_TO_M;

  if (pattern === 'Full') {
    // Generate points around a full circle — single polygon
    const points = [[lat, lng]];
    for (let i = 0; i <= segments; i++) {
      const bearing = (i / segments) * 360;
      points.push(pointAtBearing(lat, lng, bearing, distM));
    }
    points.push([lat, lng]);
    return [points];
  }

  // Helper: build one wedge polygon from center with given start bearing and sweep
  function buildWedge(startBearing, sweepDeg) {
    const arcSeg = Math.max(4, Math.round(segments * (sweepDeg / 360)));
    const pts = [[lat, lng]];
    for (let i = 0; i <= arcSeg; i++) {
      const bearing = startBearing + (i / arcSeg) * sweepDeg;
      pts.push(pointAtBearing(lat, lng, bearing, distM));
    }
    pts.push([lat, lng]);
    return pts;
  }

  if (pattern === 'Center Strip') {
    // Two 45° lobes, 180° apart. rotation controls the center of the first lobe.
    const bearingCenter = rotation + 90; // convert app rotation → compass bearing
    const lobe1 = buildWedge(bearingCenter - 22.5, 45);
    const lobe2 = buildWedge(bearingCenter + 180 - 22.5, 45);
    return [lobe1, lobe2];
  }

  // Standard patterns: 1/4 = 90°, 1/2 = 180°
  let sweepDeg;
  if (pattern === '1/4') sweepDeg = 90;
  else if (pattern === '1/2') sweepDeg = 180;
  else sweepDeg = 360; // fallback

  const bearingCenter = rotation + 90;
  const startBearing = bearingCenter - sweepDeg / 2;
  const arcSegments = Math.max(4, Math.round(segments * (sweepDeg / 360)));

  const points = [[lat, lng]];
  for (let i = 0; i <= arcSegments; i++) {
    const bearing = startBearing + (i / arcSegments) * sweepDeg;
    points.push(pointAtBearing(lat, lng, bearing, distM));
  }
  points.push([lat, lng]);

  return [points];
}

/**
 * Default sprinkler factory.
 */
export function createSprinkler(id, lat, lng) {
  return {
    id,
    lat,
    lng,
    brand: 'Toro',
    type: 'Spray Head',
    distance: 12,
    pattern: 'Full',
    rotation: 0,
    zone: 1,
    color: '#4fc3ff',
  };
}