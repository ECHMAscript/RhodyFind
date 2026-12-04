import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';

/**
 * A box that opens to (almost) fill the screen as if someone grabbed its edges
 * and pulled them outward, then drops back into place.
 *
 * How: the map can't be redrawn at every in-between size (Leaflet would
 * re-tile on each frame), so it jumps to its full size at once, underneath, and
 * the part you see is cut out with clip-path. At the start the cut-out is
 * exactly the old box; it then grows to the whole frame. The map's view is
 * shifted by the same amount the box moved, so the ground under the old box
 * stays put on screen and the edges seem to slide outward over more map. It's
 * a FLIP animation (First, Last, Invert, Play) done with clip-path instead of
 * transform, so nothing gets stretched.
 *
 * The motion is a spring (slightly under-damped: it settles with a tiny
 * overshoot), written as a CSS linear() easing, which browsers run off the
 * main thread like any transition.
 */

/** A damped spring, sampled into CSS linear() stops (Jake Archibald and Adam Argyle's approach). */
function springEasing(damping = 0.78, settleMs = 620, samples = 48): string {
  const omega = 4.6 / (damping * (settleMs / 1000)); // settles to within 1% by settleMs
  const wd = omega * Math.sqrt(1 - damping * damping);
  const stops: string[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = (i / samples) * (settleMs / 1000);
    const x = i === samples ? 1 : 1 - Math.exp(-damping * omega * t) * (Math.cos(wd * t) + ((damping * omega) / wd) * Math.sin(wd * t));
    stops.push(x.toFixed(4));
  }
  return `linear(${stops.join(', ')})`;
}

const OPEN_MS = 620;
const CLOSE_MS = 480;
const SPRING_OPEN = springEasing(0.78, OPEN_MS);
const SPRING_CLOSE = springEasing(0.86, CLOSE_MS);
const SUPPORTS_LINEAR = typeof CSS !== 'undefined' && CSS.supports?.('transition-timing-function', 'linear(0, 1)');
// Browsers without linear() (older Safari) get a close cubic-bezier.
const EASE_OPEN = SUPPORTS_LINEAR ? SPRING_OPEN : 'cubic-bezier(.2,.9,.25,1.02)';
const EASE_CLOSE = SUPPORTS_LINEAR ? SPRING_CLOSE : 'cubic-bezier(.3,.8,.3,1)';
const RADIUS = 18;

/**
 * position: fixed is relative to the window only if no ancestor has a
 * transform, filter or containment; React Native Web's ScrollView sets
 * transform: translateZ(0). While the frame is lifted out, those are turned
 * off on its ancestors (and put back after).
 */
function freeAncestors(el: HTMLElement): () => void {
  type Saved = { e: HTMLElement; transform: string; filter: string; contain: string; willChange: string; zIndex: string };
  const saved: Saved[] = [];
  for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
    const cs = getComputedStyle(e);
    // A z-index on an ancestor is a stacking context too: the page header
    // (a sibling of the scrolling page) would draw over the open frame.
    const stacks = cs.zIndex !== 'auto' && cs.position !== 'static';
    if (cs.transform === 'none' && cs.filter === 'none' && cs.contain === 'none' && cs.willChange === 'auto' && !stacks) continue;
    const { transform, filter, contain, willChange, zIndex } = e.style;
    saved.push({ e, transform, filter, contain, willChange, zIndex });
    Object.assign(e.style, { transform: 'none', filter: 'none', contain: 'none', willChange: 'auto' });
    if (stacks) e.style.zIndex = '4000';
  }
  return () => {
    for (const { e, ...style } of saved) Object.assign(e.style, style);
  };
}

const margin = () => (window.innerWidth < 600 ? 10 : 24);

