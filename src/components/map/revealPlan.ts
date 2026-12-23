// How a new route's reveal moves: the timing and the traveler's path, worked
// out ahead. Shared by the website (RouteReveal.web.tsx, which plays it frame
// by frame) and the phone app (RouteReveal.tsx, which plays it on the phone's
// graphics thread from the list `travelFrames` makes).
import { angleDelta } from '@/lib/heading';
import type { LatLng, TravelMode } from '@/lib/geo';

// Timeline (ms): the line draws, the traveler goes, holds, then fades.
export const DRAW_MS = 1200;
export const HOLD_MS = 450;
export const FADE_MS = 320;
// The trip, in ms: quick, longer for longer routes.
export const tripMs = (meters: number) => Math.min(3400, Math.max(1600, 1300 + meters * 2.2));
// Corners: slow to this share of full speed, starting this many meters out.
const CORNER_SPEED = 0.45;
const CORNER_REACH_M = 9;
// Behind the traveler, the route at this opacity (the demo uses 25% on a dark
// map; our map is light, so a little more keeps it readable).
export const TRAIL_OPACITY = 0.35;
// Stride cycles per second at full speed (the runner's legs, the wheels).
export const STRIDE_HZ: Record<TravelMode, number> = { walk: 3.4, skate: 1.1, bike: 2.2, drive: 0 };

const M_LAT = 110540;

/**
 * The route resampled every meter, with the time at which the traveler reaches
 * each sample: slower near corners, scaled so the whole trip takes `ms`.
 */
