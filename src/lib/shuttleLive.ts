import { useEffect, useState } from 'react';
import { FEED, SNAPSHOT_ROUTES, type ShuttleRoute } from '@/data/shuttle';

/**
 * Live URI shuttle data from the public TransLoc (Ride Systems) feed behind
 * uri.transloc.com, which allows any site to read it (CORS: *).
 *
 * Data structures, and why:
 * - Vehicles live in a hash map (`Map<VehicleID, Track>`): each poll updates,
 *   adds or drops a bus in O(1) on average, so a poll costs O(V) for V buses
 *   no matter how many have come and gone. Each Track keeps a fixed two
 *   samples, the previous and the newest position, which is all the map needs
 *   to glide a bus between polls. Space: O(V).
 * - Arrival estimates live in a second hash map keyed by route stop
 *   (`Map<RouteStopID, number[]>`, seconds until each bus), refreshed in one
 *   request for every route; tapping a stop is an O(1) lookup. Space: O(A).
 * - Routes and stops are fetched once (a snapshot ships with the site so the
 *   map draws at once). Space: O(P + S) points and stops.
 *
 * Polling pauses while the tab is hidden and backs off on errors, so an idle
 * tab costs nothing.
 */

export type Sample = { lat: number; lng: number; heading: number; speed: number; at: number };
export type Track = { id: number; name: string; routeId: number; onRoute: boolean; prev: Sample; next: Sample };

const VEHICLES_MS = 3000; // TransLoc's own tracker polls about this often
const ARRIVALS_MS = 15000;
const MAX_BACKOFF_MS = 30000;

type Status = 'loading' | 'live' | 'error';

