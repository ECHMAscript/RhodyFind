import { memo, useEffect, useMemo, useState, type RefObject } from 'react';
import { StyleSheet, View } from 'react-native';
import type MapView from 'react-native-maps';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path, SvgXml } from 'react-native-svg';
import type { LatLng, TravelMode } from '@/lib/geo';
import { MOVERS, posedSvg } from './movers';
import {
  cornersOf,
  DRAW_MS,
  FADE_MS,
  HOLD_MS,
  lengthMeters,
  POSES,
  projector,
  TRAIL_OPACITY,
  travelFrames,
  type Point,
  type TravelFrames,
} from './revealPlan';

/**
 * The phone app's version of the website's route reveal (RouteReveal.web.tsx):
 * a new route draws itself from start to destination, then a little traveler
 * for the travel mode races along it.
 *
 * It's a see-through layer over the map, not markers on it: moving a map
 * marker 60 times a second stutters, and Android redraws a marker as a
 * picture each time. The whole trip is worked out first (travelFrames), then
 * played on the phone's graphics thread, so it stays smooth while the app is
 * busy. The layer only lines up while the map holds still, so it waits for the
 * map to finish framing the route, and if the map then moves it steps aside
 * for the real line.
 */

// Start once the map has been still this long (or never moved at all)...
const STILL_MS = 260;
const NO_MOVE_MS = 700;
// ...and give up on the animation if it hasn't settled by then.
const GIVE_UP_MS = 4000;

const AnimatedPath = Animated.createAnimatedComponent(Path);
const DRAW_EASE = Easing.bezier(0.45, 0, 0.2, 1);
const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);

type Scene = { id: number; line: Point[]; frames: TravelFrames; mode: TravelMode };
let nextId = 1;

export function RouteReveal({
  map,
  moveListeners,
  positions,
  mode,
  color,
  width,
  onActiveChange,
}: {
  map: RefObject<MapView | null>;
  /** Called whenever the map moves. */
  moveListeners: Set<() => void>;
  /** The route to reveal; a new array (a new route) starts a new reveal. */
  positions: LatLng[];
  mode: TravelMode;
  /** The route line's look, so the reveal matches it exactly. */
  color: string;
  width: number;
  /** True while the reveal draws its own line (the map hides the real one meanwhile). */
  onActiveChange: (active: boolean) => void;
}) {
  const still = useReducedMotion();
  const [scene, setScene] = useState<Scene>();

  useEffect(() => {
    if (still || positions.length < 2 || lengthMeters(positions) < 5) return;
    let over = false;
    let playing = false;
    let timer: ReturnType<typeof setTimeout>;

    const finish = () => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      clearTimeout(giveUp);
      moveListeners.delete(moved);
      setScene(undefined);
      onActiveChange(false);
    };
    const play = async () => {
      playing = true;
      try {
        const corners = cornersOf(positions);
        const on = await Promise.all(corners.map((c) => map.current!.pointForCoordinate({ latitude: c.lat, longitude: c.lng })));
        if (over) return;
        const project = projector(corners, on);
        if (!project) return finish();
        const frames = travelFrames(positions, mode, project);
        clearTimeout(giveUp);
        setScene({ id: nextId++, line: positions.map(project), frames, mode });
        timer = setTimeout(finish, DRAW_MS + frames.ms + HOLD_MS + FADE_MS + 60);
      } catch {
        // No answer from the map: the plain route line is always there to fall back on.
        finish();
      }
    };
    const moved = () => {
      if (playing) return finish();
      clearTimeout(timer);
      timer = setTimeout(play, STILL_MS);
    };

    onActiveChange(true);
    moveListeners.add(moved);
    timer = setTimeout(play, NO_MOVE_MS);
    const giveUp = setTimeout(finish, GIVE_UP_MS);
    return finish;
    // A new route (a new positions array) or a new mode restarts the reveal.
  }, [positions, mode, still, map, moveListeners, onActiveChange]);

  return scene ? <Playing key={scene.id} scene={scene} color={color} width={width} /> : null;
}

