/** Geo helpers. Pure functions only (unit-tested). */

const R = 6371000; // Earth radius, metres
const toRad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in metres between two lat/lon points. */
export function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export type Fix = {
  lat: number;
  lon: number;
  /** Horizontal accuracy in metres (null if unknown). */
  accuracy: number | null;
  altitude: number | null;
  /** ms since epoch */
  t: number;
};

export const MAX_ACCURACY_M = 20;
/** Faster than ~2:00 /km between fixes is a GPS jump, not running. */
export const MAX_SPEED_MS = 8.5;

/**
 * Decide whether a new fix should extend the route, and by how much.
 * Rejects poor-accuracy fixes and impossible jumps; ignores sub-metre jitter.
 */
export function acceptFix(prev: Fix | null, next: Fix): { accept: boolean; meters: number } {
  if (next.accuracy != null && next.accuracy > MAX_ACCURACY_M) return { accept: false, meters: 0 };
  if (!prev) return { accept: true, meters: 0 };
  const meters = haversine(prev.lat, prev.lon, next.lat, next.lon);
  const dt = (next.t - prev.t) / 1000;
  if (dt <= 0) return { accept: false, meters: 0 };
  if (meters / dt > MAX_SPEED_MS) return { accept: false, meters: 0 };
  if (meters < 1) return { accept: false, meters: 0 };
  return { accept: true, meters };
}

/**
 * Project a route to an SVG path that fits `w`×`h` with `pad` padding, north up.
 * Used for the live-run map and the run-history thumbnails.
 */
export function routeToSvgPath(
  points: { lat: number; lon: number }[],
  w: number,
  h: number,
  pad = 4,
): string {
  if (points.length < 2) return '';
  const lat0 = points[0].lat;
  const kx = Math.cos(toRad(lat0));
  const xs = points.map((p) => p.lon * kx);
  const ys = points.map((p) => -p.lat);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = maxX - minX || 1e-9;
  const spanY = maxY - minY || 1e-9;
  const scale = Math.min((w - 2 * pad) / spanX, (h - 2 * pad) / spanY);
  const offX = (w - spanX * scale) / 2;
  const offY = (h - spanY * scale) / 2;
  return points
    .map((_, i) => {
      const x = (xs[i] - minX) * scale + offX;
      const y = (ys[i] - minY) * scale + offY;
      return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
}

/** Keep at most `max` points, evenly sampled, always keeping the last. */
export function downsample<T>(points: T[], max: number): T[] {
  if (points.length <= max) return points;
  const step = points.length / max;
  const out: T[] = [];
  for (let i = 0; i < max - 1; i++) out.push(points[Math.floor(i * step)]);
  out.push(points[points.length - 1]);
  return out;
}
