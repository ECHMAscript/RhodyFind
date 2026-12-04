import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { CircleMarker, MapContainer, Polygon, Polyline, Popup, TileLayer, Tooltip, ZoomControl, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ROUTE_INFO, decodePolyline, type ShuttleRoute } from '@/data/shuttle';
import type { LatLng } from '@/lib/geo';
import type { ShuttleLive } from '@/lib/shuttleLive';
import { ON_LINE_M, buildTrack, forwardGap, pointAt, project, type RouteTrack } from '@/lib/routeTrack';
import { colors } from '@/theme';
import { LiveUser, type FrameListener } from '@/components/map/LiveUser.web';
import type { ShuttleMapHandle, ShuttleMapProps } from './types';

// A bus glides from where it's drawn to its newest position over about one
// poll, so it never jumps; a jump this big (a GPS reset) is drawn at once.
const GLIDE_MS = 3000;
const SNAP_M = 250;

const busGlyph = (() => {
  const code = (MaterialCommunityIcons.glyphMap as Record<string, number>)['bus-side'];
  return `<span style="font-family:material-community;font-size:17px;line-height:1;color:#fff">${String.fromCodePoint(code)}</span>`;
})();

function busIcon(color: string, name: string) {
  return L.divIcon({
    className: '',
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    html:
      `<div class="rf-bus" style="position:relative;width:44px;height:44px">` +
      `<div class="rf-bus-dir" style="position:absolute;inset:0;transition:transform .6s linear">` +
      `<div style="position:absolute;left:16px;top:-1px;width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:10px solid ${color};filter:drop-shadow(0 0 1px #041E42)"></div></div>` +
      `<div style="position:absolute;left:7px;top:7px;width:30px;height:30px;border-radius:50%;background:${colors.navy};border:3px solid ${color};box-sizing:border-box;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 8px rgba(4,30,66,.35)">${busGlyph}</div>` +
      `<div style="position:absolute;left:50%;top:38px;transform:translateX(-50%);background:#fff;color:${colors.navy};font:800 10px system-ui;padding:1px 5px;border-radius:6px;box-shadow:0 1px 3px rgba(0,0,0,.2);white-space:nowrap">${name}</div>` +
      `</div>`,
  });
}

const M_LAT = 110540;
const metersBetween = (a: LatLng, b: LatLng) =>
  Math.hypot((a.lat - b.lat) * M_LAT, (a.lng - b.lng) * 111320 * Math.cos((a.lat * Math.PI) / 180));

/** How a bus is drawn between fixes: along its route (meters along the loop) or, off route, in a straight line. */
type Glide = { kind: 'route'; track: RouteTrack; s0: number; s1: number } | { kind: 'free'; from: LatLng; to: LatLng };

/**
 * The buses, drawn straight through Leaflet (no React re-render per frame).
 * Markers mirror the live hash map: one per vehicle, made when it appears and
 * removed when it's gone, so the per-frame work is O(V).
 *
 * Each fix is snapped onto the bus's route line, and the bus glides forward
 * along the line to it, so it follows the road rather than a straight cut.
 */
