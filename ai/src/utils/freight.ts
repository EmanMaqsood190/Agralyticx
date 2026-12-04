/*
 * Shared helpers for freight / transport requests.
 *
 * Locations are free text, so we match them by keyword against a small
 * list of known towns and mandis. That keeps the map and the distance
 * estimate working without a geocoding backend.
 */

export const LOCATION_COORDS: Array<[string, [number, number]]> = [
  ['rahim yar khan', [28.4202, 70.2952]],
  ['umerkot', [25.3616, 69.7362]],
  ['kunri', [25.2637, 69.7326]],
  ['karachi', [24.8607, 67.0011]],
  ['toba tek singh', [30.9709, 72.4839]],
  ['bahawalpur', [29.3956, 71.6836]],
  ['faisalabad', [31.4180, 73.0790]],
  ['sargodha', [32.0740, 72.6861]],
  ['chiniot', [31.7200, 72.9781]],
  ['multan', [30.1575, 71.5249]],
  ['vehari', [30.0333, 72.3500]],
  ['lahore', [31.5497, 74.3436]]
];

// Pakistan-wide fallback
export const DEFAULT_CENTER: [number, number] = [30.3753, 69.3451];

export function getCoords(location: string): [number, number] {
  const lower = String(location || '').toLowerCase();
  const match = LOCATION_COORDS.find(([keyword]) => lower.includes(keyword));
  if (match) return match[1];

  // Deterministic fallback so unmatched free-text locations still get a
  // stable (if approximate) pin instead of all collapsing onto one point.
  let hash = 0;
  for (let i = 0; i < lower.length; i++) {
    hash = (hash * 31 + lower.charCodeAt(i)) % 1000;
  }
  return [
    DEFAULT_CENTER[0] + ((hash % 100) - 50) / 100,
    DEFAULT_CENTER[1] + ((hash % 70) - 35) / 100
  ];
}

export function haversineKm(a: [number, number], b: [number, number]): number {
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLon = ((b[1] - a[1]) * Math.PI) / 180;
  const lat1 = (a[0] * Math.PI) / 180;
  const lat2 = (b[0] * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/** Rough straight-line distance between two free-text locations. */
export function estimateDistanceKm(from: string, to: string): number {
  return Math.round(haversineKm(getCoords(from), getCoords(to)));
}