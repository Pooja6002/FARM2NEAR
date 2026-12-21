const EARTH_RADIUS_KM = 6371;
const KM_PER_DEG_LAT = 111.32;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Great-circle distance between two WGS84 coordinates in kilometers.
 */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const rLat1 = toRadians(lat1);
  const rLat2 = toRadians(lat2);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(rLat1) * Math.cos(rLat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export interface GeoBoundingBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

/**
 * Computes a fast index-friendly latitude/longitude bounding box
 * used to pre-filter rows before applying the exact Haversine formula.
 */
export function boundingBox(lat: number, lng: number, radiusKm: number): GeoBoundingBox {
  const latDelta = radiusKm / KM_PER_DEG_LAT;
  const cosLat = Math.max(Math.cos(toRadians(lat)), 1e-6);
  const lngDelta = radiusKm / (KM_PER_DEG_LAT * cosLat);

  return {
    minLat: Math.max(-90, lat - latDelta),
    maxLat: Math.min(90, lat + latDelta),
    minLng: Math.max(-180, lng - lngDelta),
    maxLng: Math.min(180, lng + lngDelta),
  };
}
