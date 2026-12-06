import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, Marker, Polygon, TileLayer, Tooltip, ZoomControl, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MaterialCommunityIcons } from '@/components/Icon';
import { CATEGORY_META, LOCATION_BY_ID, URI_CENTER, type CampusLocation, type IconName } from '@/data/locations';
import { PARKING_AREAS, PARKING_KIND_META, type ParkingArea } from '@/data/parking';
import { colors } from '@/theme';
import { haversineMeters, type LatLng } from '@/lib/geo';
import { LiveUser, type FrameListener } from './LiveUser.web';
import { RouteReveal } from './RouteReveal.web';
import type { CampusMapProps } from './types';

// Leaflet markers are plain HTML, so the icons are drawn with the same
// MaterialCommunityIcons font the rest of the app uses (loaded in _layout).
function glyph(name: IconName, size: number, color: string) {
  const code = (MaterialCommunityIcons.glyphMap as Record<string, number>)[name];
  return `<span style="font-family:material-community;font-size:${size}px;line-height:1;color:${color}">${String.fromCodePoint(code)}</span>`;
}

// react-leaflet compares props by reference and rebuilds a marker's DOM when
// it gets a new icon object, so icons are created once and reused.
const badgeIcons = new Map<string, L.DivIcon>();

function badgeIcon(name: IconName, major: boolean) {
  const key = `${name}:${major}`;
  let icon = badgeIcons.get(key);
  if (!icon) {
    const d = major ? 38 : 30;
    const bg = major ? colors.navy : colors.white;
    const fg = major ? colors.white : colors.navy;
    icon = L.divIcon({
      className: '',
      iconSize: [d, d],
      iconAnchor: [d / 2, d / 2],
      html: `<div style="width:${d}px;height:${d}px;border-radius:50%;background:${bg};border:2px solid ${colors.navy};display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(4,30,66,.25)">${glyph(name, major ? 20 : 16, fg)}</div>`,
    });
    badgeIcons.set(key, icon);
  }
  return icon;
}

function pinIcon(color: string) {
  return L.divIcon({
    className: '',
    iconSize: [36, 36],
    iconAnchor: [18, 34],
    html: `<div style="filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))">${glyph('map-marker', 36, color)}</div>`,
  });
}

const TOOLTIP_OFFSET: Record<string, L.PointTuple> = { top: [0, -14], bottom: [0, 14], left: [-14, 0], right: [14, 0] };

const PlaceMarker = memo(function PlaceMarker({
  place,
  onPress,
  dimmed = false,
  labeled = false,
}: {
  place: CampusLocation;
  onPress?: (place: CampusLocation) => void;
  /** A route is on the map and this place isn't on it: fade it and drop its label. */
  dimmed?: boolean;
  /** Show the name even though it isn't a major place (parking lots while they're highlighted). */
  labeled?: boolean;
}) {
  const position = useMemo<L.LatLngTuple>(() => [place.lat, place.lng], [place.lat, place.lng]);
  const handlers = useMemo(() => ({ click: () => onPress?.(place) }), [onPress, place]);
  const side = place.labelSide ?? 'top';
  const permanent = (!!place.major || labeled) && !dimmed;
  return (
    <Marker
      position={position}
      icon={badgeIcon(place.icon ?? CATEGORY_META[place.category].icon, !!place.major)}
      eventHandlers={handlers}
      zIndexOffset={permanent ? (labeled ? 200 : 100) : 0}
      opacity={dimmed ? 0.4 : 1}
    >
      {/* Keyed so the label is rebuilt when it switches between always-on and hover-only. */}
      <Tooltip key={String(permanent)} direction={side} offset={TOOLTIP_OFFSET[side]} permanent={permanent}>
        {place.name}
      </Tooltip>
    </Marker>
  );
});

const toTuple = (p: LatLng): L.LatLngTuple => [p.lat, p.lng];

type Box = { x: number; y: number; w: number; h: number };
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Which places' names fit on screen without covering one another, at the
 * current zoom: each label in turn is kept if its box (and its pin) is clear
 * of those already kept. The rest show their name on hover; zooming in makes
 * room for more. O(n²) over the shown places, redone after each zoom or pan.
 */
