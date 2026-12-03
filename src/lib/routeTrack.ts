import type { LatLng } from '@/lib/geo';

/**
 * Keeps a bus on its route line.
 *
 * A route is a closed loop of points. We flatten it once into local meters and
 * store the running distance at every point (an array, O(P) space), so any
 * spot on the route is a single number: meters along the loop, `s`.
 *
 * - project(): where on the route a GPS fix sits. One pass over the
 *   segments, O(P) per fix (a few hundred points, every 3 s per bus).
 * - pointAt(): the lat/lng at `s`, by binary search on the running
 *   distances, O(log P) per animation frame.
 *
 * A bus then glides by moving `s` forward along the loop, so between fixes it
 * follows the road the route takes instead of cutting a straight line across
 * the grass.
 */

export type RouteTrack = {
  /** Points in local meters (x east, y north). */
  x: Float64Array;
  y: Float64Array;
  /** Meters from the first point to each point. */
  cum: Float64Array;
  total: number;
  lat0: number;
  lng0: number;
  kx: number;
};

const M_LAT = 110540;

export function buildTrack(points: LatLng[]): RouteTrack {
  const lat0 = points[0]?.lat ?? 0;
  const lng0 = points[0]?.lng ?? 0;
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const n = points.length;
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const cum = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    x[i] = (points[i].lng - lng0) * kx;
    y[i] = (points[i].lat - lat0) * M_LAT;
    if (i > 0) cum[i] = cum[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]);
  }
  return { x, y, cum, total: n ? cum[n - 1] : 0, lat0, lng0, kx };
}

/** Compass bearing (0 = north, clockwise) of the segment from point i to i + 1. */
function segBearing(t: RouteTrack, i: number) {
  const b = (Math.atan2(t.x[i + 1] - t.x[i], t.y[i + 1] - t.y[i]) * 180) / Math.PI;
  return (b + 360) % 360;
}

const angleGap = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);

/** Meters forward along the loop from s0 to s1, in [0, total). */
export function forwardGap(t: RouteTrack, s0: number, s1: number) {
  const g = (s1 - s0) % t.total;
  return g < 0 ? g + t.total : g;
}

/**
 * Where a GPS fix sits on the route. Two-way streets put the route on the same
 * road twice, so the nearest segment alone can pick the wrong side: a segment
 * that points against the bus's heading, or one far ahead of where the bus just
 * was, costs extra.
 */
export function project(t: RouteTrack, p: LatLng, opts: { heading?: number; moving?: boolean; hint?: number } = {}) {
  const px = (p.lng - t.lng0) * t.kx;
  const py = (p.lat - t.lat0) * M_LAT;
  let best = { s: 0, dist: Infinity, score: Infinity };
  for (let i = 0; i + 1 < t.x.length; i++) {
    const dx = t.x[i + 1] - t.x[i];
    const dy = t.y[i + 1] - t.y[i];
    const len2 = dx * dx + dy * dy;
    if (!len2) continue;
    const k = Math.max(0, Math.min(1, ((px - t.x[i]) * dx + (py - t.y[i]) * dy) / len2));
    const dist = Math.hypot(t.x[i] + dx * k - px, t.y[i] + dy * k - py);
    if (dist > best.score) continue; // can't win even with no penalty
    const s = t.cum[i] + Math.sqrt(len2) * k;
    let score = dist;
    if (opts.moving && opts.heading !== undefined && angleGap(segBearing(t, i), opts.heading) > 100) score += 35;
    if (opts.hint !== undefined) {
      const ahead = forwardGap(t, opts.hint, s);
      // A bus covers well under 400 m between fixes, and GPS jitter can put it
      // a little behind; anything else is the far side of the loop.
      if (ahead > 400 && t.total - ahead > 40) score += 35;
    }
    if (score < best.score) best = { s, dist, score };
  }
  return { s: best.s, dist: best.dist };
}

/** The point and travel direction at `s` meters along the loop. */
export function pointAt(t: RouteTrack, s: number): { lat: number; lng: number; bearing: number } {
  const n = t.x.length;
  if (n < 2 || !t.total) return { lat: t.lat0, lng: t.lng0, bearing: 0 };
  const d = ((s % t.total) + t.total) % t.total;
  // Last point with cum <= d.
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (t.cum[mid] <= d) lo = mid;
    else hi = mid - 1;
  }
  const i = Math.min(lo, n - 2);
  const len = t.cum[i + 1] - t.cum[i];
  const k = len ? (d - t.cum[i]) / len : 0;
  const x = t.x[i] + (t.x[i + 1] - t.x[i]) * k;
  const y = t.y[i] + (t.y[i + 1] - t.y[i]) * k;
  return { lat: t.lat0 + y / M_LAT, lng: t.lng0 + x / t.kx, bearing: segBearing(t, i) };
}

/** Farther than this from its route line, a bus is drawn where GPS puts it (a detour, the depot). */
export const ON_LINE_M = 45;
