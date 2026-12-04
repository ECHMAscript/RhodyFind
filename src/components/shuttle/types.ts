import type { LatLng } from '@/lib/geo';
import type { ShuttleLive } from '@/lib/shuttleLive';
import type { Compass } from '@/lib/useCompass';
import type { LiveFix } from '@/lib/useWatchPosition';

/** What the page can ask of the map. */
export type ShuttleMapHandle = {
  /** The map's box just moved by (dx, dy) on screen and changed size: keep the same ground under the same pixels. */
  shifted(dx: number, dy: number): void;
  /** Glides the view so the ground moves (dx, dy) pixels on screen. */
  glide(dx: number, dy: number, ms: number): void;
  /** Mouse-wheel zoom: off inside the scrolling page, on when the map fills the screen. */
  wheelZoom(on: boolean): void;
  /** Centers on a point. */
  centerOn(p: LatLng, zoom?: number): void;
};

/** The place the departures board is for: a stop, or the building you're in. */
export type BoardTarget = { kind: 'stop' | 'place'; name: string; lat: number; lng: number; outline?: LatLng[] };

export type ShuttleMapProps = {
  live: ShuttleLive;
  /** The "Routes" overlay: draw route lines and stops. */
  showRoutes: boolean;
  /** Which routes to draw (and whose buses to show) while routes are shown. */
  enabled: Set<number>;
  /** A route to frame. */
  focus?: number;
  height: number;
  /** The user's live GPS fix: the same "you are here" dot as the campus map. */
  userFix?: LiveFix;
  /** The phone's compass, which turns the dot's arrow. */
  compass?: Compass;
  /** Where the departures board is for, ringed on the map. */
  target?: BoardTarget;
  /** The walk from the user to the board's stop. */
  walkPath?: LatLng[];
  /** A stop's "Departures" button in its popup. */
  onPickStop?: (stopId: number) => void;
  onReady?: (handle: ShuttleMapHandle) => void;
};