function Buses({
  live,
  routeColor,
  tracks,
  visibleRoutes,
}: {
  live: ShuttleLive;
  routeColor: (id: number) => string;
  tracks: Map<number, RouteTrack>;
  visibleRoutes: Set<number> | null;
}) {
  const map = useMap();
  const visibleRef = useRef(visibleRoutes);
  useEffect(() => {
    visibleRef.current = visibleRoutes;
  }, [visibleRoutes]);

  useEffect(() => {
    type Drawn = {
      marker: L.Marker;
      glide: Glide;
      t0: number;
      /** Where the bus is drawn now, and (on route) how far along the loop. */
      shown: LatLng;
      shownS?: number;
      at: number;
      routeId: number;
      heading: number;
      angle?: number;
      moving: boolean;
    };
    const drawn = new Map<number, Drawn>();
    let raf = 0;

    // Where a fix lands: on the route line when it's close to it.
    const place = (routeId: number, p: LatLng, heading: number, moving: boolean, hint?: number) => {
      const track = tracks.get(routeId);
      if (!track) return null;
      const hit = project(track, p, { heading, moving, hint });
      return hit.dist <= ON_LINE_M ? { track, s: hit.s } : null;
    };

    const turn = (d: Drawn, heading: number) => {
      const dir = d.marker.getElement()?.querySelector<HTMLElement>('.rf-bus-dir');
      if (!dir) return;
      // Turn the arrow the short way round.
      const next = d.angle === undefined ? heading : d.angle + ((((heading - d.angle) % 360) + 540) % 360) - 180;
      if (d.angle !== undefined && Math.abs(next - d.angle) < 1) return;
      d.angle = next;
      dir.style.transform = `rotate(${next}deg)`;
    };

    const sync = () => {
      const now = performance.now();
      for (const [id, t] of live.tracks) {
        const target = { lat: t.next.lat, lng: t.next.lng };
        const moving = t.next.speed > 2;
        let d = drawn.get(id);
        if (!d || t.next.at !== d.at || d.routeId !== t.routeId) {
          const rerouted = d && d.routeId !== t.routeId;
          const on = place(t.routeId, target, t.next.heading, moving, rerouted ? undefined : d?.shownS);
          let glide: Glide;
          if (!d || rerouted) {
            glide = on ? { kind: 'route', track: on.track, s0: on.s, s1: on.s } : { kind: 'free', from: target, to: target };
          } else if (on && d.shownS !== undefined && d.glide.kind === 'route' && d.glide.track === on.track) {
            // Forward along the loop; a few meters back is GPS jitter; anything
            // else (a jump across campus) is drawn at once.
            const ahead = forwardGap(on.track, d.shownS, on.s);
            const back = on.track.total - ahead;
            if (ahead <= 600) glide = { kind: 'route', track: on.track, s0: d.shownS, s1: d.shownS + ahead };
            else if (back <= 40) glide = { kind: 'route', track: on.track, s0: d.shownS, s1: d.shownS - back };
            else glide = { kind: 'route', track: on.track, s0: on.s, s1: on.s };
          } else if (on) {
            // Rejoining the route: start from the nearest spot to where it's drawn.
            const from = place(t.routeId, d.shown, t.next.heading, moving);
            glide =
              from && metersBetween(d.shown, target) <= SNAP_M && forwardGap(on.track, from.s, on.s) <= 600
                ? { kind: 'route', track: on.track, s0: from.s, s1: from.s + forwardGap(on.track, from.s, on.s) }
                : { kind: 'route', track: on.track, s0: on.s, s1: on.s };
          } else {
            const far = metersBetween(d.shown, target) > SNAP_M;
            glide = { kind: 'free', from: far ? target : d.shown, to: target };
          }
          if (!d) {
            const marker = L.marker([target.lat, target.lng], {
              icon: busIcon(routeColor(t.routeId), t.name),
              zIndexOffset: 1000,
              keyboard: false,
            });
            marker.bindTooltip('', { direction: 'top', offset: [0, -20] });
            marker.addTo(map);
            d = { marker, glide, t0: now, shown: target, at: t.next.at, routeId: t.routeId, heading: t.next.heading, moving };
            drawn.set(id, d);
          } else {
            if (rerouted) {
              d.marker.setIcon(busIcon(routeColor(t.routeId), t.name));
              d.angle = undefined;
            }
            d.glide = glide;
            d.t0 = now;
            d.at = t.next.at;
            d.routeId = t.routeId;
          }
          d.heading = t.next.heading;
          d.moving = moving;
          draw(d, now);
        }
        const info = ROUTE_INFO[t.routeId];
        const mph = Math.round(t.next.speed);
        d.marker.setTooltipContent(
          `<b>${info?.short ?? 'Shuttle'}</b> · bus ${t.name}<br/>${mph > 1 ? `Moving, ${mph} mph` : 'Stopped'}${t.onRoute ? '' : ' · off route'}`,
        );
        const show = !visibleRef.current || visibleRef.current.has(t.routeId);
        const el = d.marker.getElement();
        if (el) el.style.display = show ? '' : 'none';
      }
      for (const [id, d] of drawn) {
        if (!live.tracks.has(id)) {
          d.marker.remove();
          drawn.delete(id);
        }
      }
    };

    // Moves one bus to where it should be at `now`. Returns false once it has arrived.
    function draw(d: Drawn, now: number) {
      const k = Math.min(1, (now - d.t0) / GLIDE_MS);
      const g = d.glide;
      if (g.kind === 'route') {
        const s = g.s0 + (g.s1 - g.s0) * k;
        if (d.shownS === s && k >= 1) return false;
        const p = pointAt(g.track, s);
        d.shownS = s;
        d.shown = { lat: p.lat, lng: p.lng };
        d.marker.setLatLng([p.lat, p.lng]);
        // On the line the arrow points the way the route runs there; a parked bus keeps its last heading.
        turn(d, g.s1 > g.s0 ? p.bearing : g.s1 < g.s0 ? (p.bearing + 180) % 360 : d.moving ? p.bearing : d.heading);
      } else {
        if (k >= 1 && d.shown === g.to) return false;
        const p = k >= 1 ? g.to : { lat: g.from.lat + (g.to.lat - g.from.lat) * k, lng: g.from.lng + (g.to.lng - g.from.lng) * k };
        d.shown = p;
        d.shownS = undefined;
        d.marker.setLatLng([p.lat, p.lng]);
        turn(d, d.heading);
      }
      return k < 1;
    }

    // The frame loop runs only while some bus is still gliding.
    const frame = (now: number) => {
      let busy = false;
      for (const d of drawn.values()) if (draw(d, now)) busy = true;
      raf = busy ? requestAnimationFrame(frame) : 0;
    };
    const wake = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };

    sync();
    wake();
    const off = live.subscribe(() => {
      sync();
      wake();
    });
    return () => {
      off();
      cancelAnimationFrame(raf);
      for (const d of drawn.values()) d.marker.remove();
      drawn.clear();
    };
  }, [map, live, routeColor, tracks]);

  return null;
}

