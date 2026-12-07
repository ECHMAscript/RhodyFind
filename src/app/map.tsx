import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { MaterialCommunityIcons } from '@/components/Icon';
import { router, useLocalSearchParams } from 'expo-router';
import { BottomSheet, SHEET_HANDLE_HEIGHT, sheetPeekHeight } from '@/components/BottomSheet';
import { PlaceThumb } from '@/components/PlaceThumb';
import { Header } from '@/components/Header';
import { LocationField } from '@/components/LocationField';
import { NavigationPanel } from '@/components/NavigationPanel';
import { TravelModes } from '@/components/TravelModes';
import { CampusMap } from '@/components/map/CampusMap';
import { LOCATION_BY_ID, type CampusLocation } from '@/data/locations';
import { LAYER_BY_ID, MAP_LAYERS, layerPlaces, type MapLayer } from '@/data/mapLayers';
import { menuFor } from '@/data/menus';
import { PARKING_BOUNDS, PARKING_KIND_META, type ParkingKind } from '@/data/parking';
import { prefetchDetails } from '@/data/places/store';
import { currentPosition, decodeEndpoint, encodeEndpoint, fromLocation, type Endpoint } from '@/lib/endpoints';
import {
  arrivalTime,
  bearingDeg,
  cumulativeMeters,
  distanceToPathMeters,
  formatMiles,
  haversineMeters,
  TRAVEL_MODES,
  type LatLng,
  type TravelMode,
} from '@/lib/geo';
import { buildSteps } from '@/lib/routing/directions';
import { findRoute, type Route } from '@/lib/routing/router';
import { findNearest } from '@/lib/search';
import { angleDelta } from '@/lib/heading';
import { requestCompassPermission, useCompass } from '@/lib/useCompass';
import { offCampusDistance } from '@/lib/campus';
import { useCurrentLocation } from '@/lib/useCurrentLocation';
import { useWatchPosition, type LiveFix } from '@/lib/useWatchPosition';
import { breakpoints, colors, radius, shadow } from '@/theme';

// How far the phone layout's panel overlaps the bottom of the map (its marginTop).
const PANEL_OVERLAP = 20;
const OFF_ROUTE_METERS = 30;
// On foot people are slow, so a 30 m limit took ~20 s to notice a wrong turn.
// Walking and skating use a tighter limit (still widened for fuzzy GPS)...
const OFF_ROUTE_METERS_ON_FOOT = 12;
const MAX_GPS_SLACK_ON_FOOT = 25;
// ...and also count as off the route when this far from it and heading away
// from it: more than DRIFT_DEG off the route's direction.
const DRIFT_METERS = 8;
const DRIFT_DEG = 45;
// The route's direction is taken toward a point this far ahead on it.
const ROUTE_HEADING_LOOKAHEAD_M = 8;
// The arrow lies along the route (steadier than GPS) while the direction of
// travel is within this of it; otherwise it shows where the user is really
// going, diagonals included.
const FOLLOW_ROUTE_DEG = 25;
// Arrived when this close along the route...
const ARRIVED_METERS = 20;
// ...or this close to the destination itself, in a straight line.
const ARRIVE_RADIUS = 25;
const ARRIVE_RADIUS_CAR = 50;
// How far ahead along the route a new fix is matched (more when moving fast).
const LOOKAHEAD_METERS = 300;
// Faster than this (m/s, about 18 mph) on a walking route: probably in a car.
const DRIVING_SPEED = 8;
const REROUTE_AFTER_FIXES = 2;
const REROUTE_COOLDOWN_MS = 3000;
// In a car or the shuttle a missed turn takes you 13+ m away every second, so
// waiting for 30 m and two fixes meant ~3 s of driving the wrong way. Vehicles
// use a tighter limit, count as off the route on the first fix that's both
// this far off and heading away from it (just past the turn), and reroute at once.
const OFF_ROUTE_METERS_VEHICLE = 20;
const MAX_GPS_SLACK_VEHICLE = 35;
const VEHICLE_DRIFT_METERS = 10;
const VEHICLE_DRIFT_DEG = 40;
const VEHICLE_MIN_SPEED = 3;
const REROUTE_COOLDOWN_VEHICLE_MS = 1200;
// Farther than this from the route, the user is clearly not on campus yet.
const FAR_AWAY_METERS = 1500;

/**
 * The direction of travel, when the user is moving fast enough for it to be
 * reliable. Walking is about 1.3 m/s, so on foot the bar is lower (the
 * heading is already fitted over several seconds of fixes, lib/heading.ts).
 */
function movingHeading(fix: LiveFix, mode: TravelMode): number | undefined {
  const minSpeed = mode === 'walk' || mode === 'skate' ? 0.6 : 1.5;
  return (fix.speed ?? 0) > minSpeed ? fix.heading : undefined;
}

