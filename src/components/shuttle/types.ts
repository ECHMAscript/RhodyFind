import type { ShuttleLive } from '@/lib/shuttleLive';

export type ShuttleMapProps = {
  live: ShuttleLive;
  /** The "Routes" overlay: draw route lines and stops. */
  showRoutes: boolean;
  /** Which routes to draw (and whose buses to show) while routes are shown. */
  enabled: Set<number>;
  /** A route to frame. */
  focus?: number;
  height: number;
};