/** Frames all routes at first, or one route when it's picked. */
function Frame({ lines, focus }: { lines: Map<number, LatLng[]>; focus?: number }) {
  const map = useMap();
  const first = useRef(true);
  useEffect(() => {
    const pts = focus !== undefined ? lines.get(focus) : [...lines.values()].flat();
    if (!pts?.length) return;
    map.fitBounds(L.latLngBounds(pts.map((p) => [p.lat, p.lng] as L.LatLngTuple)), {
      padding: [30, 30],
      animate: !first.current,
      maxZoom: 17,
    });
    first.current = false;
  }, [map, lines, focus]);
  return null;
}

/** Hands the page a few map controls (resizing for the expand animation, wheel zoom, centering). */
function Handle({ onReady }: { onReady?: (h: ShuttleMapHandle) => void }) {
  const map = useMap();
  useEffect(() => {
    onReady?.({
      shifted(dx, dy) {
        // Keep the top-left corner's ground where it was, then slide the view
        // so what was under the old box is still under it on screen.
        map.invalidateSize({ pan: false, animate: false });
        if (dx || dy) map.panBy([-dx, -dy], { animate: false });
      },
      glide(dx, dy, ms) {
        map.panBy([-dx, -dy], { animate: true, duration: ms / 1000, easeLinearity: 0.2 });
      },
      wheelZoom(on) {
        if (on) map.scrollWheelZoom.enable();
        else map.scrollWheelZoom.disable();
      },
      centerOn(p, zoom) {
        map.setView([p.lat, p.lng], zoom ?? Math.max(map.getZoom(), 17), { animate: true });
      },
    });
  }, [map, onReady]);
  return null;
}

const GOLD = '#F2B705';

const minutes = (s: number) => (s < 60 ? 'Arriving' : `${Math.round(s / 60)} min`);

