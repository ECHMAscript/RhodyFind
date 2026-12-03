import { memo, useEffect, useMemo, useRef } from 'react';
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, ZoomControl, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ROUTE_INFO, decodePolyline, type ShuttleRoute } from '@/data/shuttle';
import type { LatLng } from '@/lib/geo';
import type { ShuttleLive } from '@/lib/shuttleLive';
import { colors } from '@/theme';
import type { ShuttleMapProps } from './types';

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

/**
 * The buses, drawn straight through Leaflet (no React re-render per frame).
 * Markers mirror the live hash map: one per vehicle, made when it appears and
 * removed when it's gone, so the per-frame work is O(V).
 */
function Buses({ live, routeColor, visibleRoutes }: { live: ShuttleLive; routeColor: (id: number) => string; visibleRoutes: Set<number> | null }) {
  const map = useMap();
  const visibleRef = useRef(visibleRoutes);
  useEffect(() => {
    visibleRef.current = visibleRoutes;
  }, [visibleRoutes]);

  useEffect(() => {
    type Drawn = { marker: L.Marker; from: LatLng; to: LatLng; t0: number; shown: LatLng; at: number; routeId: number; angle?: number };
    const drawn = new Map<number, Drawn>();
    let raf = 0;

    const sync = () => {
      const now = performance.now();
      for (const [id, t] of live.tracks) {
        const target = { lat: t.next.lat, lng: t.next.lng };
        let d = drawn.get(id);
        if (!d) {
          const marker = L.marker([target.lat, target.lng], { icon: busIcon(routeColor(t.routeId), t.name), zIndexOffset: 1000, keyboard: false });
          marker.bindTooltip('', { direction: 'top', offset: [0, -20] });
          marker.addTo(map);
          d = { marker, from: target, to: target, t0: now, shown: target, at: t.next.at, routeId: t.routeId };
          drawn.set(id, d);
        } else if (t.next.at !== d.at) {
          d.at = t.next.at;
          const far = metersBetween(d.shown, target) > SNAP_M;
          d.from = far ? target : d.shown;
          d.to = target;
          d.t0 = now;
        }
        if (d.routeId !== t.routeId) {
          d.routeId = t.routeId;
          d.marker.setIcon(busIcon(routeColor(t.routeId), t.name));
          d.angle = undefined;
        }
        const info = ROUTE_INFO[t.routeId];
        const mph = Math.round(t.next.speed);
        d.marker.setTooltipContent(
          `<b>${info?.short ?? 'Shuttle'}</b> · bus ${t.name}<br/>${mph > 1 ? `Moving, ${mph} mph` : 'Stopped'}${t.onRoute ? '' : ' · off route'}`,
        );
        // Turn the arrow the short way round.
        const dir = d.marker.getElement()?.querySelector<HTMLElement>('.rf-bus-dir');
        if (dir) {
          const prev = d.angle;
          const next = prev === undefined ? t.next.heading : prev + ((((t.next.heading - prev) % 360) + 540) % 360) - 180;
          d.angle = next;
          dir.style.transform = `rotate(${next}deg)`;
        }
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

    const frame = (now: number) => {
      for (const d of drawn.values()) {
        const k = Math.min(1, (now - d.t0) / GLIDE_MS);
        if (k >= 1 && d.shown === d.to) continue;
        const p = k >= 1 ? d.to : { lat: d.from.lat + (d.to.lat - d.from.lat) * k, lng: d.from.lng + (d.to.lng - d.from.lng) * k };
        d.shown = p;
        d.marker.setLatLng([p.lat, p.lng]);
      }
      raf = requestAnimationFrame(frame);
    };

    sync();
    const off = live.subscribe(sync);
    raf = requestAnimationFrame(frame);
    return () => {
      off();
      cancelAnimationFrame(raf);
      for (const d of drawn.values()) d.marker.remove();
      drawn.clear();
    };
  }, [map, live, routeColor]);

  return null;
}

/** Frames all routes at first, or one route when it's picked. */
function Frame({ lines, focus }: { lines: Map<number, LatLng[]>; focus?: number }) {
  const map = useMap();
  const first = useRef(true);
  useEffect(() => {
    const pts = focus !== undefined ? lines.get(focus) : [...lines.values()].flat();
    if (!pts?.length) return;
    map.fitBounds(L.latLngBounds(pts.map((p) => [p.lat, p.lng] as L.LatLngTuple)), { padding: [30, 30], animate: !first.current, maxZoom: 17 });
    first.current = false;
  }, [map, lines, focus]);
  return null;
}

const minutes = (s: number) => (s < 60 ? 'Arriving' : `${Math.round(s / 60)} min`);

export const ShuttleMap = memo(function ShuttleMap({ live, showRoutes, enabled, focus, height }: ShuttleMapProps) {
  const routes: ShuttleRoute[] = live.routes;
  // Decoded once per route line: O(P) points in all.
  const lines = useMemo(() => new Map(routes.map((r) => [r.id, decodePolyline(r.line)])), [routes]);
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
    <MapContainer center={[41.4875, -71.531]} zoom={15} zoomControl={false} scrollWheelZoom={false} style={{ width: '100%', height }}>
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
          <Polyline key={`c${r.id}`} positions={lines.get(r.id)!.map((p) => [p.lat, p.lng] as L.LatLngTuple)} pathOptions={{ color: colors.navy, weight: 9, opacity: 0.28, lineJoin: 'round' }} />
        ))}
      {routes
        .filter((r) => visible.has(r.id))
        .map((r) => (
          <Polyline key={r.id} positions={lines.get(r.id)!.map((p) => [p.lat, p.lng] as L.LatLngTuple)} pathOptions={{ color: r.color, weight: 5, opacity: 0.95, lineJoin: 'round' }} />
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
                          <span style={{ width: 10, height: 10, borderRadius: 5, background: colorOf(x.routeId), display: 'inline-block', border: '1px solid #041E42' }} />
                          <span style={{ flex: 1 }}>{ROUTE_INFO[x.routeId]?.short ?? 'Shuttle'}</span>
                          <b>{next ? next.slice(0, 2).map(minutes).join(', ') : 'No bus due'}</b>
                        </div>
                      );
                    })}
                </div>
              </Popup>
            </CircleMarker>
          ))}
      <Buses live={live} routeColor={colorOf} visibleRoutes={busFilter} />
    </MapContainer>
  );
});
