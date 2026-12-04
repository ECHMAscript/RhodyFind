import { useEffect, useMemo, useState } from 'react';
import type { BoardWhere } from '@/components/shuttle/DeparturesBoard';
import type { BoardTarget } from '@/components/shuttle/types';
import { decodePolyline } from '@/data/shuttle';
import { DepartureBoard, passDepartures, passesNear, placeTarget, stopDepartures, stopTarget } from './departures';
import { haversineMeters, type LatLng } from './geo';
import { buildTrack } from './routeTrack';
import type { ShuttleLive } from './shuttleLive';
import { buildingAt, nearestStop, outlineOf, uniqueStops } from './shuttlePlace';
import { useCompass } from './useCompass';
import { useWatchPosition } from './useWatchPosition';

// Farther than this from every stop counts as off campus (meters).
const OFF_CAMPUS_M = 1500;
// Shown when there's no location (or it's off campus): the stop nearest Memorial Union.
const CENTRAL = { lat: 41.48506, lng: -71.5299 };
// Positions are snapped to a ~5 m grid, so the walk times (A*) and the
// building test re-run only after you've actually moved.
const GRID = 2e4;

/**
 * Everything the departures board needs: where you are (GPS and compass, for
 * the map's dot too), the stop or building the board is for, and the board
 * itself, kept in sync with TransLoc's estimates.
 */
export function useShuttleBoard(live: ShuttleLive) {
  const { fix, error } = useWatchPosition(true);
  const compass = useCompass(!!fix);
  const routes = live.routes;
  const tracks = useMemo(() => new Map(routes.map((r) => [r.id, buildTrack(decodePolyline(r.line))])), [routes]);
  const stops = useMemo(() => uniqueStops(routes).sort((a, b) => a.name.localeCompare(b.name)), [routes]);
  const [picked, setPicked] = useState<number>();

  const qLat = fix ? Math.round(fix.position.lat * GRID) / GRID : undefined;
  const qLng = fix ? Math.round(fix.position.lng * GRID) / GRID : undefined;
  const here = useMemo(() => {
    if (qLat === undefined || qLng === undefined || !stops.length) return undefined;
    const p: LatLng = { lat: qLat, lng: qLng };
    const near = nearestStop(p, stops);
    const inside = buildingAt(p);
    // Only a building some route actually goes by gets its own board.
    const passed =
      inside &&
      routes.filter((r) => {
        const t = tracks.get(r.id);
        return t && passesNear(t, inside).length > 0;
      });
    return { near, inside, passedBy: passed && passed.length ? passed.map((r) => r.id) : undefined };
  }, [qLat, qLng, stops, routes, tracks]);

  const central = useMemo(() => [...stops].sort((a, b) => haversineMeters(CENTRAL, a) - haversineMeters(CENTRAL, b))[0], [stops]);
  const pickedStop = picked !== undefined ? stops.find((s) => s.stopId === picked) : undefined;
  const near = here?.near && here.near.meters <= OFF_CAMPUS_M ? here.near : undefined;
  const building = !pickedStop && near && here?.inside && here.passedBy ? here.inside : undefined;

  // Memoized so the map (a memo component) redraws only when the place changes, not on every GPS fix.
  const hasFix = !!fix;
  const locationError = !!error;
  const { where, mapTarget, walkPath } = useMemo(() => {
    let where: BoardWhere | undefined;
    let mapTarget: BoardTarget | undefined;
    let walkPath: LatLng[] | undefined;
    if (pickedStop) {
      where = {
        target: stopTarget(pickedStop.stopId),
        kind: 'stop',
        name: pickedStop.name,
        reason: 'Stop you picked',
        routeIds: pickedStop.routeIds,
      };
      mapTarget = { kind: 'stop', name: pickedStop.name, lat: pickedStop.lat, lng: pickedStop.lng };
    } else if (building && near) {
      where = {
        target: placeTarget(building.id),
        kind: 'place',
        name: building.name,
        reason: 'You’re in',
        boardAt: { name: near.stop.name, walkSeconds: near.walkSeconds },
        routeIds: here?.passedBy ?? [],
      };
      mapTarget = { kind: 'place', name: building.name, lat: building.lat, lng: building.lng, outline: outlineOf(building.id) };
      walkPath = near.path;
    } else if (near) {
      where = {
        target: stopTarget(near.stop.stopId),
        kind: 'stop',
        name: near.stop.name,
        reason: 'Nearest stop',
        walkSeconds: near.walkSeconds,
        note: here?.inside ? `No shuttle goes past ${here.inside.name}, so this is the stop nearest you.` : undefined,
        routeIds: near.stop.routeIds,
      };
      mapTarget = { kind: 'stop', name: near.stop.name, lat: near.stop.lat, lng: near.stop.lng };
      walkPath = near.path;
    } else if (central) {
      where = {
        target: stopTarget(central.stopId),
        kind: 'stop',
        name: central.name,
        reason: 'Central stop',
        note: hasFix
          ? 'You’re off campus, so this is a central campus stop. Pick another below.'
          : locationError
            ? 'Location is off, so this is a central campus stop. Allow location to see the stop nearest you.'
            : 'Finding the stop nearest you…',
        routeIds: central.routeIds,
      };
      mapTarget = { kind: 'stop', name: central.name, lat: central.lat, lng: central.lng };
    }
    return { where, mapTarget, walkPath };
  }, [pickedStop, building, near, here, central, hasFix, locationError]);

  // The board, synced when new estimates arrive (every 15 s) or the building changes.
  const [board] = useState(() => new DepartureBoard());
  // The C++ tree lives in WebAssembly memory: freed when the page goes, rebuilt if it comes back.
  useEffect(() => {
    board.resume();
    return () => board.dispose();
  }, [board]);
  const estimatesAt = live.estimatesAt;
  const buildingId = building?.id;
  const version = useMemo(() => {
    const list = stopDepartures(routes, live.estimates, estimatesAt, live.tracks);
    const b = buildingId ? here?.inside : undefined;
    if (b) list.push(...passDepartures(b.id, b, routes, tracks, live.estimates, estimatesAt, live.tracks));
    board.sync(list);
    return estimatesAt + (buildingId ? 1 : 0);
  }, [board, routes, tracks, live.estimates, live.tracks, estimatesAt, buildingId, here?.inside]);

  return {
    fix,
    compass,
    stops,
    board,
    version,
    where,
    mapTarget,
    walkPath,
    loading: !estimatesAt,
    picked: !!pickedStop,
    pick: setPicked,
    backToNearest: () => setPicked(undefined),
  };
}