export const ShuttleMap = memo(function ShuttleMap({
  live,
  showRoutes,
  enabled,
  focus,
  height,
  userFix,
  compass,
  target,
  walkPath,
  onPickStop,
  onReady,
}: ShuttleMapProps) {
  const routes: ShuttleRoute[] = live.routes;
  const [frameListeners] = useState(() => new Set<FrameListener>());
  // Decoded once per route line: O(P) points in all.
  const lines = useMemo(() => new Map(routes.map((r) => [r.id, decodePolyline(r.line)])), [routes]);
  // Each route line flattened once for snapping buses onto it: O(P).
  const routeTracks = useMemo(() => new Map([...lines].map(([id, pts]) => [id, buildTrack(pts)])), [lines]);
  const colorOf = useMemo(() => {
    const m = new Map(routes.map((r) => [r.id, r.color]));
    return (id: number) => m.get(id) ?? colors.keaney;
  }, [routes]);
  // Stops shared by several routes are drawn once: a hash map keyed by stop.
  const stops = useMemo(() => {
    const m = new Map<number, { name: string; lat: number; lng: number; serves: { routeId: number; routeStopId: number }[] }>();
    for (const r of routes)
      for (const s of r.stops) {
        const e = m.get(s.stopId) ?? { name: s.name, lat: s.lat, lng: s.lng, serves: [] };
        e.serves.push({ routeId: r.id, routeStopId: s.id });
        m.set(s.stopId, e);
      }
    return [...m.entries()];
  }, [routes]);
  const visible = showRoutes ? enabled : new Set<number>();
  const busFilter = showRoutes && enabled.size < routes.length ? enabled : null;

  return (
    // The map sits inside a long page: the mouse wheel scrolls the page, not the
    // map (zoom with the buttons, a pinch or a double-click).
    <MapContainer
      center={[41.4875, -71.531]}
      zoom={15}
      zoomControl={false}
      scrollWheelZoom={false}
      style={{ width: '100%', height: '100%', minHeight: height }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · shuttle data: TransLoc'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />
      <ZoomControl position="bottomright" />
      <Frame lines={lines} focus={focus} />
      {routes
        .filter((r) => visible.has(r.id))
        .map((r) => (
          <Polyline
            key={`c${r.id}`}
            positions={lines.get(r.id)!.map((p) => [p.lat, p.lng] as L.LatLngTuple)}
            pathOptions={{ color: colors.navy, weight: 9, opacity: 0.28, lineJoin: 'round' }}
          />
        ))}
      {routes
        .filter((r) => visible.has(r.id))
        .map((r) => (
          <Polyline
            key={r.id}
            positions={lines.get(r.id)!.map((p) => [p.lat, p.lng] as L.LatLngTuple)}
            pathOptions={{ color: r.color, weight: 5, opacity: 0.95, lineJoin: 'round' }}
          />
        ))}
      {showRoutes &&
        stops
          .filter(([, s]) => s.serves.some((x) => visible.has(x.routeId)))
          .map(([id, s]) => (
            <CircleMarker
              key={id}
              center={[s.lat, s.lng]}
              radius={5}
              pathOptions={{ color: colors.navy, weight: 2, fillColor: '#fff', fillOpacity: 1 }}
            >
              <Popup>
                <div style={{ minWidth: 180 }}>
                  <div style={{ fontWeight: 800, color: colors.navy, marginBottom: 4 }}>{s.name}</div>
                  {s.serves
                    .filter((x) => visible.has(x.routeId))
                    .map((x) => {
                      const next = live.arrivals.get(x.routeStopId);
                      return (
                        <div key={x.routeStopId} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, marginTop: 2 }}>
                          <span
                            style={{
                              width: 10,
                              height: 10,
                              borderRadius: 5,
                              background: colorOf(x.routeId),
                              display: 'inline-block',
                              border: '1px solid #041E42',
                            }}
                          />
                          <span style={{ flex: 1 }}>{ROUTE_INFO[x.routeId]?.short ?? 'Shuttle'}</span>
                          <b>{next ? next.slice(0, 2).map(minutes).join(', ') : 'No bus due'}</b>
                        </div>
                      );
                    })}
                  {onPickStop && (
                    <button
                      type="button"
                      onClick={() => onPickStop(id)}
                      style={{
                        marginTop: 8,
                        width: '100%',
                        border: 0,
                        borderRadius: 999,
                        padding: '6px 10px',
                        background: colors.navy,
                        color: '#fff',
                        font: '800 12px system-ui',
                        cursor: 'pointer',
                      }}
                    >
                      Departures here
                    </button>
                  )}
                </div>
              </Popup>
            </CircleMarker>
          ))}
      {walkPath && walkPath.length > 1 && (
        <Polyline
          positions={walkPath.map((p) => [p.lat, p.lng] as L.LatLngTuple)}
          pathOptions={{ color: '#1F5FD1', weight: 4, opacity: 0.9, dashArray: '2 8', lineCap: 'round' }}
        />
      )}
      {target?.outline && (
        <Polygon
          positions={target.outline.map((p) => [p.lat, p.lng] as L.LatLngTuple)}
          pathOptions={{ color: GOLD, weight: 3, fillColor: GOLD, fillOpacity: 0.18 }}
        />
      )}
      {target && (
        <CircleMarker
          center={[target.lat, target.lng]}
          radius={target.kind === 'stop' ? 11 : 7}
          pathOptions={{ color: GOLD, weight: 4, fillColor: colors.navy, fillOpacity: target.kind === 'stop' ? 0.9 : 0 }}
        >
          <Tooltip permanent direction="top" offset={[0, -12]}>
            <b>{target.kind === 'stop' ? 'Your stop' : 'You’re here'}</b> · {target.name}
          </Tooltip>
        </CircleMarker>
      )}
      <Buses live={live} routeColor={colorOf} tracks={routeTracks} visibleRoutes={busFilter} />
      {userFix && <LiveUser fix={userFix} follow={false} bottomInset={0} frameListeners={frameListeners} compass={compass} />}
      <Handle onReady={onReady} />
    </MapContainer>
  );
});
