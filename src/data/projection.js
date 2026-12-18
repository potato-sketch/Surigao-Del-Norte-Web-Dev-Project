// Shared lat/lng -> scene projection (1 scene unit = 1 km).
// x grows east, z grows south (three.js: -z is "north" on screen).
export const PROJECTION = { lat0: 9.75, lng0: 125.8, kmPerDegLat: 110.57 };

export function project(lat, lng) {
  const kmPerDegLng = 111.32 * Math.cos((PROJECTION.lat0 * Math.PI) / 180);
  return [(lng - PROJECTION.lng0) * kmPerDegLng, -(lat - PROJECTION.lat0) * PROJECTION.kmPerDegLat];
}