function useLabelsThatFit(
  places: CampusLocation[],
  enabled: boolean,
  framing: L.LatLngTuple[],
  bottomInset: number,
): Set<string> | undefined {
  const map = useMap();
  const [fit, setFit] = useState<Set<string>>();
  const inset = useRef(bottomInset);
  useEffect(() => {
    inset.current = bottomInset;
  }, [bottomInset]);
  useEffect(() => {
    if (!enabled) return;
    let frame = 0;
    // Where each place will be on screen, in a given view.
    const measure = (view?: { center: L.LatLng; zoom: number }) => {
      const half = map.getSize().divideBy(2);
      const at = (p: CampusLocation) =>
        view
          ? map.project([p.lat, p.lng], view.zoom).subtract(map.project(view.center, view.zoom)).add(half)
          : map.latLngToContainerPoint([p.lat, p.lng]);
      const points = places.map(at);
      const kept: Box[] = [];
      const ids = new Set<string>();
      // Pins first, so no label covers another place's pin.
      for (const pt of points) kept.push({ x: pt.x - 15, y: pt.y - 15, w: 30, h: 30 });
      places.forEach((p, i) => {
        const pt = points[i];
        const w = p.name.length * 6.6 + 16;
        const h = 24;
        const side = p.labelSide ?? 'top';
        const box =
          side === 'bottom'
            ? { x: pt.x - w / 2, y: pt.y + 14, w, h }
            : side === 'left'
              ? { x: pt.x - 14 - w, y: pt.y - h / 2, w, h }
              : side === 'right'
                ? { x: pt.x + 14, y: pt.y - h / 2, w, h }
                : { x: pt.x - w / 2, y: pt.y - 14 - h, w, h };
        // Clear of every pin but its own, and of every label kept so far.
        if (kept.some((b, j) => j !== i && overlaps(box, b))) return;
        kept.push(box);
        ids.add(p.id);
      });
      // Only re-render the pins when the set of names changes.
      setFit((old) => (old && old.size === ids.size && [...ids].every((id) => old.has(id)) ? old : ids));
    };
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => measure());
    };
    // New places, or a new framing: work out the names for the view the
    // camera is heading to, now, so they appear with the pins instead of
    // after the zoom-and-pan animation ends.
    measure(framing.length ? fitTarget(map, framing, inset.current) : undefined);
    map.on('zoomend moveend resize', later);
    return () => {
      cancelAnimationFrame(frame);
      map.off('zoomend moveend resize', later);
    };
  }, [map, places, enabled, framing]);
  return enabled ? fit : undefined;
}

/** The places' pins, with the names that fit shown when every name is wanted. */
function PlacePins({
  places,
  onPress,
  labelPlaces,
  showParking,
  hasRoute,
  fromId,
  toId,
  framing,
  bottomInset,
}: {
  framing: L.LatLngTuple[];
  bottomInset: number;
  places: CampusLocation[];
  onPress?: (place: CampusLocation) => void;
  labelPlaces: boolean;
  showParking: boolean;
  hasRoute: boolean;
  fromId?: string;
  toId?: string;
}) {
  const fit = useLabelsThatFit(places, labelPlaces, framing, bottomInset);
  return (
    <>
      {places.map((p) => (
        <PlaceMarker
          key={p.id}
          place={p}
          onPress={onPress}
          dimmed={showParking ? p.category !== 'parking' : hasRoute && p.id !== fromId && p.id !== toId}
          labeled={labelPlaces ? !!fit?.has(p.id) : showParking && p.category === 'parking'}
        />
      ))}
    </>
  );
}

/**
 * One parking lot's outline, filled in the color of who can park there. The
 * lots RhodyFind lists are drawn bolder and open their page when tapped.
 */
