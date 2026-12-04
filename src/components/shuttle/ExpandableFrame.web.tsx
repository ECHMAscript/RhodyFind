import { useCallback, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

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
 * Where it lives: the content is rendered through a React portal into a
 * div of its own. In the page that div sits inside the card; while open it
 * is moved to <body>, so nothing in the page can clip it or draw over it
 * (iPhone Safari clips fixed elements inside a scrolling container, which hid
 * the shrink button under the header). Moving the div doesn't remount the map,
 * and React still delivers taps inside it, since portals listen on their own
 * container.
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

const margin = () => (window.innerWidth < 600 ? 10 : 24);
// Every inline style the open frame sets, cleared when it goes back in the page.
const LIFTED_KEYS = [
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
] as const;
const IN_PAGE = { position: 'absolute', inset: '0', overflow: 'hidden', isolation: 'isolate', contain: 'paint', background: '#e8edf3' };

type Callbacks = {
  shift: (dx: number, dy: number) => void;
  glide?: (dx: number, dy: number, ms: number) => void;
  collapse: () => void;
};

/** The frame's DOM and its moves, kept outside React (the map inside must not remount). */
class Lift {
  readonly frame = document.createElement('div');
  readonly scrim = document.createElement('div');
  private home: HTMLElement | null = null;
  private closing: ReturnType<typeof setTimeout> | undefined;
  private settle: ReturnType<typeof setTimeout> | undefined;
  // How far the view was glided to center it, to glide it back on close.
  private glided: { dx: number; dy: number } | null = null;
  // Open or closed, as last asked (so a second ask for the same thing does nothing).
  private wantOpen = false;
  private cb: Callbacks = { shift: () => {}, collapse: () => {} };

  setCallbacks(cb: Callbacks) {
    this.cb = cb;
  }

  constructor() {
    Object.assign(this.frame.style, IN_PAGE);
    Object.assign(this.scrim.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '4000',
      background: 'rgba(4,30,66,.55)',
      opacity: '0',
      transition: 'opacity 320ms ease',
      backdropFilter: 'blur(2px)',
      cursor: 'zoom-out',
      touchAction: 'none',
    });
    this.scrim.addEventListener('click', this.dismiss);
  }

  get isOpen() {
    return this.wantOpen;
  }

  /** Escape, or a tap on the backdrop. */
  dismiss = () => {
    this.move(false);
    this.cb.collapse();
  };

  /** Puts the frame in the card (unless it's out in <body>, open). */
  attach(node: HTMLElement | null) {
    this.home = node;
    if (node && this.frame.parentElement !== document.body) node.appendChild(this.frame);
  }

  move = (open: boolean) => {
    const home = this.home;
    const { frame, scrim } = this;
    if (!home || this.wantOpen === open) return;
    this.wantOpen = open;
    const m = margin();
    // The insets that cut the full frame down to the card's spot on screen.
    const toCard = () => {
      const r = home.getBoundingClientRect();
      return {
        r,
        clip: `inset(${r.top - m}px ${window.innerWidth - m - r.right}px ${window.innerHeight - m - r.bottom}px ${r.left - m}px round 16px)`,
      };
    };
    const lifted = frame.parentElement === document.body;

    if (open && !lifted) {
      clearTimeout(this.closing);
      const { r, clip } = toCard();
      // Last: lift it out to <body> at full size. Invert: cut it back to the card.
      document.body.appendChild(scrim);
      document.body.appendChild(frame);
      Object.assign(frame.style, {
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
      this.cb.shift(r.left - m, r.top - m);
      // Commit the starting frame (reading layout applies the styles above)...
      void frame.getBoundingClientRect();
      void scrim.getBoundingClientRect();
      // ...then Play: grow the cut-out to the whole frame.
      frame.style.transition = `clip-path ${OPEN_MS}ms ${EASE_OPEN}, box-shadow ${OPEN_MS}ms ease`;
      frame.style.clipPath = `inset(0px 0px 0px 0px round ${RADIUS}px)`;
      scrim.style.opacity = '1';
      // As it opens, glide what you were looking at into the middle of the frame.
      const gx = window.innerWidth / 2 - (r.left + r.width / 2);
      const gy = window.innerHeight / 2 - (r.top + r.height / 2);
      clearTimeout(this.settle);
      this.settle = setTimeout(() => {
        if (!this.wantOpen) return;
        this.glided = { dx: gx, dy: gy };
        this.cb.glide?.(gx, gy, 420);
      }, OPEN_MS * 0.55);
    } else if (open && lifted) {
      // Reopened while still closing: turn around from wherever it is.
      clearTimeout(this.closing);
      frame.style.transition = `clip-path ${OPEN_MS}ms ${EASE_OPEN}`;
      frame.style.clipPath = `inset(0px 0px 0px 0px round ${RADIUS}px)`;
      scrim.style.opacity = '1';
    } else if (!open && lifted) {
      // Shrink the cut-out back over the card (gliding the view back as it
      // goes), then put the frame back in the card.
      clearTimeout(this.settle);
      if (this.glided) {
        this.cb.glide?.(-this.glided.dx, -this.glided.dy, CLOSE_MS - 60);
        this.glided = null;
      }
      frame.style.transition = `clip-path ${CLOSE_MS}ms ${EASE_CLOSE}`;
      frame.style.clipPath = toCard().clip;
      scrim.style.opacity = '0';
      clearTimeout(this.closing);
      this.closing = setTimeout(() => {
        if (this.wantOpen) return;
        const r = home.getBoundingClientRect();
        for (const k of LIFTED_KEYS) frame.style[k] = '';
        Object.assign(frame.style, IN_PAGE);
        home.appendChild(frame);
        scrim.remove();
        this.cb.shift(-(r.left - m), -(r.top - m));
      }, CLOSE_MS + 20);
    }
  };

  /** Leaving the page while open: take the frame and backdrop out of <body>. */
  dispose() {
    clearTimeout(this.closing);
    clearTimeout(this.settle);
    this.scrim.remove();
    this.frame.remove();
  }
}

export function ExpandableFrame({
  expanded,
  onCollapse,
  onShift,
  onGlide,
  onHandle,
  children,
}: {
  expanded: boolean;
  /** A tap outside the open frame, or Escape. */
  onCollapse: () => void;
  /** The content box moved by (dx, dy) and changed size; the map compensates. */
  onShift: (dx: number, dy: number) => void;
  /** Glide the map's view by (dx, dy) screen pixels over ms (the view settles into the middle, and back). */
  onGlide?: (dx: number, dy: number, ms: number) => void;
  /**
   * Gets a function that opens or closes the frame right away. Calling it from
   * the tap handler starts the animation in the same frame as the tap, before
   * React re-renders the page for the new state.
   */
  onHandle?: (move: (open: boolean) => void) => void;
  children: ReactNode;
}) {
  const [lift] = useState(() => new Lift());
  useEffect(() => {
    lift.setCallbacks({ shift: onShift, glide: onGlide, collapse: onCollapse });
  }, [lift, onShift, onGlide, onCollapse]);
  // This ref callback runs before the portal's children attach (it comes
  // first), so the map mounts already sized, inside the card.
  const attach = useCallback((node: HTMLDivElement | null) => lift.attach(node), [lift]);

  // The state from React is the source of truth; move() ignores a repeat.
  useLayoutEffect(() => lift.move(expanded), [expanded, lift]);
  useEffect(() => onHandle?.(lift.move), [onHandle, lift]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && lift.isOpen) lift.dismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lift]);
  useEffect(() => () => lift.dispose(), [lift]);

  return (
    <>
      <div ref={attach} style={{ position: 'relative', width: '100%', height: '100%' }} />
      {createPortal(children, lift.frame)}
    </>
  );
}