export function ExpandableFrame({
  expanded,
  onCollapse,
  onShift,
  onHandle,
  onGlide,
  children,
}: {
  expanded: boolean;
  /**
   * Gets a function that opens or closes the frame right away. Calling it from
   * the tap handler starts the animation in the same frame as the tap, before
   * React re-renders the page for the new state.
   */
  onHandle?: (move: (open: boolean) => void) => void;
  /** A tap outside the open frame, or Escape. */
  onCollapse: () => void;
  /** The content box moved by (dx, dy) and changed size; the map compensates. */
  onShift: (dx: number, dy: number) => void;
  /** Glide the map's view by (dx, dy) screen pixels over ms (the view settles into the middle, and back). */
  onGlide?: (dx: number, dy: number, ms: number) => void;
  children: ReactNode;
}) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const shiftRef = useRef(onShift);
  const glideRef = useRef(onGlide);
  useEffect(() => {
    shiftRef.current = onShift;
    glideRef.current = onGlide;
  }, [onShift, onGlide]);
  // How far the view was glided to center it, to glide it back on close.
  const glided = useRef<{ dx: number; dy: number } | null>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Where the frame is: in the page, or lifted out (fixed) while open or closing.
  const lifted = useRef<{ restore: () => void } | null>(null);
  const closing = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Open or closed, as last asked (so a second ask for the same thing does nothing).
  const wantOpen = useRef(false);

  const move = useCallback((expanded: boolean) => {
    const el = inner.current;
    const box = outer.current;
    const sc = scrim.current;
    if (!el || !box || !sc || wantOpen.current === expanded) return;
    wantOpen.current = expanded;
    // The insets that cut the full frame down to the box's place in the page.
    const insetsToBox = () => {
      const r = box.getBoundingClientRect();
      const m = margin();
      return {
        dx: r.left - m,
        dy: r.top - m,
        clip: `inset(${r.top - m}px ${window.innerWidth - m - r.right}px ${window.innerHeight - m - r.bottom}px ${r.left - m}px round 16px)`,
      };
    };

    if (expanded && !lifted.current) {
      clearTimeout(closing.current);
      const restore = freeAncestors(box);
      const { dx, dy, clip } = insetsToBox();
      const m = margin();
      // Last: lift it out at full size. Invert: cut it back to the old box.
      Object.assign(el.style, {
        position: 'fixed',
        left: `${m}px`,
        top: `${m}px`,
        right: `${m}px`,
        bottom: `${m}px`,
        zIndex: '4001',
        borderRadius: `${RADIUS}px`,
        boxShadow: '0 24px 60px rgba(4,30,66,.45)',
        transition: 'none',
        clipPath: clip,
      });
      shiftRef.current(dx, dy);
      lifted.current = { restore };
      sc.style.display = 'block';
      // Commit the starting frame (reading layout applies the styles above)...
      void el.getBoundingClientRect();
      void sc.getBoundingClientRect();
      // ...then Play: grow the cut-out to the whole frame.
      el.style.transition = `clip-path ${OPEN_MS}ms ${EASE_OPEN}, box-shadow ${OPEN_MS}ms ease`;
      el.style.clipPath = `inset(0px 0px 0px 0px round ${RADIUS}px)`;
      sc.style.opacity = '1';
      // As it opens, glide what you were looking at into the middle of the frame.
      const r = box.getBoundingClientRect();
      const gx = window.innerWidth / 2 - (r.left + r.width / 2);
      const gy = window.innerHeight / 2 - (r.top + r.height / 2);
      clearTimeout(settle.current);
      settle.current = setTimeout(() => {
        if (!wantOpen.current) return;
        glided.current = { dx: gx, dy: gy };
        glideRef.current?.(gx, gy, 420);
      }, OPEN_MS * 0.55);
    } else if (expanded && lifted.current) {
      // Reopened while still closing: turn around from wherever it is.
      clearTimeout(closing.current);
      el.style.transition = `clip-path ${OPEN_MS}ms ${EASE_OPEN}`;
      el.style.clipPath = `inset(0px 0px 0px 0px round ${RADIUS}px)`;
      sc.style.opacity = '1';
    } else if (!expanded && lifted.current) {
      // Shrink the cut-out back over the box's spot (gliding the view back as
      // it goes), then put the map back in the page.
      clearTimeout(settle.current);
      if (glided.current) {
        glideRef.current?.(-glided.current.dx, -glided.current.dy, CLOSE_MS - 60);
        glided.current = null;
      }
      const { clip } = insetsToBox();
      el.style.transition = `clip-path ${CLOSE_MS}ms ${EASE_CLOSE}`;
      el.style.clipPath = clip;
      sc.style.opacity = '0';
      clearTimeout(closing.current);
      closing.current = setTimeout(() => {
        const at = lifted.current;
        if (!at) return;
        const r = box.getBoundingClientRect();
        const m = margin();
        for (const k of [
          'position',
          'left',
          'top',
          'right',
          'bottom',
          'zIndex',
          'borderRadius',
          'boxShadow',
          'transition',
          'clipPath',
        ] as const)
          el.style[k] = '';
        sc.style.display = 'none';
        at.restore();
        lifted.current = null;
        shiftRef.current(-(r.left - m), -(r.top - m));
      }, CLOSE_MS + 20);
    }
  }, []);

  // The state from React is the source of truth; move() ignores a repeat.
  useLayoutEffect(() => move(expanded), [expanded, move]);
  useEffect(() => onHandle?.(move), [onHandle, move]);
  const close = useCallback(() => {
    move(false);
    onCollapse();
  }, [move, onCollapse]);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded, close]);

  useEffect(
    () => () => {
      clearTimeout(closing.current);
      clearTimeout(settle.current);
    },
    [],
  );

  return (
    <div ref={outer} style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div
        ref={scrim}
        onClick={close}
        style={{
          display: 'none',
          position: 'fixed',
          inset: 0,
          zIndex: 4000,
          background: 'rgba(4,30,66,.55)',
          opacity: 0,
          transition: 'opacity 320ms ease',
          backdropFilter: 'blur(2px)',
          cursor: 'zoom-out',
        }}
      />
      {/* contain/isolation keep the map's moving layers painted inside this box (smooth scrolling on iPhone). */}
      <div
        ref={inner}
        style={{ position: 'absolute', inset: 0, overflow: 'hidden', isolation: 'isolate', contain: 'paint', background: '#e8edf3' }}
      >
        {children}
      </div>
    </div>
  );
}
