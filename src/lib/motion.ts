import type { LatLng } from './geo';

/**
 * Phone GPS reports about once per second, so drawing each fix as it arrives
 * makes the dot jump (11 m per jump at 25 mph). Between fixes we predict where
 * the user is from their last speed and heading (dead reckoning), and ease the
 * drawn dot toward that prediction every animation frame.
 *
 * Predicting too far is what made the dot overshoot when someone stopped, so
 * the prediction is careful:
 * - it never runs much past when the next fix is due (fixes come at a steady
 *   rhythm; `interval` is the recent one), easing off before that point;
 * - when the fixes show the user slowing down (`accel` < 0), it follows that
 *   braking curve and stops where they would stop;
 * - the motion sensors can say the user has stopped (`stoppedAt`, from
 *   lib/useCompass.ts) long before GPS does; then the prediction freezes there.
 */
export type Motion = {
  position: LatLng;
  /** Meters per second, when known. */
  speed?: number;
  /** Degrees, 0 = north, when known. */
  heading?: number;
  /** When this fix arrived (Date.now() clock). */
  receivedAt: number;
  /** Change in speed since the previous fix (m/s²); only braking is used. */
  accel?: number;
  /** Recent time between fixes (ms). */
  interval?: number;
};

// Below this speed, movement between fixes is mostly GPS noise.
const MIN_PREDICT_SPEED = 0.7;
// The prediction runs straight until this share of the time to the next fix,
// then eases off, never passing 1.1 x that time.
const KNEE = 0.75;
const TAIL = 0.35;
// How hard a brake the prediction believes (m/s²): a firm stop in a car.
const MAX_BRAKE = 6;
// How quickly the drawn dot catches up with the prediction (time constant).
const SMOOTH_MS = 140;
// A jump bigger than this (e.g. GPS recovering indoors) is drawn at once, not glided.
const SNAP_METERS = 120;

const M_PER_DEG_LAT = 110_540;
const mPerDegLng = (lat: number) => 111_320 * Math.cos((lat * Math.PI) / 180);

/**
 * How far past its last fix the user probably is at `now` (meters).
 * `stoppedAt`: when the motion sensors saw the user stop, if they did.
 */
export function predictDistance(m: Motion, now: number, stoppedAt?: number): number {
  const { speed, heading } = m;
  if (speed === undefined || heading === undefined || speed < MIN_PREDICT_SPEED) return 0;
  const end = stoppedAt !== undefined && stoppedAt > m.receivedAt ? Math.min(now, stoppedAt) : now;
  const horizon = Math.min(1.5, Math.max(0.5, (m.interval ?? 1000) / 1000));
  let t = Math.max(0, (end - m.receivedAt) / 1000);
  const knee = KNEE * horizon;
  if (t > knee) t = knee + TAIL * horizon * (1 - Math.exp(-(t - knee) / (TAIL * horizon)));
  const a = Math.max(-MAX_BRAKE, Math.min(0, m.accel ?? 0));
  if (a < 0) {
    const tStop = -speed / a;
    const tt = Math.min(t, tStop);
    return speed * tt + 0.5 * a * tt * tt;
  }
  return speed * t;
}

/** A point `meters` from `from` toward `heading` (degrees). */
export function offset(from: LatLng, heading: number, meters: number): LatLng {
  const rad = (heading * Math.PI) / 180;
  return {
    lat: from.lat + (meters * Math.cos(rad)) / M_PER_DEG_LAT,
    lng: from.lng + (meters * Math.sin(rad)) / mPerDegLng(from.lat),
  };
}

/** Where the user probably is at `now`, given their last fix, in a straight line. */
export function predictPosition(m: Motion, now: number, stoppedAt?: number): LatLng {
  const d = predictDistance(m, now, stoppedAt);
  return d > 0 && m.heading !== undefined ? offset(m.position, m.heading, d) : m.position;
}

/**
 * The closest point to `p` on a path (looking only at its first few
 * segments, near the user), with the segment it's on and how far off it is.
 */
export function projectOntoPath(path: LatLng[], p: LatLng, maxSegments = 24): { index: number; point: LatLng; meters: number } | null {
  if (path.length < 2) return null;
  const kx = mPerDegLng(p.lat);
  let best: { index: number; point: LatLng; meters: number } | null = null;
  const last = Math.min(path.length - 2, maxSegments - 1);
  for (let i = 0; i <= last; i++) {
    const ax = (path[i].lng - p.lng) * kx;
    const ay = (path[i].lat - p.lat) * M_PER_DEG_LAT;
    const bx = (path[i + 1].lng - p.lng) * kx;
    const by = (path[i + 1].lat - p.lat) * M_PER_DEG_LAT;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
    const x = ax + t * dx;
    const y = ay + t * dy;
    const d = Math.hypot(x, y);
    if (!best || d < best.meters) best = { index: i, point: { lat: p.lat + y / M_PER_DEG_LAT, lng: p.lng + x / kx }, meters: d };
  }
  return best;
}

/** The point `meters` further along a path from a point on its segment `index` (stops at the end). */
export function advanceAlong(path: LatLng[], from: { index: number; point: LatLng }, meters: number): LatLng {
  let here = from.point;
  let left = meters;
  for (let i = from.index + 1; i < path.length && left > 0; i++) {
    const next = path[i];
    const kx = mPerDegLng(here.lat);
    const seg = Math.hypot((next.lng - here.lng) * kx, (next.lat - here.lat) * M_PER_DEG_LAT);
    if (seg >= left) {
      const f = left / seg;
      return { lat: here.lat + (next.lat - here.lat) * f, lng: here.lng + (next.lng - here.lng) * f };
    }
    left -= seg;
    here = next;
  }
  return here;
}

/** One animation-frame step of the drawn position toward the target. */
export function smoothToward(shown: LatLng, target: LatLng, frameMs: number): LatLng {
  const dy = (target.lat - shown.lat) * M_PER_DEG_LAT;
  const dx = (target.lng - shown.lng) * mPerDegLng(shown.lat);
  const d2 = dx * dx + dy * dy;
  // Far: jump. Within half a centimeter: arrive exactly, so an easing that
  // would otherwise creep closer forever lets the map's animation loop rest.
  if (d2 > SNAP_METERS * SNAP_METERS || d2 < 0.005 * 0.005) return target;
  const a = 1 - Math.exp(-frameMs / SMOOTH_MS);
  return { lat: shown.lat + (target.lat - shown.lat) * a, lng: shown.lng + (target.lng - shown.lng) * a };
}
