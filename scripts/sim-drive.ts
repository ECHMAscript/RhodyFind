// Prints a driving route and a fake GPS track that misses its first sharp turn, for testing rerouting.
import { bearingDeg, haversineMeters } from '../src/lib/geo';
import { angleDelta } from '../src/lib/heading';
import { findRoute } from '../src/lib/routing/router';
import { LOCATION_BY_ID } from '../src/data/locations';
const from = { lat: Number(process.argv[2]), lng: Number(process.argv[3]) };
const to = LOCATION_BY_ID[process.argv[4]];
const r = findRoute(from, to, 'drive')!;
const c = r.coords;
// First sharp turn (> 50 degrees) at least 60 m in.
let along = 0, turnAt = -1;
for (let i = 1; i < c.length - 1; i++) {
  along += haversineMeters(c[i - 1], c[i]);
  const t = Math.abs(angleDelta(bearingDeg(c[i - 1], c[i]), bearingDeg(c[i], c[i + 1])));
  if (along > 60 && t > 50 && haversineMeters(c[i - 1], c[i]) > 15) { turnAt = i; break; }
}
const M = 110540, kx = 111320 * Math.cos((from.lat * Math.PI) / 180);
const step = (p: { lat: number; lng: number }, deg: number, m: number) => ({ lat: p.lat + (m * Math.cos((deg * Math.PI) / 180)) / M, lng: p.lng + (m * Math.sin((deg * Math.PI) / 180)) / kx });
// Drive the route at 13 m/s (one fix a second) up to the turn, then carry straight on for 5 s.
const fixes: { lat: number; lng: number; heading: number; speed: number; phase: string }[] = [];
let seg = 0, p = c[0], left = 0;
const speed = 13;
while (seg < turnAt) {
  let need = speed - left; left = 0;
  while (need > 0 && seg < turnAt) {
    const d = haversineMeters(p, c[seg + 1]);
    if (d <= need) { need -= d; p = c[seg + 1]; seg++; }
    else { p = step(p, bearingDeg(p, c[seg + 1]), need); need = 0; }
  }
  if (seg < turnAt) fixes.push({ ...p, heading: bearingDeg(p, c[seg + 1]), speed, phase: 'on-route' });
}
const straight = bearingDeg(c[turnAt - 1], c[turnAt]);
p = c[turnAt];
fixes.push({ ...p, heading: straight, speed, phase: 'at-turn' });
for (let k = 0; k < 5; k++) { p = step(p, straight, speed); fixes.push({ ...p, heading: straight, speed, phase: `past-turn+${k + 1}s` }); }
console.log(JSON.stringify({ meters: Math.round(r.meters), turnAt, turn: c[turnAt], fixes }));
