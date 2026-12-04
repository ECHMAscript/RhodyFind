import type { ShuttleRoute } from '@/data/shuttle';
import type { LatLng } from './geo';
import { LLRBTree } from './llrb';
import { forwardGap, project, type RouteTrack } from './routeTrack';

/**
 * The departures board: every bus's next arrival at every stop (and, when
 * you're inside a building, when each bus passes it), ordered by time.
 *
 * Data structure: one left-leaning red-black tree (lib/llrb.ts) keyed by
 * (where, when, which bus). Keys sort by place first, so one place's
 * departures sit side by side in time order:
 *   - the board for a place is a range query from (place, now) to
 *     (place, now + 1 h): O(log n + k) for k rows shown;
 *   - the next bus anywhere is the smallest key at or after (place, now): O(log n);
 *   - switching to another stop is just another range query, no re-sort.
 * TransLoc re-estimates every 15 s. Each estimate that moved is deleted and
 * re-inserted (O(log n)); new buses are inserted and ones no longer predicted
 * are deleted. A hash map from departure id to its current key finds the old
 * key in O(1), so an update costs O(log n) per changed departure, instead of
 * re-sorting the whole board, O(n log n).
 * Space: O(n) for n predicted departures (about one per bus per stop).
 */

export type Departure = {
  /** Stable for the same bus at the same place, across updates. */
  id: string;
  /** `stop:<stopId>` or `place:<placeId>`. */
  target: string;
  /** When it arrives (ms, Date.now() clock). */
  at: number;
  routeId: number;
  vehicleId: number;
  bus: string;
  /** The next stop after this one: which way the bus is heading. */
  toward: string;
  /** Interpolated between two stops' estimates (a bus passing a building), not TransLoc's own number. */
  approx: boolean;
};

type Key = { target: string; at: number; id: string };

const byPlaceThenTime = (a: Key, b: Key) =>
  a.target < b.target ? -1 : a.target > b.target ? 1 : a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Keeps the board for this long after a bus is due, so "Now" doesn't vanish the instant it's due. */
export const DUE_GRACE_MS = 45_000;

export class DepartureBoard {
  private readonly tree = new LLRBTree<Key, Departure>(byPlaceThenTime);
  private readonly keyOf = new Map<string, Key>();

  get size() {
    return this.tree.size;
  }

  /**
   * Brings the board to the latest predictions. Returns how many departures
   * were added, moved (deleted and re-inserted at their new time) and removed.
   */
  sync(latest: Departure[]): { added: number; moved: number; removed: number } {
    let added = 0;
    let moved = 0;
    let removed = 0;
    const seen = new Set<string>();
    for (const d of latest) {
      seen.add(d.id);
      const old = this.keyOf.get(d.id);
      if (old && old.at === d.at && old.target === d.target) {
        this.tree.set(old, d); // same spot in the order; refresh the details
        continue;
      }
      if (old) {
        this.tree.delete(old);
        moved++;
      } else added++;
      const key = { target: d.target, at: d.at, id: d.id };
      this.tree.set(key, d);
      this.keyOf.set(d.id, key);
    }
    for (const [id, key] of this.keyOf) {
      if (seen.has(id)) continue;
      this.tree.delete(key);
      this.keyOf.delete(id);
      removed++;
    }
    return { added, moved, removed };
  }

  /** The next departures at a place from `now`, soonest first: one range query. */
  upcoming(target: string, now: number, withinMs = 60 * 60_000, limit = 6): Departure[] {
    return this.tree.range({ target, at: now - DUE_GRACE_MS, id: '' }, { target, at: now + withinMs, id: '￿' }, limit).map((e) => e.value);
  }

  /** The very next departure at a place, if any: one ceiling query. */
  next(target: string, now: number): Departure | undefined {
    const hit = this.tree.ceiling({ target, at: now - DUE_GRACE_MS, id: '' });
    return hit && hit.key.target === target ? hit.value : undefined;
  }

  /** For tests. */
  check() {
    return this.tree.check();
  }
}

export const stopTarget = (stopId: number) => `stop:${stopId}`;
export const placeTarget = (placeId: string) => `place:${placeId}`;

type Vehicle = { name: string; routeId: number; next: { lat: number; lng: number } };
type Estimates = Map<number, { vehicleId: number; seconds: number }[]>;

/** Every bus's next arrival at every stop, from TransLoc's estimates. O(n). */
export function stopDepartures(
  routes: ShuttleRoute[],
  estimates: Estimates,
  estimatesAt: number,
  vehicles: Map<number, Vehicle>,
): Departure[] {
  const out: Departure[] = [];
  for (const r of routes) {
    r.stops.forEach((s, i) => {
      for (const e of estimates.get(s.id) ?? []) {
        out.push({
          id: `${s.id}|${e.vehicleId}`,
          target: stopTarget(s.stopId),
          at: estimatesAt + e.seconds * 1000,
          routeId: r.id,
          vehicleId: e.vehicleId,
          bus: vehicles.get(e.vehicleId)?.name ?? '',
          toward: r.stops[(i + 1) % r.stops.length]?.name ?? '',
          approx: false,
        });
      }
    });
  }
  return out;
}

