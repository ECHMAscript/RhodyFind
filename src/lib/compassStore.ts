/**
 * The phone's compass: which way it's pointing, many times a second. This is
 * what makes the arrow turn the instant you turn (as in Google Maps); GPS only
 * knows your direction after you've walked a few meters that way.
 *
 * Readings skip React: the map subscribes and turns the arrow directly.
 */
export type Compass = {
  /** Called with each reading, in degrees clockwise from north. Returns an unsubscribe. */
  subscribe(fn: (deg: number) => void): () => void;
  /** The last reading and when it came (Date.now()), if any. */
  latest(): { deg: number; at: number } | undefined;
  /**
   * When the motion sensors saw the phone stop moving (Date.now()), if it's
   * still now; undefined while it's moving or when there are no sensors.
   * Walking shakes a phone with every step; standing, it barely moves. GPS
   * takes a second or more to notice a stop; this takes a fraction of one.
   */
  stoppedAt(): number | undefined;
};

// Stillness: over the last STILL_WINDOW_MS, average movement below
// STILL_MEAN and no jolt above STILL_PEAK (m/s², gravity removed).
const STILL_WINDOW_MS = 450;
const STILL_MEAN = 0.3;
const STILL_PEAK = 0.8;

// How strongly each reading pulls the shown direction (0..1). Readings come
// ~60 times a second, so at 0.55 a turn is 80% shown after two readings
// (~33 ms) and all there within ~80 ms, while the compass's own jitter of a
// degree or two is still smoothed away.
const SMOOTHING = 0.55;

/** A compass reading store: readings in, listeners and stop detection out. */
export function createCompass() {
  const listeners = new Set<(deg: number) => void>();
  let last: { deg: number; at: number } | undefined;
  // Smoothed as a unit vector, so 359 -> 1 degrees averages to 0, not 180.
  let vx = 0;
  let vy = 0;
  // Recent movement readings, and since when the phone has been still.
  let shakes: { at: number; a: number }[] = [];
  let stillSince: number | undefined;
  let lastMotionAt = 0;
  return {
    compass: {
      subscribe(fn: (deg: number) => void) {
        listeners.add(fn);
        return () => void listeners.delete(fn);
      },
      latest: () => last,
      stoppedAt: () => (Date.now() - lastMotionAt < 500 ? stillSince : undefined),
    } as Compass,
    /** One motion reading: how hard the phone is accelerating, gravity removed (m/s²). */
    shake(a: number) {
      const now = Date.now();
      lastMotionAt = now;
      shakes.push({ at: now, a });
      shakes = shakes.filter((s) => now - s.at <= STILL_WINDOW_MS);
      if (now - shakes[0].at < STILL_WINDOW_MS * 0.8) return; // not a full window yet
      const mean = shakes.reduce((t, s) => t + s.a, 0) / shakes.length;
      const peak = Math.max(...shakes.map((s) => s.a));
      const still = mean < STILL_MEAN && peak < STILL_PEAK;
      if (still && stillSince === undefined) {
        // The stop began about when the last jolt faded.
        const lastJolt = [...shakes].reverse().find((s) => s.a >= STILL_MEAN);
        stillSince = lastJolt ? lastJolt.at : now - STILL_WINDOW_MS;
      } else if (!still) {
        stillSince = undefined;
      }
    },
    push(deg: number) {
      const r = (deg * Math.PI) / 180;
      const fresh = !last || Date.now() - last.at > 1000;
      vx = fresh ? Math.sin(r) : vx + (Math.sin(r) - vx) * SMOOTHING;
      vy = fresh ? Math.cos(r) : vy + (Math.cos(r) - vy) * SMOOTHING;
      const shown = ((Math.atan2(vx, vy) * 180) / Math.PI + 360) % 360;
      last = { deg: shown, at: Date.now() };
      for (const fn of listeners) fn(shown);
    },
    reset() {
      last = undefined;
      shakes = [];
      stillSince = undefined;
    },
  };
}
