import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as Location from 'expo-location';
import { createCompass, type Compass } from './compassStore';

export type { Compass } from './compassStore';

/**
 * Compass heading from a device orientation (alpha, beta, gamma in degrees,
 * alpha measured from north), corrected for how far the phone is tilted
 * (W3C Device Orientation spec, "compass heading" example).
 */
export function compassHeading(alpha: number, beta: number, gamma: number): number {
  const d = Math.PI / 180;
  const cA = Math.cos(alpha * d);
  const sA = Math.sin(alpha * d);
  const sB = Math.sin(beta * d);
  const cG = Math.cos(gamma * d);
  const sG = Math.sin(gamma * d);
  const rA = -cA * sG - sA * sB * cG;
  const rB = -sA * sG + cA * sB * cG;
  // Lying flat (or nearly), the tilt terms vanish and the formula is 0/0;
  // then the heading is simply the rotation about the vertical axis.
  if (Math.hypot(rA, rB) < 0.05) return (360 - alpha + 360) % 360;
  let h = Math.atan(rA / rB);
  if (rB < 0) h += Math.PI;
  else if (rA < 0) h += 2 * Math.PI;
  return (h / d + 360) % 360;
}

/** How far the screen is rotated from portrait (landscape is 90 or 270). */
function screenAngle(): number {
  if (typeof window === 'undefined') return 0;
  const a = window.screen?.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0;
  return Number.isFinite(a) ? a : 0;
}

type OrientationEvt = DeviceOrientationEvent & { webkitCompassHeading?: number };

/**
 * iPhones only send compass readings to a web page after the user allows it,
 * and the request has to come from a tap. Call this from a tap handler (Start
 * Route); elsewhere it does nothing.
 */
export function requestCompassPermission() {
  if (Platform.OS !== 'web') return;
  // Orientation (the compass) and motion (stop detection) are separate asks.
  for (const Evt of [
    typeof DeviceOrientationEvent === 'undefined' ? undefined : DeviceOrientationEvent,
    typeof DeviceMotionEvent === 'undefined' ? undefined : DeviceMotionEvent,
  ]) {
    const req = (Evt as unknown as { requestPermission?: () => Promise<string> } | undefined)?.requestPermission;
    if (typeof req === 'function') req.call(Evt).catch(() => {});
  }
}

/** Streams compass readings while `enabled` (live navigation). */
export function useCompass(enabled: boolean): Compass {
  const [store] = useState(createCompass);

  useEffect(() => {
    if (!enabled) {
      store.reset();
      return;
    }

    if (Platform.OS === 'web') {
      if (typeof window === 'undefined') return;
      const onOrientation = (e: Event) => {
        const o = e as OrientationEvt;
        let deg: number | undefined;
        // iPhone: Safari works the compass heading out itself.
        if (typeof o.webkitCompassHeading === 'number' && o.webkitCompassHeading >= 0) deg = o.webkitCompassHeading;
        // Android: alpha is measured from north only on "absolute" readings.
        else if ((o.absolute || e.type === 'deviceorientationabsolute') && o.alpha != null && o.beta != null && o.gamma != null) {
          deg = compassHeading(o.alpha, o.beta, o.gamma);
        }
        if (deg !== undefined && Number.isFinite(deg)) store.push((deg + screenAngle()) % 360);
      };
      // Android Chrome sends north-referenced readings as their own event;
      // when it does, the plain one (relative to wherever the page loaded) is ignored.
      const absolute = 'ondeviceorientationabsolute' in window;
      const type = absolute ? 'deviceorientationabsolute' : 'deviceorientation';
      window.addEventListener(type, onOrientation);
      // Motion: acceleration without gravity where the phone gives it; else
      // with gravity, minus gravity's pull.
      const onMotion = (e: DeviceMotionEvent) => {
        const a = e.acceleration;
        if (a && a.x != null && a.y != null && a.z != null) store.shake(Math.hypot(a.x, a.y, a.z));
        else {
          const g = e.accelerationIncludingGravity;
          if (g && g.x != null && g.y != null && g.z != null) store.shake(Math.abs(Math.hypot(g.x, g.y, g.z) - 9.81));
        }
      };
      window.addEventListener('devicemotion', onMotion);
      return () => {
        window.removeEventListener(type, onOrientation);
        window.removeEventListener('devicemotion', onMotion);
      };
    }

    let sub: Location.LocationSubscription | undefined;
    let cancelled = false;
    Location.watchHeadingAsync((h) => {
      const deg = h.trueHeading >= 0 ? h.trueHeading : h.magHeading;
      if (Number.isFinite(deg) && deg >= 0) store.push(deg);
    })
      .then((s) => {
        if (cancelled) s.remove();
        else sub = s;
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [enabled, store]);

  return store.compass;
}
