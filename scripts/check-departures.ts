// Checks the departures board: the red-black tree stays valid while estimates
// keep moving, each place's rows come back soonest first, and a bus passing a
// building between two stops gets a time between theirs.
// Run: npx tsx scripts/check-departures.ts
import { SNAPSHOT_ROUTES, decodePolyline } from '../src/data/shuttle';
import { DepartureBoard, passDepartures, passesNear, stopDepartures, stopTarget, type Departure } from '../src/lib/departures';
import { buildTrack, pointAt } from '../src/lib/routeTrack';

let failures = 0;
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!ok) failures++;
};
let seed = 99;
const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n;

// --- The board under a stream of updates ---
const board = new DepartureBoard();
const T0 = 1_800_000_000_000;
let live: Departure[] = [];
for (let i = 0; i < 300; i++)
  live.push({
    id: `d${i}`,
    target: stopTarget(i % 40),
    at: T0 + rnd(3600) * 1000,
    routeId: 5,
    vehicleId: i % 7,
    bus: '',
    toward: '',
    approx: false,
  });
board.sync(live);
let bad: string | null = null;
let totals = { added: 0, moved: 0, removed: 0 };
for (let round = 0; round < 200 && !bad; round++) {
  // Every 15 s: some estimates drift, some buses drop out, some appear.
  live = live.filter(() => rnd(50) !== 0).map((d) => (rnd(3) === 0 ? { ...d, at: d.at + (rnd(121) - 60) * 1000 } : d));
  for (let j = 0; j < 6; j++)
    live.push({
      id: `n${round}-${j}`,
      target: stopTarget(rnd(40)),
      at: T0 + rnd(3600) * 1000,
      routeId: 6,
      vehicleId: 9,
      bus: '',
      toward: '',
      approx: false,
    });
  const r = board.sync(live);
  totals = { added: totals.added + r.added, moved: totals.moved + r.moved, removed: totals.removed + r.removed };
  bad = board.check();
  if (!bad && board.size !== live.length) bad = `size ${board.size}, expected ${live.length}`;
}
check(
  !bad,
  `tree stays valid through 200 rounds of updates${bad ? ` (${bad})` : ''} (${totals.moved} moved, ${totals.added} added, ${totals.removed} removed)`,
);

let orderBad = 0;
for (let stop = 0; stop < 40; stop++) {
  const now = T0 + rnd(3600) * 1000;
  const want = live
    .filter((d) => d.target === stopTarget(stop) && d.at >= now - 45_000 && d.at <= now + 3_600_000)
    .sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1))
    .slice(0, 6)
    .map((d) => d.id)
    .join();
  if (
    board
      .upcoming(stopTarget(stop), now)
      .map((d) => d.id)
      .join() !== want
  )
    orderBad++;
  if ((board.next(stopTarget(stop), now)?.id ?? '') !== (want.split(',')[0] ?? '')) orderBad++;
}
check(orderBad === 0, `each stop's board is its departures, soonest first (${orderBad} wrong)`);

// --- A bus passing a building between two stops ---
const route = SNAPSHOT_ROUTES.find((r) => r.id === 5)!;
const track = buildTrack(decodePolyline(route.line));
const tracks = new Map([[route.id, track]]);
// A spot 40% of the way from the 3rd stop to the 4th, 30 m to the side of the road.
const sA = track.cum.length ? Math.max(...[route.stops[2]].map((s) => passesNear(track, s, 30)[0] ?? 0)) : 0;
const sB = passesNear(track, route.stops[3], 30)[0] ?? 0;
const mid = pointAt(track, sA + (sB - sA) * 0.4);
const building = { lat: mid.lat + 30 / 110540, lng: mid.lng };
const est = new Map([
  [route.stops[2].id, [{ vehicleId: 1, seconds: 100 }]],
  [route.stops[3].id, [{ vehicleId: 1, seconds: 200 }]],
]);
const vehicles = new Map([[1, { name: '150', routeId: 5, next: pointAt(track, Math.max(0, sA - 300)) }]]);
const passes = passDepartures('test', building, [route], tracks, est, T0, vehicles);
const secs = passes.length ? (passes[0].at - T0) / 1000 : NaN;
check(passes.length >= 1 && secs > 100 && secs < 200, `bus passing between two stops: due in ${secs}s, between the stops' 100 s and 200 s`);
check(Math.abs(secs - 140) <= 10, `interpolated by distance (about 40% of the way: ${secs}s, expected ~140s)`);

// Stop departures carry the stop's next stop as "toward".
const sd = stopDepartures([route], est, T0, vehicles);
check(sd.length === 2 && sd[0].toward === route.stops[3].name, `stop departures list where each bus heads next (${sd[0]?.toward})`);

process.exit(failures ? 1 : 0);
