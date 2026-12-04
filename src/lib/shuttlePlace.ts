import FOOTPRINTS from '@/data/buildingFootprints.json';
import type { CampusLocation } from '@/data/locations';
import type { ShuttleRoute } from '@/data/shuttle';
import { haversineMeters, type LatLng } from './geo';
import { findRoute } from './routing/router';
import { findNearest } from './search';
import { SpatialIndex, spatialEngineReady } from './spatial/engine';

/** A physical stop: one curbside spot, which several routes may serve. */
export type Stop = { stopId: number; name: string; lat: number; lng: number; routeIds: number[] };

/** Each stop once, however many routes serve it (a hash map keyed by stop). O(S). */
export function uniqueStops(routes: ShuttleRoute[]): Stop[] {
  const m = new Map<number, Stop>();
  for (const r of routes)
    for (const s of r.stops) {
      const e = m.get(s.stopId) ?? { stopId: s.stopId, name: s.name, lat: s.lat, lng: s.lng, routeIds: [] };
      if (!e.routeIds.includes(r.id)) e.routeIds.push(r.id);
      m.set(s.stopId, e);
    }
  return [...m.values()];
}

// The stops in the C++ k-d tree, built once per stop list after the engine loads.
let stopIndex: { stops: Stop[]; index: SpatialIndex } | null = null;
function stopsNearestInLine(p: LatLng, stops: Stop[], k: number): Stop[] {
  if (stopIndex?.stops !== stops && spatialEngineReady()) {
    stopIndex?.index.free();
    const index = SpatialIndex.fromLatLng(stops);
    stopIndex = index ? { stops, index } : null;
  }
  if (stopIndex?.stops === stops) return stopIndex.index.kNearest(p, k).map((n) => stops[n.id]);
  // Before the engine loads (or on native): measure them all.
  return [...stops].sort((a, b) => haversineMeters(p, a) - haversineMeters(p, b)).slice(0, k);
}

export type NearestStop = { stop: Stop; walkSeconds: number; meters: number; path?: LatLng[] };

/**
 * The stop you can walk to soonest. Filter and refine, like the nearest-places
 * search: the k-d tree gives the 4 closest stops in a straight line
 * (O(log S) each), then A* over the campus paths times the walk to each, and
 * the quickest wins. A stop across a building or a fence loses to one that's
 * a little farther but straight down the path.
 */
export function nearestStop(p: LatLng, stops: Stop[]): NearestStop | undefined {
  let best: NearestStop | undefined;
  for (const stop of stopsNearestInLine(p, stops, 4)) {
    const route = findRoute(p, stop, 'walk');
    const meters = route?.meters ?? haversineMeters(p, stop);
    const walkSeconds = route ? route.seconds : meters / 1.3;
    if (!best || walkSeconds < best.walkSeconds) best = { stop, walkSeconds, meters, path: route?.coords };
  }
  return best;
}

const OUTLINES = FOOTPRINTS as unknown as Record<string, [number, number][]>;

/** Ray casting: does the outline contain p? O(edges). */
function inside(p: LatLng, ring: [number, number][]) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [aLat, aLng] = ring[i];
    const [bLat, bLng] = ring[j];
    if (aLat > p.lat !== bLat > p.lat && p.lng < ((bLng - aLng) * (p.lat - aLat)) / (bLat - aLat) + aLng) hit = !hit;
  }
  return hit;
}

/**
 * The map building you're inside, if any. The k-d tree narrows the 46 outlined
 * buildings to the 6 whose pins are closest, and only their outlines are
 * tested (point in polygon). Indoors GPS drifts, so an outline is widened by
 * a few meters.
 */
export function buildingAt(p: LatLng): CampusLocation | undefined {
  for (const { location } of findNearest(p, { k: 6 })) {
    const ring = OUTLINES[location.id];
    if (!ring) continue;
    if (inside(p, ring) || edgeMeters(p, ring) < 6) return location;
  }
  return undefined;
}

function edgeMeters(p: LatLng, ring: [number, number][]) {
  const kx = 111320 * Math.cos((p.lat * Math.PI) / 180);
  let best = Infinity;
  for (let i = 1; i < ring.length; i++) {
    const ax = (ring[i - 1][1] - p.lng) * kx;
    const ay = (ring[i - 1][0] - p.lat) * 110540;
    const dx = (ring[i][1] - ring[i - 1][1]) * kx;
    const dy = (ring[i][0] - ring[i - 1][0]) * 110540;
    const l = dx * dx + dy * dy;
    const k = l ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l)) : 0;
    best = Math.min(best, Math.hypot(ax + dx * k, ay + dy * k));
  }
  return best;
}

/** The outline of a building, for drawing it. */
export const outlineOf = (placeId: string): LatLng[] | undefined => OUTLINES[placeId]?.map(([lat, lng]) => ({ lat, lng }));