const ParkingShape = memo(function ParkingShape({ area, onPress }: { area: ParkingArea; onPress?: (place: CampusLocation) => void }) {
  const positions = useMemo(() => area.outline.map(toTuple), [area]);
  const place = area.lot ? LOCATION_BY_ID[area.lot] : undefined;
  const meta = PARKING_KIND_META[area.kind];
  const style = useMemo<L.PathOptions>(
    () => ({ color: meta.color, weight: place ? 3 : 1.5, opacity: 0.9, fillColor: meta.color, fillOpacity: place ? 0.4 : 0.22 }),
    [meta.color, place],
  );
  const handlers = useMemo(() => ({ click: () => place && onPress?.(place) }), [place, onPress]);
  const name = place?.name ?? area.name ?? (area.ref ? `Lot ${area.ref}` : 'Parking lot');
  return (
    <Polygon positions={positions} pathOptions={style} eventHandlers={handlers} bubblingMouseEvents={false}>
      <Tooltip sticky>
        <b>{name}</b>
        {area.ref && place ? ` (lot ${area.ref})` : ''}
        <br />
        {meta.label}
      </Tooltip>
    </Polygon>
  );
});

/**
 * How the map frames a set of points. Padding scales with the map: 60 px on a
 * big screen, about 24 px on a phone's map strip, so a short route isn't
 * framed far away. The top gets room for the pins, which stand about 34 px
 * above their point.
 */
function fitOptions(map: L.Map, count: number, bottomInset: number): L.FitBoundsOptions {
  const size = map.getSize();
  const pad = Math.round(Math.max(20, Math.min(60, Math.min(size.x, size.y) * 0.07)));
  return { paddingTopLeft: [pad, pad + 30], paddingBottomRight: [pad, pad + bottomInset], maxZoom: count > 1 ? 18 : 17 };
}

/** The view fitting these points will end on (Leaflet's own calculation), before the camera gets there. */
function fitTarget(map: L.Map, points: L.LatLngTuple[], bottomInset: number): { center: L.LatLng; zoom: number } {
  const internal = map as unknown as {
    _getBoundsCenterZoom: (b: L.LatLngBounds, o: L.FitBoundsOptions) => { center: L.LatLng; zoom: number };
  };
  return internal._getBoundsCenterZoom(L.latLngBounds(points), fitOptions(map, points.length, bottomInset));
}

function FitBounds({ points, bottomInset }: { points: L.LatLngTuple[]; bottomInset: number }) {
  const map = useMap();
  // Read when fitting, so a changing inset doesn't refit the map by itself.
  const inset = useRef(bottomInset);
  useEffect(() => {
    inset.current = bottomInset;
  }, [bottomInset]);
  useEffect(() => {
    if (!points.length) return;
    map.fitBounds(L.latLngBounds(points), { ...fitOptions(map, points.length, inset.current), animate: true });
  }, [map, points]);
  // The map's container can resize (the mobile layout, or a phone browser's
  // toolbar sliding away). Resizing redraws the route, so never mid-zoom:
  // that would draw it at the in-between zoom, off the road.
  useEffect(() => {
    let zooming = false;
    let resized = false;
    const onZoomStart = () => {
      zooming = true;
    };
    const onZoomEnd = () => {
      zooming = false;
      if (resized) {
        resized = false;
        map.invalidateSize();
      }
    };
    map.on('zoomstart', onZoomStart);
    map.on('zoomend', onZoomEnd);
    const ro = new ResizeObserver(() => {
      if (zooming) resized = true;
      else map.invalidateSize();
    });
    ro.observe(map.getContainer());
    return () => {
      ro.disconnect();
      map.off('zoomstart', onZoomStart);
      map.off('zoomend', onZoomEnd);
    };
  }, [map]);
  // Keep the zoom buttons and map credits above whatever covers the bottom.
  useEffect(() => {
    map
      .getContainer()
      .querySelectorAll<HTMLElement>('.leaflet-bottom')
      .forEach((el) => {
        el.style.bottom = `${bottomInset}px`;
      });
  }, [map, bottomInset]);
  return null;
}

/**
 * A route line that never redraws mid-zoom. While a zoom (a pinch, or an
 * animated zoom) is in progress Leaflet stretches the drawn line with a CSS
 * transform; redrawing it then (a new GPS fix trims the route) draws it at the
 * in-between zoom and stretches it again, so it slides off the road until the
 * zoom ends. New points that arrive mid-zoom are applied when the zoom ends.
 */
