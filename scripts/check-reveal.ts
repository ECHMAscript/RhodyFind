// Checks the route reveal's motion (components/map/revealPlan.ts), which the
// website and the phone app share: the traveler stays on the route, only goes
// forward, takes the planned time and slows for corners.
// Run: npx tsx scripts/check-reveal.ts

let failures = 0;
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!ok) failures++;
};

(async () => {
  const { cornersOf, lengthMeters, POSES, projector, travelFrames, tripMs } = await import('../src/components/map/revealPlan');
  const { MOVERS, posedSvg } = await import('../src/components/map/movers');
  const { findRoute } = await import('../src/lib/routing/router');
  const { LOCATION_BY_ID } = await import('../src/data/locations');

  // A stand-in for the phone's map: Web Mercator, scaled, turned and shifted.
  const screen =
    (turnDeg: number, tilt = 0) =>
    (p: { lat: number; lng: number }) => {
      const k = 256 * 2 ** 16;
      const X = ((p.lng + 71.53) / 360) * k;
      const Y =
        -(
          (Math.log(Math.tan(Math.PI / 4 + (p.lat * Math.PI) / 360)) - Math.log(Math.tan(Math.PI / 4 + (41.486 * Math.PI) / 360))) /
          (2 * Math.PI)
        ) * k;
      const a = (turnDeg * Math.PI) / 180;
      const x = X * Math.cos(a) - Y * Math.sin(a);
      const y = X * Math.sin(a) + Y * Math.cos(a);
      const w = 1 + tilt * y;
      return { x: 195 + x / w, y: 300 + y / w };
    };
  const toLine = (p: { x: number; y: number }, line: { x: number; y: number }[]) =>
    Math.min(
      ...line.slice(1).map((b, i) => {
        const a = line[i];
        const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
        const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2)) : 0;
        return Math.hypot(p.x - a.x - t * (b.x - a.x), p.y - a.y - t * (b.y - a.y));
      }),
    );

  for (const [from, to, mode, turn] of [
    ['swan-hall', 'hope-commons', 'walk', 0],
    ['tyler', 'memorial-union', 'bike', 35],
    ['ryan-center', 'swan-hall', 'drive', -120],
    ['memorial-union', 'swan-hall', 'skate', 90],
  ] as const) {
    const r = findRoute(LOCATION_BY_ID[from], LOCATION_BY_ID[to], mode)!;
    const map = screen(turn);
    const corners = cornersOf(r.coords);
    const project = projector(corners, corners.map(map))!;
    const name = `${mode}, ${from} to ${to}, map turned ${turn}°`;
    const off = Math.max(...r.coords.map((c) => Math.hypot(project(c).x - map(c).x, project(c).y - map(c).y)));
    check(off < 0.5, `${name}: lines up with the map (${off.toFixed(3)} px off at most)`);
    const t0 = performance.now();
    const f = travelFrames(r.coords, mode, project);
    const took = performance.now() - t0;
    const line = r.coords.map(project);
    const n = f.x.length;
    check(
      Math.abs(f.ms - tripMs(lengthMeters(r.coords))) < 1 && n === Math.ceil(f.ms / (1000 / 60)) + 1,
      `${name}: ${(f.ms / 1000).toFixed(1)} s, ${n} frames, planned in ${took.toFixed(0)} ms`,
    );
    const stray = Math.max(...f.x.map((x, i) => toLine({ x, y: f.y[i] }, line)));
    check(stray < 1.5, `${name}: stays on the route (${stray.toFixed(2)} px at most)`);
    check(
      f.done.every((d, i) => i === 0 || d >= f.done[i - 1]) && f.done[0] === 0 && f.done[n - 1] === 1,
      `${name}: only goes forward, start to end`,
    );
    const end = line[line.length - 1];
    check(Math.hypot(f.x[n - 1] - end.x, f.y[n - 1] - end.y) < 1, `${name}: finishes at the destination`);
    check(
      f.turn.every((d, i) => i === 0 || Math.abs(d - f.turn[i - 1]) <= 180),
      `${name}: never spins the long way round`,
    );
    check(
      f.pose.every((p) => Number.isInteger(p) && p >= 0 && p < POSES),
      `${name}: every frame has a drawing`,
    );
    check([...f.x, ...f.y, ...f.turn].every(Number.isFinite), `${name}: no broken numbers`);
  }

  // A right-angle turn is taken slower than the straights.
  const bend = [
    { lat: 41.486, lng: -71.53 },
    { lat: 41.487, lng: -71.53 },
    { lat: 41.487, lng: -71.5287 },
  ];
  const flat = projector(cornersOf(bend), cornersOf(bend).map(screen(0)))!;
  const b = travelFrames(bend, 'drive', flat);
  const step = b.x.slice(1).map((x, i) => Math.hypot(x - b.x[i], b.y[i + 1] - b.y[i]));
  const corner = b.done.findIndex((d) => d >= 0.507);
  check(Math.min(...step.slice(corner - 4, corner + 4)) < 0.65 * step[20], 'slows down for a corner');
  check(Math.abs(b.turn[5]) < 2 && Math.abs(b.turn[b.turn.length - 1] - 90) < 2, 'the car points up the road, then right after the turn');

  check(
    projector(cornersOf(bend), cornersOf(bend).map(screen(0, 0.004))) === undefined,
    'a tilted map is noticed, and the animation skipped',
  );
  check(
    projector(cornersOf(bend), [{ x: NaN, y: 0 }, ...cornersOf(bend).slice(1).map(screen(0))]) === undefined,
    'so is a map that gives no answer',
  );

  // The drawings: every pose differs, and all are complete.
  for (const mode of ['walk', 'skate', 'bike'] as const) {
    const poses = Array.from({ length: POSES }, (_, i) => posedSvg(mode, (i / POSES) * 2 * Math.PI));
    const balanced = poses.every(
      (p) => (p.match(/<g/g) ?? []).length === (p.match(/<\/g>/g) ?? []).length && p.endsWith('</svg>') && !/data-part|NaN/.test(p),
    );
    check(balanced && new Set(poses).size >= POSES / 2, `${mode}: ${new Set(poses).size} different poses, all complete`);
  }
  check(posedSvg('drive', 1) === MOVERS.drive.svg, 'the car has no moving parts');

  process.exit(failures ? 1 : 0);
})();
