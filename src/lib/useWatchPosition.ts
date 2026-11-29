import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as Location from 'expo-location';
import { haversineMeters, type LatLng } from './geo';
import { createHeadingFilter } from './heading';

export type LiveFix = {
  position: LatLng;
  /** Estimated accuracy radius in meters. */
  accuracy: number;
  /** Direction of travel in degrees (0 = north), when known. */
  heading?: number;
  /** Speed in meters per second, when known. */
  speed?: number;
  /** When the fix was taken (ms since epoch). */
  time: number;
  /** When the app received it (Date.now() clock), for animating between fixes. */
  receivedAt: number;
  /** Change in speed since the previous fix, m/s² (negative = slowing down). */
  accel?: number;
  /** Recent time between fixes (ms), so the map knows when the next one is due. */
  interval?: number;
};

// A phone's first fixes often come from Wi-Fi or cell towers, tens to
// hundreds of meters off, before GPS locks on; drawing them made the dot hop
// around at the start of a route. The first fix shown is one this accurate...
const GOOD_ACCURACY_M = 25;
// ...or, if none arrives in this long, the best one so far.
const FIRST_FIX_WAIT_MS = 6000;
// After that, a fix much vaguer than the last good one is skipped (a brief
// fallback to Wi-Fi), unless it keeps happening (then that's the new normal).
const VAGUE_FACTOR = 3;
const VAGUE_FLOOR_M = 40;
const MAX_SKIPPED = 3;
// Nothing on campus moves faster than this (m/s); a fix implying it is a glitch.
const MAX_PLAUSIBLE_SPEED = 70;

/**
 * Streams the device position as fast as the device reports it, while
 * `enabled` is true. Phones produce about one GPS fix per second, whatever is
 * requested; the map animates between fixes (see lib/motion.ts).
 */
export function useWatchPosition(enabled: boolean) {
  const [fix, setFix] = useState<LiveFix>();
  const [error, setError] = useState<string>();
  // Steady direction of travel from noisy fixes (lib/heading.ts).
  const [headingFilter] = useState(createHeadingFilter);
  const lastFix = useRef<{ position: LatLng; time: number; accuracy: number; speed?: number; interval?: number } | undefined>(undefined);
  // Before the first good fix: when watching began, and the best fix so far.
  const waiting = useRef<{ since: number; best?: unknown } | undefined>(undefined);
  const skipped = useRef(0);

  useEffect(() => {
    if (!enabled) {
      lastFix.current = undefined;
      waiting.current = undefined;
      skipped.current = 0;
      headingFilter.reset();
      return;
    }
    waiting.current = { since: Date.now() };
    let cancelled = false;
    const fail = () => {
      if (!cancelled) setError('Live location is unavailable. Use the arrows to step through the directions.');
    };

    const onFix = (
      time: number,
      lat: number,
      lng: number,
      accuracy: number | null,
      heading: number | null,
      speed: number | null,
    ) => {
      if (cancelled) return;
      const position = { lat, lng };
      const acc = accuracy ?? 20;
      const prev = lastFix.current;

      // Hold back vague and impossible fixes (see GOOD_ACCURACY_M and below).
      if (!prev) {
        const w = waiting.current ?? (waiting.current = { since: Date.now() });
        const best = w.best as { acc: number; args: Parameters<typeof onFix> } | undefined;
        if (acc > GOOD_ACCURACY_M) {
          if (!best || acc < best.acc) w.best = { acc, args: [time, lat, lng, accuracy, heading, speed] };
          if (Date.now() - w.since < FIRST_FIX_WAIT_MS) return;
          // Waited long enough: go with the best so far (this one, or an earlier one).
          const chosen = (w.best as { acc: number; args: Parameters<typeof onFix> }).args;
          waiting.current = undefined;
          if (chosen[0] !== time) {
            accept(...chosen);
            return;
          }
        }
        waiting.current = undefined;
      } else {
        const dt = (time - prev.time) / 1000;
        const vague = acc > Math.max(VAGUE_FLOOR_M, VAGUE_FACTOR * prev.accuracy);
        const jump = dt > 0 && (haversineMeters(prev.position, position) - acc - prev.accuracy) / dt > MAX_PLAUSIBLE_SPEED;
        if ((vague || jump) && skipped.current < MAX_SKIPPED) {
          skipped.current++;
          return;
        }
      }
      accept(time, lat, lng, accuracy, heading, speed);
    };

    const accept = (
      time: number,
      lat: number,
      lng: number,
      accuracy: number | null,
      heading: number | null,
      speed: number | null,
    ) => {
      skipped.current = 0;
      const position = { lat, lng };
      const prev = lastFix.current;
      // The device's own course when moving, else fitted from recent fixes;
      // a single stray fix can't flip it.
      const direction = headingFilter.update(position, time, heading, speed);
      // The device's speed if it gives one, else distance over time since the last fix.
      let metersPerSecond = speed != null && speed >= 0 && !Number.isNaN(speed) ? speed : undefined;
      const dt = prev ? time - prev.time : 0;
      if (metersPerSecond === undefined && prev && dt >= 300 && dt <= 5000) {
        metersPerSecond = haversineMeters(prev.position, position) / (dt / 1000);
      }
      // Slowing down? The map follows the braking curve between fixes.
      const accel =
        prev && prev.speed !== undefined && metersPerSecond !== undefined && dt >= 300 && dt <= 3000
          ? (metersPerSecond - prev.speed) / (dt / 1000)
          : undefined;
      // The fix rhythm, smoothed (phones: about one a second).
      const interval =
        prev && dt >= 200 && dt <= 3000 ? (prev.interval === undefined ? dt : prev.interval * 0.7 + dt * 0.3) : prev?.interval;
      lastFix.current = { position, time, accuracy: accuracy ?? 20, speed: metersPerSecond, interval };
      setError(undefined);
      setFix({
        position,
        accuracy: accuracy ?? 20,
        heading: direction,
        speed: metersPerSecond,
        time,
        receivedAt: Date.now(),
        accel,
        interval,
      });
    };

    // On the web, talk to the browser directly: no caching, no throttling.
    if (Platform.OS === 'web') {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        fail();
        return;
      }
      const id = navigator.geolocation.watchPosition(
        (p) => onFix(p.timestamp, p.coords.latitude, p.coords.longitude, p.coords.accuracy, p.coords.heading, p.coords.speed),
        fail,
        { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 },
      );
      return () => {
        cancelled = true;
        navigator.geolocation.clearWatch(id);
        setFix(undefined);
      };
    }

    let sub: Location.LocationSubscription | undefined;
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') throw new Error('denied');
        sub = await Location.watchPositionAsync(
          // As often as the hardware allows (about once a second on most phones).
          { accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 0, timeInterval: 250 },
          (p) => onFix(p.timestamp, p.coords.latitude, p.coords.longitude, p.coords.accuracy, p.coords.heading, p.coords.speed),
        );
        if (cancelled) sub.remove();
      } catch {
        fail();
      }
    })();
    return () => {
      cancelled = true;
      sub?.remove();
      setFix(undefined);
    };
  }, [enabled, headingFilter]);

  return { fix, error };
}