/** Direction of a route at a point on it: toward the spot ROUTE_HEADING_LOOKAHEAD_M further along. */
function routeBearingAt(coords: LatLng[], point: LatLng, segment: number): number | undefined {
  let j = Math.min(segment + 1, coords.length - 1);
  while (j < coords.length - 1 && haversineMeters(point, coords[j]) < ROUTE_HEADING_LOOKAHEAD_M) j++;
  if (haversineMeters(point, coords[j]) < 1) return undefined; // at the very end
  return bearingDeg(point, coords[j]);
}

export default function MapScreen() {
  const params = useLocalSearchParams<{ from?: string; to?: string; mode?: TravelMode; layer?: string }>();
  const { width } = useWindowDimensions();
  const mobile = width < breakpoints.laptop;

  const [from, setFromState] = useState<Endpoint | undefined>(() => decodeEndpoint(params.from));
  const [to, setToState] = useState<Endpoint | undefined>(() => decodeEndpoint(params.to));
  const [mode, setMode] = useState<TravelMode>(
    TRAVEL_MODES.some((m) => m.id === params.mode) ? (params.mode as TravelMode) : 'walk',
  );
  const { state: geo, locate } = useCurrentLocation();

  // Keep the URL in sync so a route can be shared or reloaded.
  const setFrom = (e: Endpoint | undefined) => {
    setFromState(e);
    router.setParams({ from: e ? encodeEndpoint(e) : undefined });
  };
  const setTo = (e: Endpoint | undefined) => {
    setToState(e);
    router.setParams({ to: e ? encodeEndpoint(e) : undefined });
  };
  // Stable so the memoized map doesn't re-render when only the panel changes.
  const onPlacePress = useCallback((p: CampusLocation) => {
    setToState(fromLocation(p));
    router.setParams({ to: p.id });
  }, []);

  // "My location" far from campus: no directions from there.
  const fromAway = useMemo(() => offCampusDistance(from), [from]);

  // One route per travel mode, so every tile shows its real travel time.
  const routes = useMemo(() => {
    if (!from || !to || fromAway !== undefined) return undefined;
    const r = {} as Record<TravelMode, Route | null>;
    for (const m of TRAVEL_MODES) r[m.id] = findRoute(from, to, m.id);
    return r;
  }, [from, to, fromAway]);
  const route = routes?.[mode] ?? null;
  // The place a "Learn more" page is about: the destination, or the building
  // a destination restroom or printer is in.
  const toPlace = to?.id ? LOCATION_BY_ID[to.id] : undefined;
  // Every place has a page now.
  const aboutPlace = toPlace ? LOCATION_BY_ID[toPlace.building ?? toPlace.id] : undefined;
  // The page's details start downloading as soon as a destination is picked,
  // so "Learn more" usually opens with them already here.
  useEffect(() => prefetchDetails(aboutPlace?.id), [aboutPlace?.id]);
  const nearby = useMemo(() => (to ? findNearest(to, { k: 3, excludeId: to.id }) : []), [to]);

  // Turn-by-turn navigation. Navigation belongs to the route it was started
  // on, so it ends by itself if that route goes away.
  const [navRoute, setNavRoute] = useState<Route | null>(null);
  const navigating = !!route && navRoute === route;
  const [following, setFollowing] = useState(false);
  // True after the user drags the map; the camera stops chasing them until "Recenter".
  const [cameraFree, setCameraFree] = useState(false);
  const { fix, error: watchError } = useWatchPosition(navigating && following);
  // The compass turns the arrow the instant the phone turns (lib/useCompass.ts).
  const compass = useCompass(navigating && following);
  const user = fix?.position;

  // A route recomputed from the user's live position after they left the
  // planned one. Tagged with the planned route it replaces, so picking a new
  // route drops it.
  const [rerouted, setRerouted] = useState<{ base: Route; route: Route } | null>(null);
  const liveRoute = navigating && rerouted && rerouted.base === route ? rerouted.route : null;
  const activeRoute = liveRoute ?? route;
  const steps = useMemo(
    () => (activeRoute && from && to ? buildSteps(activeRoute, liveRoute ? 'your location' : from.name, to.name) : []),
    [activeRoute, liveRoute, from, to],
  );
  const cum = useMemo(() => (activeRoute ? cumulativeMeters(activeRoute.coords) : undefined), [activeRoute]);

  // The selected step, tagged with its route: a new route starts at step 0.
  const [stepSel, setStepSel] = useState<{ route: Route | null; index: number }>({ route: null, index: 0 });
  const rawStepIndex = stepSel.route === activeRoute ? stepSel.index : 0;
  const stepIndex = Math.min(rawStepIndex, Math.max(steps.length - 1, 0));
  const setStepIndex = useCallback((index: number) => setStepSel({ route: activeRoute, index }), [activeRoute]);

  // How far along the route the user has gotten (a segment index), tagged with
  // its route. Matching a fix only near this point keeps the tracker from
  // jumping to another part of a route that passes close to itself.
  const [progress, setProgress] = useState<{ route: Route | null; segment: number }>({ route: null, segment: 0 });
  const progressSegment = progress.route === activeRoute ? progress.segment : 0;

  // Where the user is relative to the route: O(route length) per GPS fix.
  const track = useMemo(() => {
    if (!user || !activeRoute || !cum) return undefined;
    const coords = activeRoute.coords;
    const lookahead = Math.max(LOOKAHEAD_METERS, (fix?.speed ?? 0) * 15);
    let last = progressSegment;
    while (last < coords.length - 2 && cum[last + 1] - cum[progressSegment] < lookahead) last++;
    const near = distanceToPathMeters(user, coords, progressSegment - 2, last);
    if (near.meters <= OFF_ROUTE_METERS) return near;
    // Not near where we expected (a shortcut, or GPS was out for a while): look at the whole route.
    const anywhere = distanceToPathMeters(user, coords);
    return anywhere.meters < near.meters ? anywhere : near;
  }, [user, activeRoute, cum, progressSegment, fix?.speed]);
  // Don't call a fix "off route" just because the GPS itself is fuzzy.
  const onFoot = mode === 'walk' || mode === 'skate';
  const inVehicle = mode === 'drive';
  const offRouteLimit = onFoot
    ? Math.max(OFF_ROUTE_METERS_ON_FOOT, Math.min(fix?.accuracy ?? 0, MAX_GPS_SLACK_ON_FOOT))
    : inVehicle
      ? Math.max(OFF_ROUTE_METERS_VEHICLE, Math.min(fix?.accuracy ?? 0, MAX_GPS_SLACK_VEHICLE))
      : Math.max(OFF_ROUTE_METERS, Math.min(fix?.accuracy ?? 0, 60));
  const farAway = !!track && track.meters >= FAR_AWAY_METERS;
  // The route's direction where the user is on it, and whether they're
  // walking away from it (cutting across a lawn, a wrong turn).
  const routeBearing = track && activeRoute ? routeBearingAt(activeRoute.coords, track.point, track.segment) : undefined;
  const travelHeading = fix ? movingHeading(fix, mode) : undefined;
  const headingAway = (deg: number) =>
    travelHeading !== undefined && routeBearing !== undefined && Math.abs(angleDelta(routeBearing, travelHeading)) > deg;
  const drifting =
    !!track &&
    ((onFoot && track.meters > DRIFT_METERS && headingAway(DRIFT_DEG)) ||
      (inVehicle && (fix?.speed ?? 0) > VEHICLE_MIN_SPEED && track.meters > VEHICLE_DRIFT_METERS && headingAway(VEHICLE_DRIFT_DEG)));
  const onRoute = !!track && track.meters <= offRouteLimit && !drifting;

  // Meters left along the route from the user's spot on it (to the end, and to the end of a step).
  const metersFromUserTo = useCallback(
    (index: number) => {
      if (!track || !cum || !activeRoute) return undefined;
      const next = track.segment + 1;
      if (index < next) return 0;
      return cum[index] - cum[next] + haversineMeters(track.point, activeRoute.coords[next]);
    },
    [track, cum, activeRoute],
  );
  const lastIndex = activeRoute ? activeRoute.coords.length - 1 : 0;

  // Arrival is sticky for the trip: once there, GPS wobble can't "un-arrive" or reroute.
  const [arrivedOn, setArrivedOn] = useState<Route | null>(null);
  const arrived = navigating && arrivedOn === route;
  const offRoute = !!track && !onRoute && !farAway && !arrived;
  const remainingMeters = arrived ? 0 : navigating && onRoute ? metersFromUserTo(lastIndex) : undefined;

  // Seen driving while the route is for walking or skating: offer to switch.
  const [drivingHint, setDrivingHint] = useState(false);

  // React to each new GPS fix during render (no extra commit per fix):
  //  - arrived: close enough to the destination, or at the end of the route;
  //  - on the route: move to the step the user is on;
  //  - off it (a wrong turn, a shortcut, walking the other way): reroute from
  //    where they are. Two off-route fixes in a row avoid rerouting on one GPS jump.
  const [handledFix, setHandledFix] = useState<LiveFix | undefined>(undefined);
  const [offFixes, setOffFixes] = useState(0);
  const [lastRerouteAt, setLastRerouteAt] = useState(0);
  if (fix !== handledFix) {
    setHandledFix(fix);
    if (navigating && !arrived && fix && track && activeRoute && to && route) {
      if (!drivingHint && (mode === 'walk' || mode === 'skate') && (fix.speed ?? 0) > DRIVING_SPEED) setDrivingHint(true);
      const byCar = mode === 'drive';
      const radius = Math.max(byCar ? ARRIVE_RADIUS_CAR : ARRIVE_RADIUS, Math.min(fix.accuracy, 40));
      const atDestination = haversineMeters(fix.position, to) <= radius;
      const remaining = onRoute ? metersFromUserTo(lastIndex) : undefined;
      // Drivers stop where the road ends (a lot or curb), then walk the last bit.
      const parked = byCar && onRoute && track.segment >= activeRoute.networkEnd;
      if (atDestination || parked || (remaining !== undefined && remaining < ARRIVED_METERS)) {
        setArrivedOn(route);
        setStepSel({ route: activeRoute, index: steps.length - 1 });
      } else if (onRoute) {
        if (offFixes) setOffFixes(0);
        // Progress only moves forward; GPS noise near a corner can't pull it back.
        if (track.segment > progressSegment) setProgress({ route: activeRoute, segment: track.segment });
        const i = steps.findIndex((st) => track.segment >= st.startIndex && track.segment < st.endIndex);
        if (i > stepIndex) setStepSel({ route: activeRoute, index: i });
      } else if (offRoute) {
        const n = offFixes + 1;
        const r =
          n >= (inVehicle ? 1 : REROUTE_AFTER_FIXES) &&
          fix.time - lastRerouteAt >= (inVehicle ? REROUTE_COOLDOWN_VEHICLE_MS : REROUTE_COOLDOWN_MS)
            ? findRoute(fix.position, to, mode, { heading: movingHeading(fix, mode) })
            : null;
        if (r) {
          setRerouted({ base: route, route: r }); // only the current mode: a few ms
          setLastRerouteAt(fix.time);
          setOffFixes(0);
        } else {
          setOffFixes(n);
        }
      }
    }
  }

  const rerouteNow = () => {
    if (!user || !to || !route) return;
    const r = findRoute(user, to, mode, { heading: fix && movingHeading(fix, mode) });
    if (r) {
      setRerouted({ base: route, route: r });
      setLastRerouteAt(fix?.time ?? Date.now());
    }
  };

  // Switch travel mode mid-trip, continuing from where the user is.
  const switchMode = (m: TravelMode) => {
    const base = routes?.[m];
    setMode(m);
    setDrivingHint(false);
    if (!base) return;
    setNavRoute(base);
    setStepSel({ route: base, index: 0 });
    const r = user && to ? findRoute(user, to, m, { heading: fix && movingHeading(fix, m) }) : null;
    setRerouted(r ? { base, route: r } : null);
  };

  const live = navigating && following && onRoute && !!track;

  // The arrow shows the direction of travel. While that's close to the
  // route's direction it lies along the route instead (from the user's spot on
  // it toward a point ~8 m further on, so it turns as a corner nears), which
  // is steadier than GPS. Any real difference (a diagonal, the wrong way)
  // shows what the user is really doing; it used to snap to the route until
  // they were 75 degrees off, so a diagonal walk showed as straight along a path.
  const shownFix = useMemo(() => {
    if (!fix || !live || routeBearing === undefined) return fix;
    if (fix.heading !== undefined && Math.abs(angleDelta(fix.heading, routeBearing)) > FOLLOW_ROUTE_DEG) return fix;
    return { ...fix, heading: routeBearing };
  }, [fix, live, routeBearing]);
  // While tracking, draw only the route from the user's current segment on.
  // Cutting at a vertex (not at the 1-per-second GPS point) keeps the line
  // still under the smoothly gliding dot instead of jumping each second, and
  // the line only changes (and redraws) when the user passes a vertex.
  const cutAt = live && track ? Math.max(track.segment, progressSegment) : -1;
  const routeShown = useMemo(() => {
    if (!activeRoute) return undefined;
    return cutAt < 0 ? activeRoute.coords : activeRoute.coords.slice(cutAt);
  }, [activeRoute, cutAt]);

  const step = navigating ? steps[stepIndex] : undefined;
  const highlight = useMemo(() => {
    if (!step || !activeRoute || step.endIndex <= step.startIndex) return undefined;
    // If the user is partway through this step, start the highlight at their segment.
    if (cutAt >= step.startIndex && cutAt < step.endIndex) {
      return activeRoute.coords.slice(cutAt, step.endIndex + 1);
    }
    return activeRoute.coords.slice(step.startIndex, step.endIndex + 1);
  }, [step, activeRoute, cutAt]);
  const stepMetersLeft = live && step ? metersFromUserTo(step.endIndex) : undefined;

  const follow = navigating && following && !cameraFree && !!user && !farAway;
  const fitTo = useMemo<LatLng[] | undefined>(() => {
    if (!activeRoute) return undefined;
    if (!step) return activeRoute.coords;
    return highlight ?? [activeRoute.coords[activeRoute.coords.length - 1]];
  }, [activeRoute, step, highlight]);
  const onUserPan = useCallback(() => setCameraFree(true), []);

  // "Show parking": every lot around campus outlined and colored by who can park there.
  // Which places the map shows: a spread-out mix by default, or one kind
  // (classes, dorms, offices & clubs, other places, parking) from the filter.
  // ?layer=classes (from a place page's breadcrumb) opens the map on that filter.
  const [layer, setLayer] = useState<MapLayer>(() => (MAP_LAYERS.some((l) => l.id === params.layer) ? (params.layer as MapLayer) : 'campus'));
  const [layerMenu, setLayerMenu] = useState(false);
  const showParking = layer === 'parking';
  const shownPlaces = layerPlaces(layer);
  // Choosing a kind frames its places (parking: every lot's outline).
  const layerFit = useMemo(
    () => (layer === 'parking' ? PARKING_BOUNDS : layer === 'campus' || layer === 'all' ? undefined : layerPlaces(layer)),
    [layer],
  );
  const mapFit = layerFit && !follow ? layerFit : fitTo;

  const useMyLocation = async () => {
    const coords = await locate();
    if (coords) setFrom(currentPosition(coords));
  };

  // Phones: during navigation the directions are a sheet over a full-height map.
  const [sheetUp, setSheetUp] = useState(false);
  const [peekContentHeight, setPeekContentHeight] = useState(150);
  const [bodyHeight, setBodyHeight] = useState(0);
  const sheet = mobile && navigating;
  // On a short screen (a phone held sideways) the slid-down sheet shows only
  // the top of the panel, so it never covers more than about half the map.
  const peekShown = bodyHeight
    ? Math.min(peekContentHeight, Math.max(64, bodyHeight * 0.45 - SHEET_HANDLE_HEIGHT))
    : peekContentHeight;
  const peekHeight = sheetPeekHeight(peekShown);

  const startRoute = () => {
    // iPhones only share the compass after a tap asks for it.
    requestCompassPermission();
    setSheetUp(false);
    setStepSel({ route, index: 0 });
    setProgress({ route: null, segment: 0 }); // restarting the same route starts from the beginning
    setFollowing(true);
    setCameraFree(false);
    setRerouted(null);
    setArrivedOn(null);
    setDrivingHint(false);
    setNavRoute(route);
  };
  const endRoute = () => {
    setNavRoute(null);
    setFollowing(false);
    setRerouted(null);
    setArrivedOn(null);
    setDrivingHint(false);
  };

  const notice = watchError ?? (farAway ? "You're not near campus yet, so live tracking will start once you're close." : undefined);

  const planner = (
    <>
      <Pressable style={styles.back} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
        <MaterialCommunityIcons name="arrow-left" size={16} color={colors.navy} />
        <Text style={styles.backText}>Back to Search</Text>
      </Pressable>

      <View style={styles.endpoints}>
        <View style={{ flex: 1, gap: 10 }}>
          <View style={[styles.endpointRow, { zIndex: 3 }]}>
            <Text style={styles.endpointLabel}>From</Text>
            <View style={{ flex: 1 }}>
              <LocationField
                compact
                value={from?.name}
                placeholder="Choose a starting point"
                pinColor={colors.keaney}
                onSelect={(l) => setFrom(fromLocation(l))}
                onUseCurrentLocation={useMyLocation}
                locating={geo.status === 'locating'}
                zIndex={3}
              />
            </View>
          </View>
          <View style={[styles.endpointRow, { zIndex: 2 }]}>
            <Text style={styles.endpointLabel}>To</Text>
            <View style={{ flex: 1 }}>
              <LocationField
                compact
                value={to?.name}
                placeholder="Choose a destination"
                pinColor={colors.danger}
                onSelect={(l) => setTo(fromLocation(l))}
                zIndex={2}
              />
            </View>
          </View>
        </View>
        <Pressable
          style={styles.swap}
          onPress={() => {
            setFrom(to);
            setTo(from);
          }}
          accessibilityLabel="Swap start and destination"
        >
          <MaterialCommunityIcons name="swap-vertical" size={20} color={colors.navy} />
        </Pressable>
      </View>
      {geo.status === 'error' && <Text style={styles.error}>{geo.message}</Text>}

      {aboutPlace && (
        <Pressable
          style={({ hovered }: any) => [styles.learnMore, hovered && { backgroundColor: colors.keaneyTint }]}
          onPress={() => router.push(`/place/${aboutPlace.id}`)}
          onHoverIn={() => prefetchDetails(aboutPlace.id)}
          onPressIn={() => prefetchDetails(aboutPlace.id)}
          accessibilityRole="button"
        >
          <MaterialCommunityIcons name="information-outline" size={20} color={colors.navy} />
          <View style={{ flex: 1 }}>
            <Text style={styles.learnMoreTitle}>Learn more about {aboutPlace.name}</Text>
            <Text style={styles.learnMoreSub} numberOfLines={1}>
              {menuFor(aboutPlace.id)
                ? 'Menu, prices, photos and hours'
                : aboutPlace.category === 'parking'
                  ? 'Who can park, rates and what’s nearby'
                : aboutPlace.category === 'residence'
                  ? 'Photos, the hall’s neighbors and how to get there'
                : ['dining', 'store', 'worship', 'health'].includes(aboutPlace.category)
                  ? 'Photos, hours, phone and more'
                : 'Photos, facts, events and what’s nearby'}
            </Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={22} color={colors.navy} />
        </Pressable>
      )}

      {fromAway !== undefined ? (
        <View style={styles.hint} accessibilityRole="alert">
          <MaterialCommunityIcons name="map-marker-off-outline" size={18} color={colors.navy} />
          <Text style={styles.hintText}>
            You’re not on campus (about {formatMiles(fromAway)} away), so we can’t give directions from your location
            {to ? ` to ${to.name}` : ''}. Choose a campus building as your starting point instead.
          </Text>
        </View>
      ) : routes ? (
        <>
          <Text style={styles.section}>Travel Options</Text>
          <TravelModes minutes={(m) => routes[m]?.minutes} selected={mode} onSelect={setMode} compact />

          {route ? (
            <>
              <View style={styles.stats}>
                <Stat icon="map-marker-distance" label="Distance" value={formatMiles(route.meters)} />
                <Stat icon="timer-outline" label="Travel time" value={`${route.minutes} min`} />
                <Stat icon="clock-outline" label="Est. arrival" value={arrivalTime(route.minutes)} />
              </View>

              <Pressable style={styles.start} onPress={startRoute}>
                <MaterialCommunityIcons name="navigation-variant" size={18} color={colors.white} />
                <Text style={styles.startText}>Start Route</Text>
              </Pressable>
            </>
          ) : (
            <View style={styles.hint}>
              <MaterialCommunityIcons name="information-outline" size={18} color={colors.navy} />
              <Text style={styles.hintText}>No {TRAVEL_MODES.find((m) => m.id === mode)!.label.toLowerCase()} route between these places. Try another travel option.</Text>
            </View>
          )}
        </>
      ) : (
        <View style={styles.hint}>
          <MaterialCommunityIcons name="information-outline" size={18} color={colors.navy} />
          <Text style={styles.hintText}>
            {from ? 'Choose a destination, or tap a place on the map.' : 'Choose a starting point, or use your current location.'}
          </Text>
        </View>
      )}

      {to && nearby.length > 0 && (
        <>
          <Text style={styles.section}>Near {to.name}</Text>
          {nearby.map(({ location, meters: m }) => (
            <Pressable
              key={location.id}
              style={({ hovered }: any) => [styles.nearRow, hovered && { backgroundColor: colors.keaneyTint }]}
              onPress={() => setTo(fromLocation(location))}
            >
              <PlaceThumb place={location} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={styles.nearTitle} numberOfLines={1}>{location.name}</Text>
                <Text style={styles.nearSub}>{location.subtitle}</Text>
              </View>
              <Text style={styles.nearDist}>{formatMiles(m)}</Text>
            </Pressable>
          ))}
        </>
      )}
    </>
  );

  const navPanel =
    navigating && activeRoute && to && steps.length ? (
      <NavigationPanel
        destination={to.name}
        mode={mode}
        route={activeRoute}
        steps={steps}
        stepIndex={stepIndex}
        onStepChange={setStepIndex}
        onEnd={endRoute}
        following={following}
        onToggleFollow={() => {
          requestCompassPermission();
          setFollowing((f) => !f);
          setCameraFree(false);
        }}
        offRoute={offRoute}
        onReroute={rerouteNow}
        remainingMeters={remainingMeters}
        stepMetersLeft={stepMetersLeft}
        arrived={arrived}
        suggestion={
          drivingHint && routes?.drive
            ? { text: 'Looks like you’re driving.', action: 'Switch to Drive', onPress: () => switchMode('drive') }
            : undefined
        }
        notice={notice}
        onPeekLayout={sheet ? setPeekContentHeight : undefined}
      />
    ) : null;

  const panel = (
    <ScrollView
      style={[styles.panel, mobile && styles.panelMobile]}
      contentContainerStyle={styles.panelContent}
      keyboardShouldPersistTaps="handled"
    >
      {navPanel ?? planner}
    </ScrollView>
  );

  const map = (
    <CampusMap
      places={shownPlaces}
      from={from}
      to={to}
      onPlacePress={onPlacePress}
      route={routeShown}
      highlight={highlight}
      userFix={farAway ? undefined : shownFix}
      snapTo={live ? routeShown : undefined}
      compass={farAway ? undefined : compass}
      trimRouteToUser={live}
      follow={follow}
      fitTo={mapFit}
      onUserPan={onUserPan}
      showParking={showParking}
      labelPlaces={layer !== 'campus' && layer !== 'all'}
      revealMode={navigating ? undefined : mode}
      // Phone, sheet down: the sheet covers the bottom. Phone, planning: the
      // panel's rounded top overlaps the map by PANEL_OVERLAP.
      bottomInset={sheet ? peekHeight : mobile ? PANEL_OVERLAP : 0}
    />
  );
  const current = LAYER_BY_ID[layer];
  const parkingToggle = (
    <View style={styles.parkingBox} pointerEvents="box-none">
      <Pressable
        style={({ hovered }: any) => [styles.parkingButton, layerMenu && styles.parkingButtonOn, hovered && !layerMenu && { backgroundColor: colors.keaneyTint }]}
        onPress={() => setLayerMenu((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: layerMenu }}
        accessibilityLabel={`Choose which places the map shows. Showing: ${current.label}`}
      >
        <MaterialCommunityIcons name={current.icon} size={18} color={layerMenu ? colors.white : colors.navy} />
        <Text style={[styles.parkingButtonText, layerMenu && { color: colors.white }]} numberOfLines={1}>
          {current.label}
        </Text>
        <MaterialCommunityIcons name={layerMenu ? 'chevron-up' : 'chevron-down'} size={18} color={layerMenu ? colors.white : colors.navy} />
      </Pressable>
      {layerMenu && (
        <View style={[styles.layerMenu, mobile && styles.layerMenuCompact]} accessibilityRole="radiogroup">
          {MAP_LAYERS.map((l) => {
            const on = l.id === layer;
            return (
              <Pressable
                key={l.id}
                onPress={() => {
                  setLayer(l.id);
                  setLayerMenu(false);
                }}
                style={({ hovered }: any) => [
                  styles.layerItem,
                  mobile && styles.layerItemCompact,
                  on && styles.layerItemOn,
                  hovered && !on && { backgroundColor: colors.keaneyTint },
                ]}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
              >
                <View style={[styles.layerIcon, on && styles.layerIconOn]}>
                  <MaterialCommunityIcons name={l.icon} size={16} color={on ? colors.white : colors.navy} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.layerLabel}>
                    {l.label} <Text style={styles.layerCount}>{layerPlaces(l.id).length}</Text>
                  </Text>
                  {!mobile && (
                    <Text style={styles.layerHint} numberOfLines={1}>
                      {l.hint}
                    </Text>
                  )}
                </View>
                {on && !mobile && <MaterialCommunityIcons name="check" size={18} color={colors.navy} />}
              </Pressable>
            );
          })}
        </View>
      )}
      {showParking && !layerMenu && (
        <View style={[styles.legend, mobile && styles.legendCompact]}>
          {(Object.keys(PARKING_KIND_META) as ParkingKind[]).map((k) => (
            <View key={k} style={[styles.legendRow, mobile && styles.legendRowCompact]}>
              <View style={[styles.legendSwatch, { backgroundColor: PARKING_KIND_META[k].color }]} />
              <Text style={[styles.legendText, mobile && styles.legendTextCompact]}>{PARKING_KIND_META[k].label}</Text>
            </View>
          ))}
          {!mobile && <Text style={styles.legendNote}>Tap a named lot for rates and rules. Lot rules from OpenStreetMap; signs have the final word.</Text>}
        </View>
      )}
    </View>
  );
  // After the user drags the map mid-navigation, offer a way back to following.
  const recenter = navigating && following && cameraFree && user && !farAway && (
    <Pressable
      style={[styles.recenter, sheet && { bottom: peekHeight + 12 }]}
      onPress={() => setCameraFree(false)}
      accessibilityRole="button"
    >
      <MaterialCommunityIcons name="crosshairs-gps" size={18} color={colors.white} />
      <Text style={styles.recenterText}>Recenter</Text>
    </Pressable>
  );

  return (
    <View style={styles.screen}>
      <Header />
      <View style={[styles.body, mobile && styles.bodyMobile]} onLayout={(e) => setBodyHeight(e.nativeEvent.layout.height)}>
        {sheet ? (
          <>
            {/* The map fills the screen behind the sheet and never changes size
                (a resize mid-zoom would redraw the route off the road); the
                camera keeps the user centered in the part above the sheet. */}
            <View style={StyleSheet.absoluteFill}>
              {map}
              {parkingToggle}
              {recenter}
            </View>
            <BottomSheet
              peekContentHeight={peekShown}
              maxHeight={Math.max(bodyHeight * 0.75, 0)}
              expanded={sheetUp}
              onExpandedChange={setSheetUp}
            >
              {navPanel}
            </BottomSheet>
          </>
        ) : mobile ? (
          <>
            <View style={styles.mapMobile}>
              {map}
              {parkingToggle}
              {recenter}
            </View>
            {panel}
          </>
        ) : (
          <>
            {panel}
            <View style={styles.map}>
              {map}
              {parkingToggle}
              {recenter}
            </View>
          </>
        )}
      </View>
    </View>
  );
}

