import { useMemo, useState } from 'react';
import { Image, ImageBackground, Linking, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@/components/Icon';
import { router } from 'expo-router';
import { Header } from '@/components/Header';
import { EventTicket, Pennants } from '@/components/CampusLife';
import { CLUBS, isOngoing, upcomingEvents, withinDays } from '@/data/campusLife';
import { SERVICES, statusOf } from '@/data/healthServices';
import { LocationField } from '@/components/LocationField';
import { TravelModes } from '@/components/TravelModes';
import { CATEGORY_META, QUICK_CATEGORIES, type Category, type IconName } from '@/data/locations';
import { PHOTOS, type Photo } from '@/data/photos';
import { placePhoto } from '@/data/places/photos';
import { prefetchDetails } from '@/data/places/store';
import { PlaceThumb } from '@/components/PlaceThumb';
import { currentPosition, encodeEndpoint, fromLocation, type Endpoint } from '@/lib/endpoints';
import { formatMiles, TRAVEL_MODES, type TravelMode } from '@/lib/geo';
import { findNearestByRoute } from '@/lib/nearestByRoute';
import { findRoute, type Route } from '@/lib/routing/router';
import { offCampusDistance } from '@/lib/campus';
import { useCurrentLocation } from '@/lib/useCurrentLocation';
import { breakpoints, colors, imageFill, radius, shadow } from '@/theme';

function openMap(from: Endpoint | undefined, to: Endpoint, mode: TravelMode) {
  router.push({
    pathname: '/map',
    params: { ...(from && { from: encodeEndpoint(from) }), to: encodeEndpoint(to), mode },
  });
}

// One soft color per tile, drawn from the Rhody palette (Keaney blue, gold,
// navy) plus two accents. `fg` is the icon and label color on `bg`.
const TILE: Record<string, { bg: string; fg: string; label?: string; icon?: IconName }> = {
  restroom: { bg: '#E3F0FC', fg: '#1D5C9E' },
  dining: { bg: '#FBEFD5', fg: '#8A5D00', label: 'Restaurants' },
  printing: { bg: '#ECE8FA', fg: '#5640A8' },
  library: { bg: '#E0F2EA', fg: '#0B6B42' },
  academic: { bg: '#E2E9F5', fg: colors.navy },
  parking: { bg: '#E5EEF8', fg: '#14427A', icon: 'alpha-p-circle' },
};

// A photo for the result card, by category.
const CATEGORY_PHOTO: Partial<Record<Category, Photo>> = {
  restroom: PHOTOS.memorialUnion,
  dining: PHOTOS.memorialUnion,
  printing: PHOTOS.carothers,
  library: PHOTOS.carothers,
  academic: PHOTOS.greenHall,
  parking: PHOTOS.aerial,
};

const AROUND_CAMPUS: { id: string; name: string; caption: string; photo: Photo }[] = [
  { id: 'green-hall', name: 'Green Hall', caption: 'Granite landmark on the Quad, 1937', photo: PHOTOS.greenHall },
  { id: 'carothers', name: 'Carothers Library', caption: 'Study spaces and a 24-hour room', photo: PHOTOS.carothers },
  { id: 'memorial-union', name: 'Memorial Union', caption: 'Food, the campus store and more', photo: PHOTOS.memorialUnion },
];

const MODE_WORD: Record<TravelMode, string> = { walk: 'walk', bike: 'bike ride', skate: 'skate', drive: 'drive' };

/** "3 min walk (0.1 mi)", from the real route. */
function tripText(route: Route | null, mode: TravelMode) {
  return route ? `${route.minutes} min ${MODE_WORD[mode]} (${formatMiles(route.meters)})` : `No ${MODE_WORD[mode]} route`;
}

export default function Home() {
  const { width } = useWindowDimensions();
  const mobile = width < breakpoints.tablet;

  const [origin, setOrigin] = useState<Endpoint>();
  const [category, setCategory] = useState<Category>('restroom');
  const [mode, setMode] = useState<TravelMode>('walk');
  const { state: geo, locate } = useCurrentLocation();

  // The C++ k-d tree picks the straight-line nearest candidates, then A* over
  // the campus paths ranks them by real travel time (lib/nearestByRoute.ts).
  // "My location" far from campus: nothing nearby to show or route to.
  const awayMeters = useMemo(() => offCampusDistance(origin), [origin]);
  // A destination picked while off campus, tagged with the origin it was picked from.
  const [blocked, setBlocked] = useState<{ origin: Endpoint; name: string }>();
  const blockedName = blocked && blocked.origin === origin && awayMeters !== undefined ? blocked.name : undefined;

  const nearest = useMemo(
    () =>
      origin && awayMeters === undefined
        ? findNearestByRoute(origin, { category, k: 4, mode, excludeId: origin.id })
        : [],
    [origin, awayMeters, category, mode],
  );
  const closest = nearest[0];
  // Travel time to the closest place by every mode, for the mode tiles.
  const minutesByMode = useMemo(() => {
    const out: Partial<Record<TravelMode, number>> = {};
    if (!origin || !closest) return out;
    for (const m of TRAVEL_MODES) {
      out[m.id] = m.id === mode ? closest.route?.minutes : findRoute(origin, closest.location, m.id)?.minutes;
    }
    return out;
  }, [origin, closest, mode]);
  const meta = CATEGORY_META[category];
  const label = (TILE[category]?.label ?? meta.label).toLowerCase();

  const locateMe = async () => {
    const coords = await locate();
    if (coords) setOrigin(currentPosition(coords));
  };

  // A tile answers "what's closest to me?": without a starting point yet, use the user's location.
  const pickCategory = (c: Category) => {
    setCategory(c);
    if (!origin && geo.status !== 'locating') locateMe();
  };

  const swap = () => {
    if (closest) setOrigin(fromLocation(closest.location));
  };

  const photo = CATEGORY_PHOTO[category];
  // The closest place's own photo when it has one, else one for the category.
  const resultPhoto = (closest && placePhoto(closest.location.id)) ?? photo?.source;

  return (
    <View style={styles.screen}>
      <Header />
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <ImageBackground
          source={PHOTOS.quad.source}
          resizeMode="cover"
          style={[styles.hero, mobile && styles.heroMobile]}
          // Fill the whole banner: on the web the photo otherwise stops at its
          // own pixel width (1,400 px), leaving wide screens half-covered.
          imageStyle={imageFill}
          accessibilityLabel="The Quad at URI"
        >
          <LinearGradient
            colors={['rgba(4,30,66,0.78)', 'rgba(11,45,92,0.30)', 'rgba(4,30,66,0.55)']}
            locations={[0, 0.5, 1]}
            style={StyleSheet.absoluteFill}
          />
          <Text style={[styles.heroTitle, mobile && styles.heroTitleMobile]}>Find Your Way Around URI</Text>
          <Text style={[styles.heroSub, mobile && styles.heroSubMobile]}>
            Campus navigation for students, visitors, and the URI community.
          </Text>
        </ImageBackground>

        <View style={[styles.content, mobile && styles.contentMobile]}>
          {/* Search card */}
          <View style={[styles.card, styles.searchCard, mobile && styles.cardMobile]}>
            <View style={styles.cardLabelRow}>
              <MaterialCommunityIcons name="map-marker-outline" size={16} color={colors.navy} />
              <Text style={styles.cardLabel}>Where are you starting?</Text>
            </View>
            <View style={[styles.searchRow, mobile && { flexDirection: 'column', alignItems: 'stretch' }]}>
              <View style={{ flex: mobile ? undefined : 1.15, zIndex: 3 }}>
                <LocationField
                  value={origin?.name}
                  placeholder={mobile ? 'Search a building' : 'Search a building, or use your location'}
                  onSelect={(l) => setOrigin(fromLocation(l))}
                  onUseCurrentLocation={locateMe}
                  locating={geo.status === 'locating'}
                  zIndex={3}
                />
              </View>
              {!mobile && (
                <Pressable
                  onPress={swap}
                  disabled={!closest}
                  style={styles.swap}
                  accessibilityLabel="Start from the destination instead"
                >
                  <MaterialCommunityIcons name="swap-horizontal" size={20} color={closest ? colors.navy : colors.gray} />
                </Pressable>
              )}
              <View style={{ flex: mobile ? undefined : 1, zIndex: 2 }}>
                <LocationField
                  placeholder="Where are you going on campus?"
                  pinColor={colors.danger}
                  onSelect={(l) =>
                    awayMeters !== undefined && origin
                      ? setBlocked({ origin, name: l.name })
                      : openMap(origin, fromLocation(l), mode)
                  }
                  zIndex={2}
                />
              </View>
            </View>
            {geo.status === 'error' && <Text style={styles.error}>{geo.message}</Text>}
            {blockedName && awayMeters !== undefined && (
              <View style={styles.offCampusNote} accessibilityRole="alert">
                <MaterialCommunityIcons name="map-marker-off-outline" size={18} color={colors.navy} />
                <Text style={styles.offCampusNoteText}>
                  You’re not on campus (about {formatMiles(awayMeters)} away), so we can’t give directions to{' '}
                  {blockedName} from your location. Choose a campus building as your starting point instead.
                </Text>
              </View>
            )}
          </View>

          {/* See what's closest to you */}
          <View style={[styles.card, styles.closestCard, mobile && styles.closestCardMobile]}>
            <View style={[styles.closestTitleBox, mobile && styles.closestTitleBoxMobile]}>
              <Text style={[styles.closestTitle, mobile && styles.closestTitleMobile]}>See what’s closest to you</Text>
              <View style={styles.underline} />
            </View>
            <View style={[styles.tiles, mobile && styles.tilesMobile]}>
              {QUICK_CATEGORIES.map((c) => {
                const t = TILE[c];
                const active = c === category;
                return (
                  <Pressable
                    key={c}
                    onPress={() => pickCategory(c)}
                    style={({ hovered }: any) => [
                      styles.tile,
                      mobile && styles.tileMobile,
                      { backgroundColor: active ? t.fg : t.bg },
                      hovered && !active && styles.tileHover,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`Closest ${(t.label ?? CATEGORY_META[c].label).toLowerCase()}`}
                    accessibilityState={{ selected: active }}
                  >
                    <MaterialCommunityIcons
                      name={t.icon ?? CATEGORY_META[c].icon}
                      size={mobile ? 28 : 34}
                      color={active ? colors.white : t.fg}
                    />
                    <View style={styles.tileLabelRow}>
                      <Text style={[styles.tileText, mobile && styles.tileTextMobile, { color: active ? colors.white : colors.navy }]} numberOfLines={1}>
                        {t.label ?? CATEGORY_META[c].label}
                      </Text>
                      {!mobile && (
                        <MaterialCommunityIcons name="chevron-right" size={18} color={active ? colors.white : colors.navy} />
                      )}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Closest result + travel times */}
          <View style={[styles.card, styles.routeCard, mobile && styles.routeCardMobile]}>
            {awayMeters !== undefined ? (
              <View style={styles.routeInfo} accessibilityRole="alert">
                <View style={[styles.thumb, styles.thumbIcon, { backgroundColor: colors.keaneyTint }]}>
                  <MaterialCommunityIcons name="map-marker-off-outline" size={28} color={colors.navy} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.routeTitle}>You’re not on campus</Text>
                  <Text style={styles.routeMeta}>
                    You’re about {formatMiles(awayMeters)} from URI. Closest {label} will show up once you’re on
                    campus, or pick a campus building as your starting point.
                  </Text>
                </View>
              </View>
            ) : closest ? (
              <>
                <Pressable style={styles.routeInfo} onPress={() => openMap(origin, fromLocation(closest.location), mode)}>
                  {resultPhoto ? (
                    <View style={[styles.thumb, styles.thumbFrame]}>
                      <Image source={resultPhoto} style={imageFill} resizeMode="cover" accessibilityIgnoresInvertColors />
                    </View>
                  ) : (
                    <View style={[styles.thumb, styles.thumbIcon]}>
                      <MaterialCommunityIcons name={meta.icon} size={30} color={colors.white} />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.routeEyebrow}>Closest {label} · route to</Text>
                    <Text style={styles.routeTitle} numberOfLines={1}>{closest.location.name}</Text>
                    <Text style={styles.routeMeta} numberOfLines={2}>
                      {tripText(closest.route, mode)} · {formatMiles(closest.meters)} straight-line
                      {closest.location.building ? ` · ${closest.location.subtitle}` : ''}
                    </Text>
                  </View>
                  <MaterialCommunityIcons name="chevron-right" size={22} color={colors.gray} />
                </Pressable>
                {!mobile && (
                  <View style={{ flex: 1.3 }}>
                    <TravelModes minutes={(m) => minutesByMode[m]} selected={mode} onSelect={setMode} />
                  </View>
                )}
              </>
            ) : (
              <View style={styles.routeInfo}>
                <View style={[styles.thumb, styles.thumbIcon, { backgroundColor: colors.keaneyTint }]}>
                  <MaterialCommunityIcons name="crosshairs-gps" size={28} color={colors.navy} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.routeTitle}>
                    {geo.status === 'locating' ? 'Finding your location…' : `Find the closest ${label}`}
                  </Text>
                  <Text style={styles.routeMeta}>Pick a tile above, or set a starting point.</Text>
                </View>
                <Pressable style={styles.locateBtn} onPress={locateMe} accessibilityRole="button" accessibilityLabel="Use my location">
                  <MaterialCommunityIcons name="crosshairs-gps" size={16} color={colors.white} />
                  {!mobile && <Text style={styles.locateText}>Use my location</Text>}
                </Pressable>
              </View>
            )}
          </View>

          {/* Other nearby results */}
          {nearest.length > 1 && (
            <View style={[styles.card, styles.listCard, mobile && styles.cardMobile]}>
              <Text style={styles.listTitle}>
                More {label} near {origin?.name}
              </Text>
              {nearest.slice(1).map(({ location, meters, route }) => (
                <Pressable
                  key={location.id}
                  style={({ hovered }: any) => [styles.listRow, hovered && { backgroundColor: colors.keaneyTint }]}
                  onPress={() => openMap(origin, fromLocation(location), mode)}
                >
                  <PlaceThumb place={location} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>{location.name}</Text>
                    <Text style={styles.rowSub}>{location.subtitle}</Text>
                  </View>
                  <View style={styles.rowRight}>
                    <Text style={styles.rowDist}>{route ? `${route.minutes} min` : 'No route'}</Text>
                    <Text style={styles.rowSub}>{formatMiles(meters)} away</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          )}

          {/* The URI Shuttle: live buses, routes and run times */}
          <ShuttleButton mobile={mobile} />

          {/* Get involved: clubs and what's coming up */}
          <GetInvolved mobile={mobile} />

          {/* Health Services: open or not, and the way to the guide */}
          <HealthCard mobile={mobile} />

          {/* Around campus */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Around campus</Text>
            <View style={[styles.photoRow, mobile && styles.photoRowMobile]}>
              {AROUND_CAMPUS.map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => router.push(`/place/${p.id}`)}
                  onHoverIn={() => prefetchDetails(p.id)}
                  onPressIn={() => prefetchDetails(p.id)}
                  style={({ hovered }: any) => [styles.photoCard, hovered && styles.photoCardHover]}
                  accessibilityRole="button"
                  accessibilityLabel={`Learn more about ${p.name}`}
                >
                  <View style={styles.photoImg}>
                    <Image source={p.photo.source} style={imageFill} resizeMode="cover" />
                  </View>
                  <View style={styles.photoBody}>
                    <Text style={styles.photoName}>{p.name}</Text>
                    <Text style={styles.photoCaption}>{p.caption}</Text>
                    <View style={styles.photoMore}>
                      <Text style={styles.photoMoreText}>Learn more</Text>
                      <MaterialCommunityIcons name="arrow-right" size={14} color={colors.navy} />
                    </View>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>

          <Text style={styles.credits}>
            Photos from Wikimedia Commons:{' '}
            {[
              { name: 'The Quad', photo: PHOTOS.quad },
              ...AROUND_CAMPUS,
              ...(photo === PHOTOS.aerial ? [{ name: 'Aerial view', photo: PHOTOS.aerial }] : []),
            ].map((p, i, all) => (
              <Text key={p.name}>
                <Text style={styles.creditLink} onPress={() => Linking.openURL(p.photo.url)}>
                  {p.name}
                </Text>{' '}
                ({p.photo.credit}){i < all.length - 1 ? '; ' : '.'}
              </Text>
            ))}
          </Text>
          <Text style={styles.credits}>
            RhodyFind is an independent student project, not an official University of Rhode Island app.{' '}
            <Text style={styles.creditLink} onPress={() => router.push('/privacy')} accessibilityRole="link">
              Privacy &amp; About
            </Text>
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

/** A wide button to the Shuttle page: a navy banner with Rhody stripes. */
function ShuttleButton({ mobile }: { mobile: boolean }) {
  return (
    <Pressable
      onPress={() => router.push('/shuttle')}
      style={({ hovered }: any) => [styles.shuttle, mobile && styles.shuttleMobile, hovered && { transform: [{ translateY: -2 }] }]}
      accessibilityRole="button"
      accessibilityLabel="URI Shuttle: live bus map, routes and run times"
    >
      <View style={[styles.shuttleStripe, { backgroundColor: colors.keaney, left: -30 }]} />
      <View style={[styles.shuttleStripe, { backgroundColor: '#F2B705', left: 10 }]} />
      <View style={styles.shuttleIcon}>
        <MaterialCommunityIcons name="bus" size={mobile ? 26 : 32} color={colors.white} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={[styles.shuttleTitle, mobile && { fontSize: 19 }]}>URI Shuttle</Text>
        <Text style={styles.shuttleSub} numberOfLines={mobile ? 2 : 1}>
          Live bus map, routes, run times and fares. Free to ride.
        </Text>
      </View>
      <View style={styles.shuttleGo}>
        <View style={styles.shuttleLive} />
        <Text style={styles.shuttleGoText}>{mobile ? 'Track' : 'Track the buses'}</Text>
        <MaterialCommunityIcons name="arrow-right" size={16} color={colors.navy} />
      </View>
    </Pressable>
  );
}

/** A slim card: is Health Services open, with links to the guide and to call. */
function HealthCard({ mobile }: { mobile: boolean }) {
  const [now] = useState(() => Date.now());
  const status = statusOf(SERVICES[0], now);
  return (
    <Pressable
      onPress={() => router.push('/health')}
      style={({ hovered }: any) => [styles.health, mobile && styles.healthMobile, hovered && { transform: [{ translateY: -2 }] }]}
      accessibilityRole="button"
      accessibilityLabel={`Health Services guide. ${status.open ? 'Open now' : 'Closed now'}, ${status.text}`}
    >
      <View style={styles.healthIcon}>
        <MaterialCommunityIcons name="heart-pulse" size={28} color={colors.white} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={styles.healthTitle}>Health Services</Text>
        <View style={styles.healthStatus}>
          <View style={styles.healthNow}>
            <View style={[styles.healthDot, { backgroundColor: status.open ? '#0F8F7E' : '#D62839' }]} />
            <Text style={[styles.healthState, { color: status.open ? '#0F8F7E' : '#D62839' }]}>{status.open ? 'Open now' : 'Closed now'}</Text>
          </View>
          <Text style={[styles.rowSub, { flexShrink: 1 }]}>{status.text}</Text>
        </View>
        {!mobile && <Text style={styles.rowSub}>How to book, what’s open, new-student requirements, insurance and after-hours care.</Text>}
      </View>
      <View style={styles.healthGo}>
        <Text style={styles.healthGoText}>{mobile ? 'Guide' : 'Open the guide'}</Text>
        <MaterialCommunityIcons name="arrow-right" size={16} color={colors.white} />
      </View>
    </Pressable>
  );
}

/** The Clubs & Events section: a navy banner strung with pennants, and the next few events as tickets. */
function GetInvolved({ mobile }: { mobile: boolean }) {
  const [now] = useState(() => Date.now());
  const upcoming = useMemo(() => upcomingEvents(now), [now]);
  const week = upcoming.filter((e) => withinDays(e, 7, now) && !isOngoing(e, now)).length;
  // What's coming up next (not the drives that have been running for weeks).
  const fresh = upcoming.filter((e) => !isOngoing(e, now));
  const next = (fresh.length ? fresh : upcoming).slice(0, mobile ? 2 : 3);
  return (
    <View style={[styles.involved, mobile && styles.involvedMobile]}>
      <Pennants count={mobile ? 9 : 20} />
      <View style={[styles.involvedText, mobile && { width: 'auto' }]}>
        <Text style={styles.involvedKicker}>CLUBS & EVENTS</Text>
        <Text style={[styles.involvedTitle, mobile && { fontSize: 26 }]}>Get involved at URI</Text>
        <Text style={styles.involvedSub}>
          {CLUBS.length} student clubs and {week} events this week, from meetings and socials to fundraisers and free food.
        </Text>
        <View style={styles.involvedButtons}>
          <Pressable
            onPress={() => router.push('/clubs')}
            style={({ hovered }: any) => [styles.involvedBtn, styles.involvedBtnPrimary, hovered && { opacity: 0.9 }]}
            accessibilityRole="button"
          >
            <MaterialCommunityIcons name="ticket" size={16} color={colors.navy} />
            <Text style={[styles.involvedBtnText, { color: colors.navy }]}>See events</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/clubs?tab=clubs')}
            style={({ hovered }: any) => [styles.involvedBtn, hovered && { backgroundColor: 'rgba(255,255,255,0.16)' }]}
            accessibilityRole="button"
          >
            <MaterialCommunityIcons name="flag-variant" size={16} color={colors.white} />
            <Text style={styles.involvedBtnText}>Browse clubs</Text>
          </Pressable>
        </View>
      </View>
      <View style={styles.involvedEvents}>
        {next.map((e) => (
          <EventTicket key={e.id} event={e} compact onPress={() => router.push('/clubs')} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  involved: {
    flexDirection: 'row',
    gap: 22,
    padding: 26,
    paddingTop: 50,
    marginTop: 8,
    borderRadius: radius.xl,
    backgroundColor: colors.navy,
    overflow: 'hidden',
    ...shadow.card,
  },
  involvedMobile: { flexDirection: 'column', padding: 16, paddingTop: 46, gap: 16 },
  involvedText: { width: 330, gap: 8, justifyContent: 'center' },
  involvedKicker: { color: colors.keaney, fontSize: 12, fontWeight: '800', letterSpacing: 3 },
  involvedTitle: { color: colors.white, fontSize: 32, fontWeight: '900', letterSpacing: -0.5 },
  involvedSub: { color: 'rgba(255,255,255,0.85)', fontSize: 15, lineHeight: 22 },
  involvedButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 },
  involvedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    height: 42,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  involvedBtnPrimary: { backgroundColor: colors.white, borderColor: colors.white },
  involvedBtnText: { color: colors.white, fontWeight: '800', fontSize: 14 },
  involvedEvents: { flex: 1, gap: 10 },
  shuttle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    paddingVertical: 20,
    paddingLeft: 64,
    paddingRight: 20,
    borderRadius: radius.xl,
    backgroundColor: colors.navy,
    overflow: 'hidden',
    ...shadow.card,
  },
  shuttleMobile: { paddingVertical: 14, paddingLeft: 48, paddingRight: 12, gap: 12 },
  shuttleStripe: { position: 'absolute', top: -30, width: 22, height: 160, transform: [{ rotate: '30deg' }] },
  shuttleIcon: { width: 56, height: 56, borderRadius: 16, borderWidth: 2.5, borderColor: 'rgba(255,255,255,0.9)', alignItems: 'center', justifyContent: 'center' },
  shuttleTitle: { color: colors.white, fontSize: 24, fontWeight: '900' },
  shuttleSub: { color: 'rgba(255,255,255,0.82)', fontSize: 14 },
  shuttleGo: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 42, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: '#F2B705' },
  shuttleLive: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#0F8F7E' },
  shuttleGoText: { color: colors.navy, fontWeight: '900', fontSize: 14 },
  health: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: 18,
    borderRadius: radius.xl,
    backgroundColor: colors.white,
    borderLeftWidth: 6,
    borderLeftColor: '#0F8F7E',
    ...shadow.card,
    shadowOpacity: 0.08,
  },
  healthMobile: { padding: 14, gap: 12 },
  healthIcon: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  healthTitle: { fontSize: 19, fontWeight: '900', color: colors.navy },
  // When it opens next drops to its own line on narrow phones, instead of running under the button.
  healthStatus: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 1 },
  healthNow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  healthDot: { width: 9, height: 9, borderRadius: 5 },
  healthState: { fontSize: 13, fontWeight: '900' },
  healthGo: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.navy },
  healthGoText: { color: colors.white, fontWeight: '800', fontSize: 14 },
  hero: { height: 420, alignItems: 'center', paddingTop: 54, paddingHorizontal: 24 },
  heroMobile: { height: 330, paddingTop: 34 },
  heroTitle: { color: colors.white, fontSize: 48, fontWeight: '800', textAlign: 'center', letterSpacing: -1 },
  heroTitleMobile: { fontSize: 31 },
  heroSub: { color: 'rgba(255,255,255,0.92)', fontSize: 17, marginTop: 10, textAlign: 'center' },
  heroSubMobile: { fontSize: 15 },

  content: { width: '100%', maxWidth: 1120, alignSelf: 'center', paddingHorizontal: 32, marginTop: -250, gap: 18 },
  contentMobile: { paddingHorizontal: 16, marginTop: -200, gap: 14 },

  card: { backgroundColor: colors.white, borderRadius: radius.lg, padding: 22, ...shadow.card },
  cardMobile: { padding: 16 },
  searchCard: { zIndex: 5, maxWidth: 900, width: '100%', alignSelf: 'center' },
  cardLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  cardLabel: { fontSize: 14, fontWeight: '700', color: colors.navy },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  swap: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.keaneyTint },
  error: { marginTop: 10, color: colors.danger, fontSize: 13 },
  offCampusNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 12, padding: 12, borderRadius: radius.md, backgroundColor: colors.keaneyTint },
  offCampusNoteText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.navy },

  closestCard: { flexDirection: 'row', alignItems: 'center', gap: 20, borderRadius: radius.xl, padding: 18 },
  closestCardMobile: { flexDirection: 'column', alignItems: 'stretch', gap: 12, padding: 14 },
  closestTitleBox: { width: 190, paddingLeft: 8 },
  closestTitleBoxMobile: { width: 'auto', paddingLeft: 2 },
  closestTitle: { fontSize: 26, lineHeight: 30, fontWeight: '800', color: colors.navy },
  closestTitleMobile: { fontSize: 21, lineHeight: 26 },
  underline: { width: 56, height: 5, borderRadius: 3, backgroundColor: colors.keaney, marginTop: 10 },

  tiles: { flex: 1, flexDirection: 'row', gap: 10 },
  tilesMobile: { flex: undefined, flexWrap: 'wrap', gap: 8 },
  tile: { flex: 1, minWidth: 0, height: 96, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 6 },
  tileMobile: { flex: undefined, flexBasis: '31%', flexGrow: 1, height: 84, gap: 6 },
  tileHover: { transform: [{ translateY: -2 }], ...shadow.card, shadowOpacity: 0.1 },
  tileLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  tileText: { fontSize: 14, fontWeight: '700' },
  tileTextMobile: { fontSize: 13 },

  routeCard: { flexDirection: 'row', alignItems: 'center', gap: 20, padding: 16 },
  routeCardMobile: { padding: 12 },
  routeInfo: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14 },
  thumb: { width: 84, height: 64, borderRadius: radius.md, backgroundColor: colors.keaneyTint },
  thumbFrame: { overflow: 'hidden' },
  thumbIcon: { backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  routeEyebrow: { fontSize: 12, color: colors.textMuted },
  routeTitle: { fontSize: 17, fontWeight: '700', color: colors.navy, marginTop: 1 },
  routeMeta: { fontSize: 13, color: colors.textMuted, marginTop: 3 },
  locateBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.navy, paddingHorizontal: 14, height: 40, borderRadius: radius.pill },
  locateText: { color: colors.white, fontWeight: '600', fontSize: 14 },

  listCard: { paddingVertical: 14, gap: 2 },
  listTitle: { fontSize: 14, fontWeight: '700', color: colors.navy, marginBottom: 6, paddingHorizontal: 8 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 8, borderRadius: radius.sm },
  rowTitle: { fontSize: 14, fontWeight: '600', color: colors.text },
  rowSub: { fontSize: 12, color: colors.textMuted },
  rowRight: { alignItems: 'flex-end' },
  rowDist: { fontSize: 13, fontWeight: '600', color: colors.navy },

  section: { gap: 12, marginTop: 8 },
  sectionTitle: { fontSize: 20, fontWeight: '800', color: colors.navy },
  photoRow: { flexDirection: 'row', gap: 16 },
  photoRowMobile: { flexDirection: 'column', gap: 12 },
  photoCard: { flex: 1, backgroundColor: colors.white, borderRadius: radius.lg, overflow: 'hidden', ...shadow.card, shadowOpacity: 0.08 },
  photoCardHover: { transform: [{ translateY: -2 }], shadowOpacity: 0.16 },
  photoImg: { width: '100%', aspectRatio: 16 / 9, overflow: 'hidden', backgroundColor: colors.keaneyTint },
  photoBody: { padding: 14, gap: 3 },
  photoName: { fontSize: 16, fontWeight: '700', color: colors.navy },
  photoCaption: { fontSize: 13, color: colors.textMuted },
  photoMore: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  photoMoreText: { fontSize: 13, fontWeight: '700', color: colors.navy },

  credits: { fontSize: 11, lineHeight: 16, color: colors.textMuted, marginTop: 4 },
  creditLink: { textDecorationLine: 'underline' },
});