function RouteLine({
  positions,
  pathOptions,
  trimTo,
}: {
  positions: L.LatLngTuple[];
  pathOptions: L.PathOptions;
  /**
   * While navigating: the live dot's frame listeners. The line is then cut at
   * the dot's spot on it every frame, so no route is left behind the user
   * between GPS fixes (which only arrive about once a second).
   */
  trimTo?: Set<FrameListener>;
}) {
  const map = useMap();
  const [line] = useState(() => L.polyline([], pathOptions));
  const zooming = useRef(false);
  const pending = useRef<L.LatLngTuple[] | null>(null);
  const current = useRef(positions);
  const lastCut = useRef<{ index: number; point: LatLng } | null>(null);

  useEffect(() => {
    line.addTo(map);
    const onZoomStart = () => {
      zooming.current = true;
    };
    const onZoomEnd = () => {
      zooming.current = false;
      if (pending.current) {
        line.setLatLngs(pending.current);
        pending.current = null;
      }
    };
    map.on('zoomstart', onZoomStart);
    map.on('zoomend', onZoomEnd);
    return () => {
      map.off('zoomstart', onZoomStart);
      map.off('zoomend', onZoomEnd);
      line.remove();
    };
  }, [map, line]);

  useEffect(() => {
    line.setStyle(pathOptions);
  }, [line, pathOptions]);

  useEffect(() => {
    current.current = positions;
    lastCut.current = null;
    if (zooming.current) pending.current = positions;
    else {
      pending.current = null;
      line.setLatLngs(positions);
    }
  }, [line, positions]);

  useEffect(() => {
    if (!trimTo) return;
    const onFrame = (p: LatLng) => {
      // Never redraw mid-zoom (see above); the next frame after it catches up.
      if (zooming.current || pending.current) return;
      const pts = current.current;
      const cut = cutAtUser(pts, p);
      if (!cut) return;
      const prev = lastCut.current;
      // Skip changes too small to see (well under a pixel at street zoom).
      if (prev && prev.index === cut.index && haversineMeters(prev.point, cut.point) < 0.3) return;
      lastCut.current = cut;
      line.setLatLngs([[cut.point.lat, cut.point.lng], ...pts.slice(cut.index + 1)]);
    };
    trimTo.add(onFrame);
    return () => {
      trimTo.delete(onFrame);
      // No longer following: show the whole line again.
      lastCut.current = null;
      if (!zooming.current) line.setLatLngs(current.current);
    };
  }, [trimTo, line]);

  return null;
}

// How far along the line to look for the user (segments), and how far off it
// they can be before the line is left alone (they're off route).
const TRIM_SEGMENTS = 16;
const TRIM_MAX_METERS = 40;

/**
 * Where to cut a route line so it starts at the user: the closest point to `p`
 * on the line's first few segments, and the segment it's on. Null when the
 * user isn't near the line.
 */
function cutAtUser(pts: L.LatLngTuple[], p: LatLng): { index: number; point: LatLng } | null {
  if (pts.length < 2) return null;
  // Flat x/y in meters around p; plenty accurate over a few hundred meters.
  const kx = 111320 * Math.cos((p.lat * Math.PI) / 180);
  const ky = 110540;
  let best: { index: number; point: LatLng; d2: number } | null = null;
  const last = Math.min(pts.length - 2, TRIM_SEGMENTS - 1);
  for (let i = 0; i <= last; i++) {
    const ax = (pts[i][1] - p.lng) * kx;
    const ay = (pts[i][0] - p.lat) * ky;
    const bx = (pts[i + 1][1] - p.lng) * kx;
    const by = (pts[i + 1][0] - p.lat) * ky;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
    const x = ax + t * dx;
    const y = ay + t * dy;
    const d2 = x * x + y * y;
    if (!best || d2 < best.d2) best = { index: i, point: { lat: p.lat + y / ky, lng: p.lng + x / kx }, d2 };
  }
  return best && best.d2 <= TRIM_MAX_METERS * TRIM_MAX_METERS ? best : null;
}

const NO_POINTS: L.LatLngTuple[] = [];
const FROM_PIN = pinIcon(colors.keaney);
const TO_PIN = pinIcon(colors.danger);
const ROUTE_STYLE: L.PathOptions = { color: '#1F5FD1', weight: 6, opacity: 0.85, lineCap: 'round', lineJoin: 'round' };
const ROUTE_DIM_STYLE: L.PathOptions = { ...ROUTE_STYLE, opacity: 0.35 };
const ROUTE_HIDDEN_STYLE: L.PathOptions = { ...ROUTE_STYLE, opacity: 0 };
const HIGHLIGHT_STYLE: L.PathOptions = { color: colors.navy, weight: 8, opacity: 1, lineCap: 'round', lineJoin: 'round' };