export function plan(positions: LatLng[], ms: number) {
  const kx = 111320 * Math.cos((positions[0].lat * Math.PI) / 180);
  const xy = positions.map((p) => [(p.lng - positions[0].lng) * kx, (p.lat - positions[0].lat) * M_LAT]);
  // Resample at 1 m.
  const pts: number[][] = [xy[0]];
  for (let i = 1; i < xy.length; i++) {
    const [ax, ay] = xy[i - 1];
    const [bx, by] = xy[i];
    const len = Math.hypot(bx - ax, by - ay);
    for (let d = 1; d <= len; d++) pts.push([ax + ((bx - ax) * d) / len, ay + ((by - ay) * d) / len]);
  }
  pts.push(xy[xy.length - 1]);
  const n = pts.length;
  const at = (i: number) => pts[Math.max(0, Math.min(n - 1, i))];
  const bearing = (a: number[], b: number[]) => (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI;
  // How sharply the path turns at each sample, looking 5 m either way (so
  // small kinks in the map data don't count as corners).
  const turn = pts.map((_, i) => Math.abs(angleDelta(bearing(at(i - 5), at(i)), bearing(at(i), at(i + 5)))));
  const speed = pts.map((_, i) => {
    let f = 1;
    for (let j = Math.max(0, i - CORNER_REACH_M); j <= Math.min(n - 1, i + CORNER_REACH_M); j++) {
      const sharp = Math.min(1, turn[j] / 80);
      const near = 1 - Math.abs(i - j) / (CORNER_REACH_M + 1);
      f = Math.min(f, 1 - (1 - CORNER_SPEED) * sharp * near);
    }
    return f;
  });
  // Time to each sample at unit speed, then scaled to the trip length.
  const time = [0];
  for (let i = 1; i < n; i++) time.push(time[i - 1] + 1 / ((speed[i - 1] + speed[i]) / 2));
  const scale = ms / time[n - 1];
  for (let i = 0; i < n; i++) time[i] *= scale;
  const toLatLng = (p: number[]): [number, number] => [positions[0].lat + p[1] / M_LAT, positions[0].lng + p[0] / kx];
  return { pts, time, speed, n, toLatLng, at, bearing };
}

export function lengthMeters(positions: LatLng[]) {
  let m = 0;
  const kx = 111320 * Math.cos((positions[0].lat * Math.PI) / 180);
  for (let i = 1; i < positions.length; i++) {
    m += Math.hypot((positions[i].lng - positions[i - 1].lng) * kx, (positions[i].lat - positions[i - 1].lat) * M_LAT);
  }
  return m;
}

export type Point = { x: number; y: number };

const mercator = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

/** Four corners around the route, whose places on screen say where everything else is. */
export function cornersOf(positions: LatLng[]): [LatLng, LatLng, LatLng, LatLng] {
  const lats = positions.map((p) => p.lat);
  const lngs = positions.map((p) => p.lng);
  const south = Math.min(...lats);
  const west = Math.min(...lngs);
  // Never a sliver: a route due north still gets a box with some width.
  const north = Math.max(Math.max(...lats), south + 0.002);
  const east = Math.max(Math.max(...lngs), west + 0.002);
  return [
    { lat: south, lng: west },
    { lat: south, lng: east },
    { lat: north, lng: west },
    { lat: north, lng: east },
  ];
}

/**
 * Turns positions into points on screen, from where the four corners are. A
 * flat map (turned or not) only needs three; the fourth is a check, and
 * undefined means the map is tilted, so a flat overlay wouldn't line up.
 */
export function projector(corners: LatLng[], on: Point[]): ((p: LatLng) => Point) | undefined {
  const [sw, se, nw, ne] = corners;
  if (on.length < 4 || on.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return undefined;
  const y0 = mercator(sw.lat);
  const project = (p: LatLng) => {
    const u = (p.lng - sw.lng) / (se.lng - sw.lng);
    const v = (mercator(p.lat) - y0) / (mercator(nw.lat) - y0);
    return {
      x: on[0].x + u * (on[1].x - on[0].x) + v * (on[2].x - on[0].x),
      y: on[0].y + u * (on[1].y - on[0].y) + v * (on[2].y - on[0].y),
    };
  };
  const check = project(ne);
  return Math.hypot(check.x - on[3].x, check.y - on[3].y) <= 6 ? project : undefined;
}

/** Drawings of one full stride, each a little further on. */
export const POSES = 12;
const FRAME_MS = 1000 / 60;

/** The whole trip as a list of frames, 60 a second: one entry per frame in each. */
export type TravelFrames = {
  ms: number;
  x: number[];
  y: number[];
  /** Share of the route behind the traveler, 0 to 1. */
  done: number[];
  /** Seen from above (the car): degrees clockwise from up. It counts on past 360, so it never spins back. */
  turn: number[];
  /** Seen from the side: 1 facing right, -1 left. */
  facing: number[];
  /** Which of the POSES drawings. */
  pose: number[];
};

export function travelFrames(positions: LatLng[], mode: TravelMode, project: (p: LatLng) => Point): TravelFrames {
  const ms = tripMs(lengthMeters(positions));
  const route = plan(positions, ms);
  const onScreen = (p: number[]) => {
    const [lat, lng] = route.toLatLng(p);
    return project({ lat, lng });
  };
  const out: TravelFrames = { ms, x: [], y: [], done: [], turn: [], facing: [], pose: [] };
  const count = Math.ceil(ms / FRAME_MS) + 1;
  let i = 0;
  let phase = 0;
  let facing = 1;
  let turn: number | undefined;
  for (let f = 0; f < count; f++) {
    const t = Math.min(ms, (f / (count - 1)) * ms);
    while (i < route.n - 1 && route.time[i + 1] <= t) i++;
    const frac = i < route.n - 1 ? (t - route.time[i]) / Math.max(1e-6, route.time[i + 1] - route.time[i]) : 0;
    const a = route.at(i);
    const b = route.at(i + 1);
    const here = onScreen([a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac]);
    // The way it's going, looking a few meters each way.
    const back = onScreen(route.at(i - 3));
    const ahead = onScreen(route.at(i + 4));
    const deg = (Math.atan2(ahead.x - back.x, back.y - ahead.y) * 180) / Math.PI;
    turn = turn === undefined ? deg : turn + angleDelta(turn, deg);
    if (Math.abs(ahead.x - back.x) > 1) facing = ahead.x > back.x ? 1 : -1;
    phase += (FRAME_MS / 1000) * STRIDE_HZ[mode] * Math.max(0.35, route.speed[i]);
    out.x.push(here.x);
    out.y.push(here.y);
    out.done.push(Math.min(1, (i + frac) / (route.n - 1)));
    out.turn.push(turn);
    out.facing.push(facing);
    out.pose.push(Math.floor((phase % 1) * POSES));
  }
  return out;
}
