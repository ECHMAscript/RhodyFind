import { useCallback, useEffect, useRef, useState } from 'react';
import { Marker, useMap } from 'react-leaflet';
import L from 'leaflet';
import { bearingDeg, type LatLng } from '@/lib/geo';
import { angleDelta } from '@/lib/heading';
import { advanceAlong, offset, predictDistance, projectOntoPath, smoothToward } from '@/lib/motion';
import type { Compass } from '@/lib/useCompass';
import type { LiveFix } from '@/lib/useWatchPosition';

/** Called with the dot's position on every frame it moves. */
export type FrameListener = (p: LatLng) => void;

const USER_ICON = L.divIcon({
  className: '',
  iconSize: [44, 44],
  iconAnchor: [22, 22],
  html:
    `<div style="position:relative;width:44px;height:44px">` +
    // Heading cone, rotated around the dot's center.
    `<div class="rf-heading" style="display:none;position:absolute;inset:0;transition:transform .3s linear">` +
    `<div style="position:absolute;left:14px;top:0;width:0;height:0;border-left:8px solid transparent;border-right:8px solid transparent;border-bottom:14px solid #1F5FD1"></div></div>` +
    `<div style="position:absolute;left:12px;top:12px;width:20px;height:20px;border-radius:50%;background:#1F5FD1;border:3px solid #fff;box-sizing:border-box;box-shadow:0 0 0 6px rgba(31,95,209,.2)"></div>` +
    `</div>`,
});

const FOLLOW_ZOOM = 18;

/**
 * Where to draw the user now. On the route, the fix is placed on the route
 * line (GPS is often several meters off to the side) and the predicted
 * distance is walked along the line, so the dot follows its curves. Off it,
 * the prediction runs straight ahead. On foot, the motion sensors' "stopped"
 * signal freezes the prediction (lib/motion.ts).
 */
function whereNow(f: LiveFix, path: LatLng[] | undefined, compass: Compass | undefined): LatLng {
  const now = Date.now();
  const onFoot = (f.speed ?? 0) < COMPASS_MAX_SPEED;
  const dist = predictDistance(f, now, onFoot ? compass?.stoppedAt() : undefined);
  const on = path && projectOntoPath(path, f.position);
  if (path && on && on.meters <= SNAP_MAX_M) {
    if (dist <= 0) return on.point;
    // Only predict forward along the route if heading that way.
    const along = bearingDeg(path[on.index], path[Math.min(on.index + 1, path.length - 1)]);
    if (f.heading !== undefined && Math.abs(angleDelta(along, f.heading)) > 90) return on.point;
    return advanceAlong(path, on, dist);
  }
  return dist > 0 && f.heading !== undefined ? offset(f.position, f.heading, dist) : f.position;
}
// Faster than this (m/s, a brisk run) the arrow follows the GPS direction of
// travel instead of the compass: on a bike or in a car the phone often isn't
// pointing the way you're going.
const COMPASS_MAX_SPEED = 3;
// A compass that has gone quiet this long (ms) no longer steers the arrow.
const COMPASS_STALE_MS = 1500;
// In a vehicle the phone sits in a mount or a lap, pointing any which way, but
// it turns with the car. So the arrow is the compass plus a learned offset
// (GPS course minus compass): it turns the instant the car does, and GPS keeps
// it pointing down the road. The offset is learned only while driving
// straight (the compass turned less than this over the last second)...
const STRAIGHT_DEG = 6;
// ...a quarter of the way per fix, or all at once if it's this far off (the phone moved in its mount).
const OFFSET_LEARN = 0.25;
const OFFSET_RESET_DEG = 50;
// The dot sits on the route line while it's within this of it (meters).
const SNAP_MAX_M = 30;

/**
 * The blue "you are here" dot during navigation, plus the camera that follows
 * it. GPS arrives about once a second; every animation frame this predicts
 * where the user is now (lib/motion.ts) and moves the marker, and the camera
 * when following, straight through Leaflet. React only re-renders once per fix.
 * The first followed frame zooms in; after that the user's zoom is kept.
 * Dragging the map hands the camera back to the user.
 */