export const CampusMap = memo(function CampusMap({
  places,
  from,
  to,
  onPlacePress,
  route,
  highlight,
  userFix,
  follow = false,
  fitTo,
  onUserPan,
  bottomInset = 0,
  trimRouteToUser = false,
  showParking = false,
  labelPlaces = false,
  compass,
  revealMode,
  snapTo,
}: CampusMapProps) {
  // While a new route draws itself in, the reveal draws its own copy of the line.
  const [revealing, setRevealing] = useState(false);
  const [frameListeners] = useState(() => new Set<FrameListener>());
  const trimTo = trimRouteToUser && userFix ? frameListeners : undefined;
  const fromPos = useMemo<L.LatLngTuple | undefined>(() => from && [from.lat, from.lng], [from?.lat, from?.lng]);
  const toPos = useMemo<L.LatLngTuple | undefined>(() => to && [to.lat, to.lng], [to?.lat, to?.lng]);
  const path = useMemo(() => (route ? route.map(toTuple) : fromPos && toPos ? [fromPos, toPos] : undefined), [route, fromPos, toPos]);
  const highlightPath = useMemo(() => highlight?.map(toTuple), [highlight]);
  const hasRoute = !!route;
  const frame = useMemo(
    () => (fitTo ? fitTo.map(toTuple) : ([fromPos, toPos].filter(Boolean) as L.LatLngTuple[])),
    [fitTo, fromPos, toPos],
  );
  // Lines are drawn a full screen beyond each edge (Leaflet's default is 10%),
  // so zooming out doesn't show the route cut off at the old screen edge.
  const [renderer] = useState(() => L.svg({ padding: 1 }));

  return (
    <MapContainer
      center={[URI_CENTER.lat, URI_CENTER.lng]}
      zoom={16}
      zoomControl={false}
      renderer={renderer}
      // Quarter-step zoom, so a route can be framed tightly instead of
      // dropping a whole level when it's slightly too big; the zoom
      // buttons still move a full level.
      zoomSnap={0.25}
      zoomDelta={1}
      wheelPxPerZoomLevel={120}
      style={{ width: '100%', height: '100%' }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />
      <ZoomControl position="bottomright" />
      <FitBounds points={follow && userFix ? NO_POINTS : frame} bottomInset={bottomInset} />

      {showParking && PARKING_AREAS.map((a) => <ParkingShape key={a.id} area={a} onPress={onPlacePress} />)}

      <PlacePins
        places={places}
        onPress={onPlacePress}
        labelPlaces={labelPlaces}
        showParking={showParking}
        hasRoute={hasRoute}
        fromId={from?.id}
        toId={to?.id}
        framing={follow && userFix ? NO_POINTS : frame}
        bottomInset={bottomInset}
      />

      {path && (
        <RouteLine
          positions={path}
          pathOptions={revealing ? ROUTE_HIDDEN_STYLE : highlightPath ? ROUTE_DIM_STYLE : ROUTE_STYLE}
          trimTo={trimTo}
        />
      )}
      {path && revealMode && !trimTo && !highlightPath && (
        <RouteReveal positions={path} mode={revealMode} style={ROUTE_STYLE} destination={toPos} onActiveChange={setRevealing} />
      )}
      {highlightPath && <RouteLine positions={highlightPath} pathOptions={HIGHLIGHT_STYLE} trimTo={trimTo} />}
      {fromPos && <Marker position={fromPos} icon={FROM_PIN} zIndexOffset={1000} />}
      {toPos && <Marker position={toPos} icon={TO_PIN} zIndexOffset={1000} />}
      {userFix && (
        <LiveUser
          fix={userFix}
          follow={follow}
          onUserPan={onUserPan}
          bottomInset={bottomInset}
          frameListeners={frameListeners}
          compass={compass}
          snapTo={snapTo}
        />
      )}
    </MapContainer>
  );
});