function Playing({ scene, color, width }: { scene: Scene; color: string; width: number }) {
  const { line, frames, mode } = scene;
  const mover = MOVERS[mode];
  const d = useMemo(() => line.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' '), [line]);
  // A little over the true length, so rounding never leaves a gap at the end.
  const length = useMemo(
    () => line.reduce((sum, p, i) => sum + (i ? Math.hypot(p.x - line[i - 1].x, p.y - line[i - 1].y) : 0), 0) + 1,
    [line],
  );
  const last = frames.x.length - 1;
  const { x, y, done, turn, facing } = frames;

  const appear = useSharedValue(0);
  const draw = useSharedValue(0);
  const frame = useSharedValue(0); // which frame of the trip
  const leave = useSharedValue(0);
  const halo = useSharedValue(0);
  useEffect(() => {
    appear.set(withTiming(1, { duration: 300, easing: EASE_OUT }));
    draw.set(withTiming(1, { duration: DRAW_MS, easing: DRAW_EASE }));
    frame.set(withDelay(DRAW_MS, withTiming(last, { duration: frames.ms, easing: Easing.linear })));
    leave.set(withDelay(DRAW_MS + frames.ms + HOLD_MS, withTiming(1, { duration: FADE_MS, easing: EASE_OUT })));
    halo.set(withRepeat(withTiming(1, { duration: 1600, easing: EASE_OUT }), -1));
  }, [appear, draw, frame, leave, halo, last, frames.ms]);

  // One long dash and one long gap, slid along: first the dash grows from the
  // start, then the gap follows the traveler and only what's ahead stays bright.
  const ahead = useAnimatedProps(() => {
    const f = frame.get();
    const share = done[Math.round(f)];
    return {
      strokeDashoffset: f > 0 ? length * (2 - share) : length * (1 - draw.get()),
      strokeOpacity: share >= 1 ? 0 : 1,
    };
  });
  const behind = useAnimatedProps(() => ({
    strokeOpacity: frame.get() > 0 ? TRAIL_OPACITY + (1 - TRAIL_OPACITY) * leave.get() : 0,
  }));
  const topDown = mover.topDown;
  const anchorX = mover.width / 2;
  const anchorY = topDown ? mover.height / 2 : mover.height - 4;
  const traveler = useAnimatedStyle(() => {
    const f = frame.get();
    const i = Math.min(last, Math.floor(f));
    const j = Math.min(last, i + 1);
    const k = f - i;
    return {
      opacity: appear.get() * (1 - leave.get()),
      transform: [
        { translateX: x[i] + (x[j] - x[i]) * k - anchorX },
        { translateY: y[i] + (y[j] - y[i]) * k - anchorY },
        topDown ? { rotate: `${turn[i] + (turn[j] - turn[i]) * k}deg` } : { scaleX: facing[i] },
      ],
    };
  });
  const end = line[line.length - 1];
  const haloStyle = useAnimatedStyle(() => ({
    opacity: 0.55 * (1 - halo.get()) * (1 - leave.get()),
    transform: [{ scale: 0.35 + 2.25 * halo.get() }],
  }));

  const stroke = { d, fill: 'none', stroke: color, strokeWidth: width, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    // Touches go through to the map.
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.halo, { left: end.x - 17, top: end.y - 17, backgroundColor: color }, haloStyle]} />
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <AnimatedPath {...stroke} animatedProps={behind} />
        <AnimatedPath {...stroke} strokeDasharray={[length, length]} animatedProps={ahead} />
      </Svg>
      <Animated.View style={[styles.traveler, { width: mover.width, height: mover.height }, traveler]}>
        {topDown ? <SvgXml xml={mover.svg} /> : <Strides mode={mode} frame={frame} pose={frames.pose} />}
      </Animated.View>
    </View>
  );
}

/** The figure in every pose of a stride, stacked, with one shown at a time: nothing is redrawn as it runs. */
const Strides = memo(function Strides({ mode, frame, pose }: { mode: TravelMode; frame: SharedValue<number>; pose: number[] }) {
  return Array.from({ length: POSES }, (_, i) => <Stride key={i} index={i} mode={mode} frame={frame} pose={pose} />);
});

function Stride({ index, mode, frame, pose }: { index: number; mode: TravelMode; frame: SharedValue<number>; pose: number[] }) {
  const xml = useMemo(() => posedSvg(mode, (index / POSES) * 2 * Math.PI), [mode, index]);
  const style = useAnimatedStyle(() => ({ opacity: pose[Math.round(frame.get())] === index ? 1 : 0 }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <SvgXml xml={xml} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  halo: { position: 'absolute', width: 34, height: 34, borderRadius: 17 },
  traveler: { position: 'absolute', left: 0, top: 0 },
});