// A route passes a building when its line comes this close to the building's pin.
export const PASS_M = 120;
// Average bus speed between stops, counting slowdowns (m/s, about 11 mph), for the rare case below.
const AVG_SPEED = 5;

/** Where a route goes by a point: one spot (meters along the loop) per pass within PASS_M. O(P). */
export function passesNear(track: RouteTrack, p: LatLng, within = PASS_M): number[] {
  const passes: { s: number; d: number }[] = [];
  let run: { s: number; d: number } | null = null;
  let firstAtStart = false;
  const n = track.x.length;
  const px = (p.lng - track.lng0) * track.kx;
  const py = (p.lat - track.lat0) * 110540;
  for (let i = 0; i + 1 < n; i++) {
    const dx = track.x[i + 1] - track.x[i];
    const dy = track.y[i + 1] - track.y[i];
    const l = dx * dx + dy * dy;
    const k = l ? Math.max(0, Math.min(1, ((px - track.x[i]) * dx + (py - track.y[i]) * dy) / l)) : 0;
    const d = Math.hypot(track.x[i] + dx * k - px, track.y[i] + dy * k - py);
    if (d <= within) {
      const s = track.cum[i] + Math.sqrt(l) * k;
      if (!run) {
        run = { s, d };
        if (i === 0) firstAtStart = true;
      } else if (d < run.d) run = { s, d };
    } else if (run) {
      passes.push(run);
      run = null;
    }
  }
  if (run) {
    // A pass running through the loop's start joins the one that began it.
    if (passes.length && firstAtStart) {
      if (run.d < passes[0].d) passes[0] = run;
    } else passes.push(run);
  }
  return passes.map((x) => x.s);
}

/**
 * When each bus passes a building (between stops, so TransLoc has no number
 * for it). For each pass, find the stops before (A) and after (B) it on the
 * route, and the bus's estimates for both:
 *   - bus reaches A first: interpolate between A and B by distance;
 *   - bus is between A and B, before the building: scale the time to B by
 *     how much of the way to B the building is;
 *   - bus already went by: its next loop, from A at an average speed.
 */
export function passDepartures(
  placeId: string,
  point: LatLng,
  routes: ShuttleRoute[],
  tracks: Map<number, RouteTrack>,
  estimates: Estimates,
  estimatesAt: number,
  vehicles: Map<number, Vehicle>,
): Departure[] {
  const out: Departure[] = [];
  for (const r of routes) {
    const track = tracks.get(r.id);
    if (!track || r.stops.length < 2) continue;
    const passes = passesNear(track, point);
    if (!passes.length) continue;
    const stopS = r.stops.map((s) => project(track, s).s);
    passes.forEach((sp, pi) => {
      // A: the stop just before the pass; B: the stop at or just after it.
      let a = 0;
      let b = 0;
      for (let i = 0; i < stopS.length; i++) {
        if (forwardGap(track, stopS[i], sp) < forwardGap(track, stopS[a], sp)) a = i;
        if (forwardGap(track, sp, stopS[i]) < forwardGap(track, sp, stopS[b])) b = i;
      }
      const tAll = new Map<number, { tA?: number; tB?: number }>();
      for (const e of estimates.get(r.stops[a].id) ?? []) tAll.set(e.vehicleId, { ...tAll.get(e.vehicleId), tA: e.seconds });
      for (const e of estimates.get(r.stops[b].id) ?? []) tAll.set(e.vehicleId, { ...tAll.get(e.vehicleId), tB: e.seconds });
      const ab = forwardGap(track, stopS[a], stopS[b]) || 1;
      const ap = forwardGap(track, stopS[a], sp);
      for (const [vehicleId, { tA, tB }] of tAll) {
        let secs: number | undefined;
        const v = vehicles.get(vehicleId);
        const busS = v ? project(track, v.next).s : undefined;
        if (tA !== undefined && tB !== undefined && tB > tA) secs = tA + ((tB - tA) * ap) / ab;
        else if (tB !== undefined && busS !== undefined) {
          const toP = forwardGap(track, busS, sp);
          const toB = forwardGap(track, busS, stopS[b]);
          if (toP <= toB) secs = toB ? (tB * toP) / toB : 0;
          else if (tA !== undefined) secs = tA + ap / AVG_SPEED;
        } else if (tA !== undefined) secs = tA + ap / AVG_SPEED;
        if (secs === undefined) continue;
        out.push({
          id: `p${placeId}|${r.id}|${pi}|${vehicleId}`,
          target: placeTarget(placeId),
          // Rounded to 5 s so tiny changes don't move it in the tree.
          at: estimatesAt + Math.round(secs / 5) * 5000,
          routeId: r.id,
          vehicleId,
          bus: v?.name ?? '',
          toward: r.stops[b].name,
          approx: true,
        });
      }
    });
  }
  return out;
}