export function LiveUser({
  fix,
  follow,
  onUserPan,
  bottomInset,
  frameListeners,
  compass,
  snapTo,
}: {
  fix: LiveFix;
  follow: boolean;
  onUserPan?: () => void;
  bottomInset: number;
  compass?: Compass;
  /** The route ahead, while the user is on it: the dot is drawn on this line and moves along it. */
  snapTo?: LatLng[];
  /** Called with the dot's position on every frame it moves (route lines trim to it). */
  frameListeners: Set<FrameListener>;
}) {
  const map = useMap();
  const markerRef = useRef<L.Marker>(null);
  // Fixed initial position: the animation loop owns the marker's position after that.
  const [initial] = useState<L.LatLngTuple>(() => [fix.position.lat, fix.position.lng]);
  const fixRef = useRef(fix);
  const followRef = useRef(follow);
  // Restarts the animation loop, which sleeps while the dot has nothing to do.
  const wakeRef = useRef<() => void>(() => {});
  useEffect(() => {
    fixRef.current = fix;
    wakeRef.current();
  }, [fix]);
  useEffect(() => {
    followRef.current = follow;
    wakeRef.current();
  }, [follow]);
  const insetRef = useRef(bottomInset);
  useEffect(() => {
    insetRef.current = bottomInset;
    wakeRef.current();
  }, [bottomInset]);
  const snapRef = useRef(snapTo);
  useEffect(() => {
    snapRef.current = snapTo;
    wakeRef.current();
  }, [snapTo]);
  const compassRef = useRef(compass);
  useEffect(() => {
    compassRef.current = compass;
  }, [compass]);

  // Rotate the heading arrow in place instead of building a new icon. The
  // angle keeps counting past 360 so it always turns the short way: 350 -> 10
  // degrees is a 20-degree turn, not a 340-degree spin that points backwards.
  //
  // Two sources: the compass (where the phone points, ~60 readings a second,
  // drawn straight away like Google Maps) while walking or standing, and the
  // GPS direction of travel (once a second, eased over 0.3 s) when moving
  // faster than COMPASS_MAX_SPEED or when there's no compass (a laptop).
  const arrowAngle = useRef<number | undefined>(undefined);
  const turnArrow = useCallback((deg: number | undefined, fromCompass: boolean) => {
    const arrow = markerRef.current?.getElement()?.querySelector<HTMLElement>('.rf-heading');
    if (!arrow) return;
    arrow.style.display = deg === undefined ? 'none' : 'block';
    if (deg === undefined) return;
    const prev = arrowAngle.current;
    const next = prev === undefined ? deg : prev + angleDelta(prev, deg);
    arrowAngle.current = next;
    arrow.style.transition = fromCompass ? 'none' : 'transform .3s linear';
    arrow.style.transform = `rotate(${next}deg)`;
  }, []);
  // Vehicle mode: GPS course minus compass, and the compass over the last second.
  const vehicleOffset = useRef<number | undefined>(undefined);
  const recentCompass = useRef<{ at: number; deg: number }[]>([]);
  const compassFresh = useCallback(() => {
    const c = compass?.latest();
    return !!c && Date.now() - c.at < COMPASS_STALE_MS;
  }, [compass]);
  useEffect(() => {
    const fast = (fix.speed ?? 0) >= COMPASS_MAX_SPEED;
    if (!compassFresh()) {
      vehicleOffset.current = undefined;
      turnArrow(fix.heading, false);
      return;
    }
    if (!fast) return; // walking: the compass alone steers
    if (fix.heading === undefined) return;
    const c = compass!.latest()!.deg;
    const target = angleDelta(c, fix.heading);
    const hist = recentCompass.current;
    const straight = hist.length < 2 || Math.abs(angleDelta(hist[0].deg, hist[hist.length - 1].deg)) < STRAIGHT_DEG;
    const prev = vehicleOffset.current;
    if (prev === undefined || Math.abs(angleDelta(prev, target)) > OFFSET_RESET_DEG) {
      if (straight || prev === undefined) vehicleOffset.current = target;
    } else if (straight) {
      vehicleOffset.current = prev + angleDelta(prev, target) * OFFSET_LEARN;
    }
    turnArrow((c + (vehicleOffset.current ?? target) + 360) % 360, true);
  }, [fix.heading, fix.speed, compass, compassFresh, turnArrow]);
  useEffect(() => {
    if (!compass) return;
    return compass.subscribe((deg) => {
      const now = Date.now();
      const hist = recentCompass.current;
      hist.push({ at: now, deg });
      while (hist.length && now - hist[0].at > 1000) hist.shift();
      if ((fixRef.current.speed ?? 0) < COMPASS_MAX_SPEED) turnArrow(deg, true);
      else if (vehicleOffset.current !== undefined) turnArrow((deg + vehicleOffset.current + 360) % 360, true);
    });
  }, [compass, turnArrow]);

  useEffect(() => {
    let raf = 0;
    let shown: LatLng | undefined;
    let last = performance.now();
    let zooming = false;
    let zoomedIn = false;
    let inset = insetRef.current; // eases toward insetRef so the camera never jumps
    // The camera's center: half the covered strip below the user, so the
    // user sits in the middle of the part of the map that can be seen.
    const cameraCenter = (ll: L.LatLngTuple, zoom: number) =>
      inset ? map.unproject(map.project(ll, zoom).add([0, inset / 2]), zoom) : L.latLng(ll);
    const onZoomStart = () => {
      zooming = true;
    };
    const onZoomEnd = () => {
      zooming = false;
    };
    map.on('zoomstart', onZoomStart);
    map.on('zoomend', onZoomEnd);

    // Frames in a row where nothing moved. After a short run the loop sleeps
    // (no work, no battery) until a new fix or setting wakes it: a phone
    // standing still would otherwise redraw 60 times a second for nothing.
    let idle = 0;
    const frame = (now: number) => {
      const frameMs = Math.min(now - last, 100);
      last = now;
      const target = whereNow(fixRef.current, snapRef.current, compassRef.current);
      const next = shown ? smoothToward(shown, target, frameMs) : target;
      const moved = !shown || next.lat !== shown.lat || next.lng !== shown.lng;
      shown = next;
      const ll: L.LatLngTuple = [next.lat, next.lng];
      if (moved) {
        markerRef.current?.setLatLng(ll);
        for (const listener of frameListeners) listener(next);
      }
      const insetMoved = Math.abs(insetRef.current - inset) > 0.5;
      inset = insetMoved ? inset + (insetRef.current - inset) * Math.min(1, frameMs / 150) : insetRef.current;
      if (!followRef.current) {
        zoomedIn = false;
      } else if (!zooming) {
        if (!zoomedIn) {
          zoomedIn = true;
          const zoom = Math.max(map.getZoom(), FOLLOW_ZOOM);
          map.setView(cameraCenter(ll, zoom), zoom, { animate: false });
        } else if (moved || insetMoved) {
          // A plain pan: no animation of its own, no re-projection of the layers.
          map.panTo(cameraCenter(ll, map.getZoom()), { animate: false, noMoveStart: true });
        }
      }
      const settled = !moved && !insetMoved && (!followRef.current || (zoomedIn && !zooming));
      idle = settled ? idle + 1 : 0;
      raf = idle > 30 ? 0 : requestAnimationFrame(frame);
    };
    const wake = () => {
      idle = 0;
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    wakeRef.current = wake;
    map.on('zoomend', wake);
    raf = requestAnimationFrame(frame);
    return () => {
      wakeRef.current = () => {};
      map.off('zoomend', wake);
      cancelAnimationFrame(raf);
      map.off('zoomstart', onZoomStart);
      map.off('zoomend', onZoomEnd);
    };
  }, [map, frameListeners]);

  useEffect(() => {
    if (!follow || !onUserPan) return;
    // 'dragstart' only fires for the user's own drags, not for panTo.
    map.on('dragstart', onUserPan);
    return () => {
      map.off('dragstart', onUserPan);
    };
  }, [map, follow, onUserPan]);

  return <Marker ref={markerRef} position={initial} icon={USER_ICON} zIndexOffset={2000} interactive={false} />;
}
