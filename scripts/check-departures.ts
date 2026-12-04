// Checks the departures board: the red-black tree stays valid while estimates
// keep moving, each place's rows come back soonest first, and a bus passing a
// building between two stops gets a time between theirs.
// Run: npx tsx scripts/check-departures.ts
import { SNAPSHOT_ROUTES, decodePolyline } from '../src/data/shuttle';
import {
  DepartureBoard,
  loadBoardEngine,
  passDepartures,
  passesNear,
  stopDepartures,
  stopTarget,
  type Departure,
} from '../src/lib/departures';
import { buildTrack, pointAt } from '../src/lib/routeTrack';

let failures = 0;
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!ok) failures++;
};
let seed = 99;
const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n;

// --- The board under a stream of updates, in both trees ---
// The same stream runs through the TypeScript tree (before the WebAssembly
// module loads, as on the native app) and the C++ tree; each must stay valid,
// return each stop's departures soonest first, and agree with the other.
const T0 = 1_800_000_000_000;
function runStream(board: DepartureBoard, label: string): string[] {
  seed = 99;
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
    `${label}: tree stays valid through 200 rounds of updates${bad ? ` (${bad})` : ''} (${totals.moved} moved, ${totals.added} added, ${totals.removed} removed)`,
  );

  let orderBad = 0;
  const answers: string[] = [];
  for (let stop = 0; stop < 40; stop++) {
    const now = T0 + rnd(3600) * 1000;
    const want = live
      .filter((d) => d.target === stopTarget(stop) && d.at >= now - 45_000 && d.at <= now + 3_600_000)
      .sort((a, b) => a.at - b.at)
      .slice(0, 6);
    const got = board.upcoming(stopTarget(stop), now);
    // Same times in the same order (ties between equal times can come in either order).
    if (got.map((d) => d.at).join() !== want.map((d) => d.at).join()) orderBad++;
    if ((board.next(stopTarget(stop), now)?.at ?? -1) !== (want[0]?.at ?? -1)) orderBad++;
    answers.push(got.map((d) => d.id).join());
  }
  check(orderBad === 0, `${label}: each stop's board is its departures, soonest first (${orderBad} wrong)`);
  return answers;
}

(async () => {
  const tsBoard = new DepartureBoard(); // made before the module loads: the TypeScript tree
  check(tsBoard.engine === 'ts', `before WebAssembly loads, the board uses the TypeScript tree (${tsBoard.engine})`);
  const tsAnswers = runStream(tsBoard, 'TypeScript tree');

  await loadBoardEngine();
  const cppBoard = new DepartureBoard();
  check(cppBoard.engine === 'wasm', `once it loads, the board uses the C++ tree (${cppBoard.engine})`);
  const cppAnswers = runStream(cppBoard, 'C++ tree (WebAssembly)');
  check(tsAnswers.join('|') === cppAnswers.join('|'), 'the C++ and TypeScript trees give identical boards');

  // A board made before the module loaded moves to the C++ tree, keeping its departures.
  const before = tsBoard
    .upcoming(stopTarget(3), T0 + 1_800_000)
    .map((d) => d.id)
    .join();
  tsBoard.resume();
  check(
    tsBoard.engine === 'wasm' &&
      tsBoard
        .upcoming(stopTarget(3), T0 + 1_800_000)
        .map((d) => d.id)
        .join() === before,
    'a board switches to the C++ tree without losing a departure',
  );
  cppBoard.dispose();
  tsBoard.dispose();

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
  check(
    passes.length >= 1 && secs > 100 && secs < 200,
    `bus passing between two stops: due in ${secs}s, between the stops' 100 s and 200 s`,
  );
  check(Math.abs(secs - 140) <= 10, `interpolated by distance (about 40% of the way: ${secs}s, expected ~140s)`);

  // Stop departures carry the stop's next stop as "toward".
  const sd = stopDepartures([route], est, T0, vehicles);
  check(sd.length === 2 && sd[0].toward === route.stops[3].name, `stop departures list where each bus heads next (${sd[0]?.toward})`);

  process.exit(failures ? 1 : 0);
})();