/** One live session: start() begins polling, stop() ends it. Listeners get the same Map each time (mutated in place). */
export function createShuttleLive() {
  const tracks = new Map<number, Track>();
  const arrivals = new Map<number, number[]>();
  // The same estimates by bus, for the departures board: route stop -> each bus's seconds to it.
  const estimates = new Map<number, { vehicleId: number; seconds: number }[]>();
  let estimatesAt = 0;
  let routes: ShuttleRoute[] = SNAPSHOT_ROUTES;
  let status: Status = 'loading';
  let updatedAt = 0;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((fn) => fn());

  let timer: ReturnType<typeof setTimeout> | undefined;
  let arrivalsTimer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  let running = false;
  // In-flight requests, so pausing cancels them all.
  const inFlight = new Set<AbortController>();

  const getJson = async (path: string) => {
    const ctrl = new AbortController();
    inFlight.add(ctrl);
    try {
      const res = await fetch(`${FEED}/${path}`, { signal: ctrl.signal, cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      inFlight.delete(ctrl);
    }
  };

  async function pollVehicles() {
    if (!running) return;
    try {
      const list: {
        VehicleID: number;
        Name: string;
        RouteID: number;
        Latitude: number;
        Longitude: number;
        Heading: number;
        GroundSpeed: number;
        Seconds: number;
        IsOnRoute: boolean;
      }[] = await getJson('GetMapVehiclePoints?apiKey=&isPublicMap=true');
      const now = Date.now();
      const seen = new Set<number>();
      for (const v of list) {
        seen.add(v.VehicleID);
        // The feed says how old each position is; date it on our clock.
        const sample: Sample = {
          lat: v.Latitude,
          lng: v.Longitude,
          heading: v.Heading,
          speed: v.GroundSpeed,
          at: now - (v.Seconds ?? 0) * 1000,
        };
        const t = tracks.get(v.VehicleID);
        if (!t)
          tracks.set(v.VehicleID, { id: v.VehicleID, name: v.Name, routeId: v.RouteID, onRoute: v.IsOnRoute, prev: sample, next: sample });
        else {
          t.routeId = v.RouteID;
          t.onRoute = v.IsOnRoute;
          if (sample.lat !== t.next.lat || sample.lng !== t.next.lng || sample.heading !== t.next.heading) {
            t.prev = t.next;
            t.next = sample;
          }
        }
      }
      for (const id of tracks.keys()) if (!seen.has(id)) tracks.delete(id);
      status = 'live';
      updatedAt = now;
      failures = 0;
      emit();
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      failures++;
      status = 'error';
      emit();
    }
    if (running) timer = setTimeout(pollVehicles, failures ? Math.min(MAX_BACKOFF_MS, VEHICLES_MS * 2 ** failures) : VEHICLES_MS);
  }

  async function pollArrivals() {
    if (!running) return;
    try {
      const ids = routes.map((r) => r.id).join(',');
      const list: { RouteStopID: number; VehicleEstimates: { SecondsToStop: number; OnRoute: boolean; VehicleID: number }[] }[] =
        await getJson(`GetRouteStopArrivals?apiKey=&routeIds=${ids}&version=2`);
      arrivals.clear();
      estimates.clear();
      estimatesAt = Date.now();
      for (const a of list) {
        const on = (a.VehicleEstimates ?? []).filter((v) => v.OnRoute && v.SecondsToStop >= 0);
        const secs = on.map((v) => v.SecondsToStop).sort((x, y) => x - y);
        if (secs.length) arrivals.set(a.RouteStopID, secs);
        if (on.length)
          estimates.set(
            a.RouteStopID,
            on.map((v) => ({ vehicleId: v.VehicleID, seconds: v.SecondsToStop })),
          );
      }
      emit();
    } catch {
      // Arrivals are a nice-to-have; buses keep moving without them.
    }
    if (running) arrivalsTimer = setTimeout(pollArrivals, ARRIVALS_MS);
  }

  async function loadRoutes() {
    try {
      const raw: {
        RouteID: number;
        Description: string;
        MapLineColor: string;
        EncodedPolyline: string;
        IsVisibleOnMap: boolean;
        Order: number;
        Stops: {
          RouteStopID: number;
          AddressID: number;
          Description: string;
          Line1: string;
          Latitude: number;
          Longitude: number;
          Order: number;
        }[];
      }[] = await getJson('GetRoutesForMapWithScheduleWithEncodedLine?apiKey=&isDispatch=false');
      const fresh = raw
        .filter((r) => r.IsVisibleOnMap && r.EncodedPolyline)
        .sort((a, b) => a.Order - b.Order)
        .map((r) => ({
          id: r.RouteID,
          name: r.Description.trim(),
          color: r.MapLineColor,
          line: r.EncodedPolyline,
          stops: [...(r.Stops ?? [])]
            .sort((a, b) => a.Order - b.Order)
            .map((s) => ({
              id: s.RouteStopID,
              stopId: s.AddressID,
              name: (s.Description || s.Line1 || '').trim(),
              lat: s.Latitude,
              lng: s.Longitude,
            })),
        }));
      if (fresh.length) {
        routes = fresh;
        emit();
      }
    } catch {
      // Keep the snapshot.
    }
  }

  const onVisibility = () => {
    if (typeof document === 'undefined') return;
    if (document.hidden) pause();
    else resume();
  };

  function resume() {
    if (running) return;
    running = true;
    pollVehicles();
    pollArrivals();
  }
  function pause() {
    running = false;
    clearTimeout(timer);
    clearTimeout(arrivalsTimer);
    for (const c of inFlight) c.abort();
    inFlight.clear();
  }

  return {
    tracks,
    arrivals,
    estimates,
    /** When the arrival estimates were fetched (Date.now() clock). */
    get estimatesAt() {
      return estimatesAt;
    },
    get routes() {
      return routes;
    },
    get status() {
      return status;
    },
    get updatedAt() {
      return updatedAt;
    },
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    start() {
      loadRoutes();
      resume();
      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);
    },
    stop() {
      pause();
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
    },
  };
}

export type ShuttleLive = ReturnType<typeof createShuttleLive>;

/** The live session for a screen, and a counter that ticks on every update (to re-render). */
export function useShuttleLive() {
  const [live] = useState(createShuttleLive);
  const [, setTick] = useState(0);
  useEffect(() => {
    const off = live.subscribe(() => setTick((n) => n + 1));
    live.start();
    return () => {
      off();
      live.stop();
    };
  }, [live]);
  return live;
}
