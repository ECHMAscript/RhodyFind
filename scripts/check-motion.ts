// Checks the live dot's prediction: no runaway overshoot, braking, and the
// motion sensors' stop signal. Run: npx tsx scripts/check-motion.ts
import { predictDistance } from '../src/lib/motion';
import { createCompass } from '../src/lib/compassStore';

let failures = 0;
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!ok) failures++;
};
const fix = (speed: number, accel?: number) => ({ position: { lat: 41.4883, lng: -71.5255 }, speed, heading: 90, receivedAt: 0, interval: 1000, accel });
const at = (m: ReturnType<typeof fix>, ms: number, stoppedAt?: number) => +predictDistance(m, ms, stoppedAt).toFixed(2);

// Walking 1.4 m/s: tracks the walk until the next fix is due, never runs away.
const w = fix(1.4);
check(at(w, 500) === 0.7, `walking, 0.5 s after a fix: ${at(w, 500)} m (exactly on pace)`);
check(at(w, 3000) <= 1.55, `walking, fix 2 s late: stops at ${at(w, 3000)} m (was up to 2.1 m)`);
// Stopped (motion sensors) 0.3 s after the fix: frozen there.
check(at(w, 1500, 300) === 0.42, `walking, sensors say stopped at 0.3 s: frozen at ${at(w, 1500, 300)} m`);
// Car braking hard (13 m/s, slowing 6 m/s²): follows the braking curve.
const car = fix(13, -6);
const steady = fix(13);
check(at(car, 1000) < at(steady, 1000) - 2, `car braking, 1 s after a fix: ${at(car, 1000)} m vs ${at(steady, 1000)} m at steady speed`);
const slow = fix(3, -5);
check(at(slow, 3000) <= 0.91, `car nearly stopped (3 m/s, slowing 5 m/s²): goes ${at(slow, 3000)} m then stops (needs 0.9 m)`);

// Stop detection: walking shakes the phone, standing doesn't.
let now = 0;
const realNow = Date.now;
Date.now = () => now;
const store = createCompass();
let seed = 3;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
for (; now < 3000; now += 16) store.shake(0.6 + 1.6 * rnd()); // walking
check(store.compass.stoppedAt() === undefined, 'walking: not stopped');
const stopAt = now;
let seenAt: number | undefined;
for (; now < stopAt + 1500; now += 16) {
  store.shake(0.05 * rnd()); // standing
  if (seenAt === undefined && store.compass.stoppedAt() !== undefined) seenAt = now;
}
check(seenAt !== undefined && seenAt - stopAt <= 450, `standing: stop noticed after ${seenAt! - stopAt} ms (GPS needs ~1000+)`);
check(Math.abs((store.compass.stoppedAt() ?? 0) - stopAt) <= 40, `stop dated to ${(store.compass.stoppedAt() ?? 0) - stopAt} ms from when it happened`);
for (; now < stopAt + 2500; now += 16) store.shake(0.6 + 1.6 * rnd()); // walking again
check(store.compass.stoppedAt() === undefined, 'walking again: moving');
Date.now = realNow;
process.exit(failures ? 1 : 0);