function Stat({ icon, label, value }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <MaterialCommunityIcons name={icon} size={18} color={colors.navy} />
      <View>
        <Text style={styles.statLabel}>{label}</Text>
        <Text style={styles.statValue}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { flex: 1, flexDirection: 'row' },
  bodyMobile: { flexDirection: 'column' },

  panel: { width: 400, flexGrow: 0, backgroundColor: colors.white, borderRightWidth: 1, borderRightColor: colors.border },
  panelMobile: { width: '100%', flex: 1, flexGrow: 1, zIndex: 2, borderRightWidth: 0, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, marginTop: -PANEL_OVERLAP, ...shadow.card },
  panelContent: { padding: 20, gap: 14 },

  map: { flex: 1 },
  recenter: {
    position: 'absolute',
    left: 16,
    bottom: 16,
    zIndex: 1000,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.navy,
    ...shadow.card,
  },
  recenterText: { color: colors.white, fontWeight: '700', fontSize: 14 },
  parkingBox: { position: 'absolute', top: 12, right: 12, zIndex: 1000, alignItems: 'flex-end', gap: 8, maxWidth: 270 },
  layerMenu: { backgroundColor: colors.white, borderRadius: radius.lg, padding: 6, width: 270, ...shadow.card },
  layerItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8, paddingVertical: 7, borderRadius: radius.md },
  layerItemOn: { backgroundColor: colors.keaneyTint },
  // Phones: the map is short, so the choices sit two to a row without their hints.
  layerMenuCompact: { width: 300, flexDirection: 'row', flexWrap: 'wrap', padding: 4 },
  layerItemCompact: { width: '50%', gap: 6, paddingHorizontal: 6, paddingVertical: 5 },
  layerIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border },
  layerIconOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  layerLabel: { fontSize: 14, fontWeight: '800', color: colors.navy },
  layerCount: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  layerHint: { fontSize: 12, color: colors.textMuted },
  parkingButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    borderWidth: 2,
    borderColor: colors.navy,
    ...shadow.card,
  },
  parkingButtonOn: { backgroundColor: colors.navy },
  parkingButtonText: { color: colors.navy, fontWeight: '800', fontSize: 14 },
  legend: { backgroundColor: colors.white, borderRadius: radius.md, padding: 10, gap: 6, ...shadow.card },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendSwatch: { width: 14, height: 14, borderRadius: 3 },
  legendText: { fontSize: 13, fontWeight: '600', color: colors.text },
  legendNote: { fontSize: 11, lineHeight: 15, color: colors.textMuted },
  legendCompact: { flexDirection: 'row', flexWrap: 'wrap', width: 210, padding: 8, rowGap: 4, columnGap: 8 },
  legendRowCompact: { width: 93, gap: 5 },
  legendTextCompact: { fontSize: 11 },
  mapMobile: { height: 340 },

  back: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  backText: { color: colors.navy, fontWeight: '600', fontSize: 14 },

  endpoints: { flexDirection: 'row', alignItems: 'center', gap: 10, zIndex: 5 },
  endpointRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  endpointLabel: { width: 38, fontSize: 13, fontWeight: '600', color: colors.textMuted },
  swap: { width: 36, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.keaneyTint },
  error: { color: colors.danger, fontSize: 13 },
  learnMore: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  learnMoreTitle: { fontSize: 14, fontWeight: '700', color: colors.navy },
  learnMoreSub: { fontSize: 12, color: colors.textMuted },

  section: { marginTop: 6, fontSize: 15, fontWeight: '700', color: colors.navy },

  stats: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statLabel: { fontSize: 11, color: colors.textMuted },
  statValue: { fontSize: 14, fontWeight: '700', color: colors.text },

  start: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: radius.pill, backgroundColor: colors.navy },
  startText: { color: colors.white, fontWeight: '700', fontSize: 16 },

  hint: { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 14, borderRadius: radius.md, backgroundColor: colors.keaneyTint },
  hintText: { flex: 1, color: colors.navy, fontSize: 14 },

  nearRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, paddingHorizontal: 6, borderRadius: radius.sm },
  nearTitle: { fontSize: 14, fontWeight: '600', color: colors.text },
  nearSub: { fontSize: 12, color: colors.textMuted },
  nearDist: { fontSize: 13, fontWeight: '600', color: colors.navy },
});
