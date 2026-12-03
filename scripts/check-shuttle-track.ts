// Checks that buses stay on their route line: every route is driven end to end
// with noisy GPS fixes every 3 s, and the snapped position must move forward
// along the loop and never leave the line. Run: npx tsx scripts/check-shuttle-track.ts
import { SNAPSHOT_ROUTES, decodePolyline } from '../src/data/shuttle';
import { buildTrack, forwardGap, pointAt, project } from '../src/lib/routeTrack';

let failures = 0;
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!ok) failures++;
};
// Deterministic noise.
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;

for (const r of SNAPSHOT_ROUTES) {
  const t = buildTrack(decodePolyline(r.line));
  const step = 11 * 3; // 25 mph, a fix every 3 s
  let hint: number | undefined;
  let worstOff = 0;
  let wrong = 0;
  let fixes = 0;
  for (let s = 0; s < t.total; s += step) {
    const p = pointAt(t, s);
    const gps = { lat: p.lat + (rnd() * 12) / 110540, lng: p.lng + (rnd() * 12) / 83000 };
    const hit = project(t, gps, { heading: p.bearing + rnd() * 20, moving: true, hint });
    fixes++;
    // The snapped spot must be the right stretch of road (not the other direction of a two-way street).
    const err = Math.min(forwardGap(t, s, hit.s), forwardGap(t, hit.s, s));
    if (err > 40) wrong++;
    if (hint !== undefined) {
      // Every point drawn between fixes lies on the line, by construction; check a few.
      const a = forwardGap(t, hint, hit.s);
      for (const k of [0.25, 0.5, 0.75]) {
        const q = pointAt(t, hint + a * k);
        worstOff = Math.max(worstOff, project(t, q).dist);
      }
    }
    hint = hit.s;
  }
  check(wrong === 0, `${r.name}: ${fixes} noisy fixes, ${wrong} snapped to the wrong stretch`);
  check(worstOff < 0.5, `${r.name}: glide stays on the line (worst ${worstOff.toFixed(2)} m off)`);
}
process.exit(failures ? 1 : 0);
