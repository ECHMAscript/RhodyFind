// A page for every place on campus. The header, colors, map and nearby places
// come from what the app always has (data/locations.ts); the story, facts and
// photos come from the place's own details file, loaded on demand (and usually
// already fetched by the time the page opens; see data/places/store.ts).
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ImageSourcePropType,
  type ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { MaterialCommunityIcons } from '@/components/Icon';
import { Header } from '@/components/Header';
import { Carousel } from '@/components/Carousel';
import { EventTicket } from '@/components/CampusLife';
import { ParkingCard } from '@/components/place/ParkingCard';
import { PLACE_THEMES, TILE_COLORS, type PlaceTheme } from '@/components/place/theme';
import { upcomingEvents } from '@/data/campusLife';
import { campusNow } from '@/data/healthServices';
import { CATEGORY_META, LOCATIONS, LOCATION_BY_ID, type CampusLocation, type IconName } from '@/data/locations';
import { menuAverages, menuFor, money } from '@/data/menus';
import { CLASSROOMS } from '@/data/places/classrooms';
import { openAt } from '@/data/places/hours';
import { heroPhoto, placePhoto, placePhotos } from '@/data/places/photos';
import { prefetchDetails, usePlaceDetails } from '@/data/places/store';
import type { PlaceDetails, PlacePhoto } from '@/data/places/types';
import { encodeEndpoint, fromLocation } from '@/lib/endpoints';
import { formatMiles, travelMinutes } from '@/lib/geo';
import { findRoute } from '@/lib/routing/router';
import { findNearest } from '@/lib/search';
import { breakpoints, colors, imageFill, radius, shadow } from '@/theme';

// The map filter that shows each kind of place (the breadcrumb's middle step).
const MAP_LAYER_OF: Record<CampusLocation['category'], string> = {
  academic: 'classes',
  residence: 'dorms',
  office: 'offices',
  parking: 'parking',
  dining: 'other',
  store: 'other',
  recreation: 'other',
  worship: 'other',
  health: 'other',
  landmark: 'other',
  library: 'other',
  restroom: 'other',
  printing: 'other',
};

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// Read once when the page opens (not on every render).
const clockMs = () => Date.now();
const fmtMinute = (m: number) => {
  const mm = ((m % 1440) + 1440) % 1440;
  if (mm === 0) return 'midnight';
  const h = Math.floor(mm / 60);
  return `${((h + 11) % 12) + 1}${mm % 60 ? `:${String(mm % 60).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
};

type Fact = { icon: IconName; label: string; value: string; url?: string };

export default function PlaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const compact = width < breakpoints.tablet;
  const wide = width >= 980;
  const place = id ? LOCATION_BY_ID[id] : undefined;
  const { details, loading, failed } = usePlaceDetails(place?.id);
  const [now] = useState(clockMs);
  const [lightbox, setLightbox] = useState<number>();
  const [shareNote, setShareNote] = useState<string>();

  const photos = useMemo(() => (place ? placePhotos(place.id, details) : []), [place, details]);
  const menu = place ? menuFor(place.id) : undefined;
  const averages = useMemo(() => (menu ? menuAverages(menu) : []), [menu]);
  const rooms = place ? CLASSROOMS[place.id] : undefined;

  // Getting here: the nearest lot (real walking time by A*) and bathrooms, from the k-d tree.
  const around = useMemo(() => {
    if (!place) return undefined;
    const lot = place.category === 'parking' ? undefined : findNearest(place, { category: 'parking', k: 1, excludeId: place.id })[0];
    const lotWalkMin = lot ? (findRoute(lot.location, place, 'walk')?.minutes ?? travelMinutes(lot.meters, 'walk')) : undefined;
    const inside = LOCATIONS.find((l) => l.category === 'restroom' && l.building === place.id);
    const restroom = inside ? { location: inside, meters: 0 } : findNearest(place, { category: 'restroom', k: 1 })[0];
    // Neighbors: the nearest places, each with its real walking time.
    const nearby = findNearest(place, { k: 8, excludeId: place.id })
      .filter((n) => n.location.id !== place.building)
      .slice(0, 6)
      .map((n) => ({ ...n, minutes: findRoute(place, n.location, 'walk')?.minutes ?? travelMinutes(n.meters, 'walk') }));
    // What's inside: bathrooms, printers.
    const within = LOCATIONS.filter((l) => l.building === place.id);
    return { lot, lotWalkMin, restroom, restroomInside: !!inside, nearby, within };
  }, [place]);

  // The browser tab shows the place's name.
  useEffect(() => {
    if (place && typeof document !== 'undefined') document.title = `${place.name} · RhodyFind`;
  }, [place]);

  const events = useMemo(
    () =>
      place
        ? upcomingEvents(now)
            .filter((e) => e.place === place.id)
            .slice(0, 4)
        : [],
    [place, now],
  );

  const open = useMemo(() => {
    if (!place) return undefined;
    const c = campusNow(now);
    const o = openAt(place.id, DAYS.indexOf(c.weekday), c.minutes);
    return o && { open: o.open, text: o.open ? `Open now${o.until !== undefined ? ` · until ${fmtMinute(o.until)}` : ''}` : 'Closed now' };
  }, [place, now]);

  if (!place) {
    return (
      <View style={styles.screen}>
        <Header crumbs={[{ label: 'Map', href: '/map' }, { label: 'Not found' }]} />
        <View style={styles.notFound}>
          <MaterialCommunityIcons name="map-marker-off-outline" size={44} color={colors.keaney} />
          <Text style={styles.notFoundTitle}>We couldn’t find that place</Text>
          <Pressable style={styles.notFoundButton} onPress={() => router.replace('/map')} accessibilityRole="button">
            <Text style={styles.notFoundButtonText}>Open the map</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const theme = PLACE_THEMES[place.category];
  const icon = place.icon ?? CATEGORY_META[place.category].icon;
  const address = details?.address ?? place.subtitle;

  const share = async () => {
    const url =
      typeof window !== 'undefined' && window.location ? window.location.href : `https://echmascript.github.io/RhodyFind/place/${place.id}`;
    try {
      await Share.share({ title: place.name, message: `${place.name} on RhodyFind: ${url}`, url });
    } catch {
      try {
        await navigator.clipboard.writeText(url);
        setShareNote('Link copied');
      } catch {
        setShareNote(url);
      }
      setTimeout(() => setShareNote(undefined), 2500);
    }
  };

  const walkFromTo = (from: CampusLocation, to: CampusLocation) =>
    router.push({
      pathname: '/map',
      params: { from: encodeEndpoint(fromLocation(from)), to: encodeEndpoint(fromLocation(to)), mode: 'walk' },
    });

  const facts = factsFor(place, details, rooms, open);
  const gap = compact ? 14 : 22;

  return (
    <View style={styles.screen}>
      <Header
        crumbs={[
          { label: 'Map', href: '/map' },
          { label: theme.noun, href: `/map?layer=${MAP_LAYER_OF[place.category]}` },
          { label: place.name },
        ]}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: 48 }}>
        <Hero
          place={place}
          theme={theme}
          icon={icon}
          photo={photos[0] ?? heroPhoto(place.id)}
          photoCount={photos.length}
          compact={compact}
          open={open}
          address={address}
          onPhotos={() => setLightbox(0)}
        />

        <View style={[styles.page, { gap }, compact && styles.pageCompact]}>
          {/* Actions, overlapping the hero */}
          <View style={[styles.actionBar, compact && styles.actionBarCompact]}>
            <ActionButton
              icon="navigation-variant"
              label="Directions"
              color={theme.accent}
              primary
              onPress={() => router.push(`/map?to=${place.id}`)}
            />
            {menu && (
              <ActionButton icon="silverware-fork-knife" label="Menu" color="#FF2E93" onPress={() => router.push(`/menu/${place.id}`)} />
            )}
            {details?.guide && (
              <ActionButton
                icon="heart-pulse"
                label={details.guide.label}
                color={theme.accent}
                onPress={() => router.push(details.guide!.href)}
              />
            )}
            {details?.phone && (
              <ActionButton
                icon="phone"
                label="Call"
                color={theme.accent}
                onPress={() => Linking.openURL(`tel:${details.phone!.replace(/[^\d+]/g, '')}`)}
              />
            )}
            {details?.website && (
              <ActionButton icon="web" label="Website" color={theme.accent} onPress={() => Linking.openURL(details.website!)} />
            )}
            <ActionButton icon="share-variant-outline" label={shareNote ?? 'Share'} color={theme.accent} onPress={share} />
          </View>

          {/* At a glance */}
          {facts.length > 0 && (
            <View style={styles.glance}>
              {facts.map((f, i) => (
                <FactTile key={f.label} fact={f} color={TILE_COLORS[i % TILE_COLORS.length]} compact={compact} />
              ))}
            </View>
          )}

          {/* The story */}
          <View style={[styles.twoCol, wide && styles.twoColWide, { gap }]}>
            <Card style={wide ? { flex: 1.5 } : undefined} compact={compact}>
              <SectionTitle icon="book-open-variant" title={`About ${place.name}`} color={theme.accent} />
              {loading ? (
                <Skeleton lines={4} />
              ) : (
                <>
                  <Text style={[styles.lede, compact && styles.ledeCompact, { borderLeftColor: theme.accent }]}>
                    {details?.about ?? aboutFallback(place)}
                  </Text>
                  {failed && (
                    <Text style={styles.muted}>Couldn’t load more about this place. Check your connection and open it again.</Text>
                  )}
                </>
              )}
              {!!details?.highlights?.length && (
                <View style={styles.highlights}>
                  {details.highlights.map((h, i) => (
                    <View key={h} style={[styles.highlight, { backgroundColor: `${TILE_COLORS[i % TILE_COLORS.length]}14` }]}>
                      <View style={[styles.highlightDot, { backgroundColor: TILE_COLORS[i % TILE_COLORS.length] }]}>
                        <MaterialCommunityIcons name="star" size={12} color={colors.white} />
                      </View>
                      <Text style={styles.highlightText}>{h}</Text>
                    </View>
                  ))}
                </View>
              )}
            </Card>

            {/* Where it is */}
            <Card style={wide ? { flex: 1 } : undefined} compact={compact}>
              <SectionTitle icon="map-marker-radius" title="Getting here" color={theme.accent} />
              <MiniMap place={place} icon={icon} color={theme.accent} />
              <Text style={styles.address}>{address}</Text>
              <View style={{ gap: 8 }}>
                <RowAction
                  icon="directions"
                  color={theme.accent}
                  title="Directions"
                  sub="Walk, bike or drive"
                  onPress={() => router.push(`/map?to=${place.id}`)}
                />
                {around?.lot && (
                  <RowAction
                    icon="parking"
                    color="#1D5C9E"
                    title={around.lot.location.name}
                    sub={`Closest lot · ${around.lotWalkMin} min walk`}
                    onPress={() => walkFromTo(around.lot!.location, place)}
                  />
                )}
                {around?.restroom && (
                  <RowAction
                    icon="human-male-female"
                    color="#D1456B"
                    title={around.restroomInside ? 'Bathrooms in this building' : 'Closest listed bathrooms'}
                    sub={
                      around.restroomInside
                        ? around.restroom.location.subtitle
                        : `${(around.restroom.location.building && LOCATION_BY_ID[around.restroom.location.building]?.name) ?? around.restroom.location.name} · ${formatMiles(around.restroom.meters)}`
                    }
                    onPress={() =>
                      around.restroomInside
                        ? router.push(`/map?to=${around.restroom!.location.id}`)
                        : walkFromTo(place, around.restroom!.location)
                    }
                  />
                )}
              </View>
            </Card>
          </View>

          {/* Photos */}
          {photos.length > 1 && <Mosaic photos={photos} compact={compact} onOpen={setLightbox} name={place.name} />}

          {/* Classrooms, room by room */}
          {rooms && <Classrooms rooms={rooms} theme={theme} compact={compact} />}

          {/* What's happening here */}
          {events.length > 0 && (
            <Card compact={compact}>
              <SectionTitle icon="calendar-star" title={`Coming up at ${place.name}`} color={theme.accent} />
              <View style={styles.events}>
                {events.map((e) => (
                  <EventTicket key={e.id} event={e} compact style={styles.event} onPress={() => router.push('/clubs')} />
                ))}
              </View>
            </Card>
          )}

          {/* Prices, from the transcribed menu */}
          {menu && averages.length > 0 && (
            <Card compact={compact}>
              <SectionTitle icon="silverware-fork-knife" title="Average prices" color={theme.accent} />
              <View style={styles.prices}>
                {averages.map((a, i) => (
                  <View key={a.label} style={[styles.price, { borderTopColor: TILE_COLORS[i % TILE_COLORS.length] }]}>
                    <Text style={styles.priceLabel}>{a.label}</Text>
                    <Text style={styles.priceValue}>{money(a.average)}</Text>
                    <Text style={styles.muted}>
                      {money(a.low)}–{money(a.high)} · {a.count} items
                    </Text>
                  </View>
                ))}
              </View>
              <Text style={styles.small}>
                {menu.source}. Each item counted once at its base price, before tax. Prices may have changed.
              </Text>
            </Card>
          )}

          {details?.parking && <ParkingCard info={details.parking} compact={compact} />}

          {/* Inside */}
          {!!around?.within.length && (
            <Card compact={compact}>
              <SectionTitle icon="office-building" title="Inside" color={theme.accent} />
              {around.within.map((l) => (
                <RowAction
                  key={l.id}
                  icon={l.icon ?? CATEGORY_META[l.category].icon}
                  color={PLACE_THEMES[l.category].accent}
                  title={l.name.replace(/ · .*/, '')}
                  sub={l.subtitle}
                  onPress={() => router.push(`/map?to=${l.id}`)}
                />
              ))}
            </Card>
          )}

          {/* Nearby */}
          {!!around?.nearby.length && (
            <View style={{ gap: 12 }}>
              <SectionTitle icon="walk" title="Nearby" color={theme.accent} />
              <Carousel itemWidth={compact ? 180 : 220} label="Places nearby" arrows={!compact}>
                {around.nearby.map((n) => (
                  <NearbyCard key={n.location.id} place={n.location} minutes={n.minutes} />
                ))}
              </Carousel>
            </View>
          )}

          {/* Sources and credits */}
          <Card compact={compact} style={{ gap: 8 }}>
            <SectionTitle icon="check-decagram" title="Sources" color={theme.accent} />
            {(details?.sources ?? []).map((s) =>
              s.url ? (
                <Text key={s.label} style={styles.sourceLink} onPress={() => Linking.openURL(s.url!)} accessibilityRole="link">
                  {s.label}
                </Text>
              ) : (
                <Text key={s.label} style={styles.source}>
                  {s.label}
                </Text>
              ),
            )}
            {rooms && !details?.sources.some((s) => /Classroom Directory/i.test(s.label)) && (
              <Text
                style={styles.sourceLink}
                onPress={() => Linking.openURL('https://web.uri.edu/registration-records/faculty-staff-advisors/classroom-directory/')}
              >
                URI Registration & Records: Classroom Directory (Dec 2026)
              </Text>
            )}
            <Text style={styles.source}>Location: OpenStreetMap contributors (ODbL)</Text>
            {photos.some((p) => p.credit) && (
              <Text style={styles.small}>
                Photos: {[...new Set(photos.filter((p) => p.credit).map((p) => p.credit!.replace(/^Photo: /, '')))].join(' · ')}
              </Text>
            )}
            {details?.photoLink && (
              <Text style={styles.sourceLink} onPress={() => Linking.openURL(details.photoLink!.url)}>
                {details.photoLink.label}
              </Text>
            )}
          </Card>
        </View>
      </ScrollView>

      {lightbox !== undefined && photos.length > 0 && (
        <Lightbox photos={photos} start={lightbox} name={place.name} onClose={() => setLightbox(undefined)} />
      )}
    </View>
  );
}

/** What a page says when its place has no story yet: what we do know, never a guess. */
function aboutFallback(place: CampusLocation): string {
  return `${place.name} is on the URI Kingston campus (${place.subtitle}). We haven’t written more about it yet, but you can get directions, see what’s nearby and find the closest parking and bathrooms below.`;
}

/** The facts worth a tile, in a sensible order, from whatever the place has. */
function factsFor(
  place: CampusLocation,
  d: PlaceDetails | undefined,
  rooms: { room: string; seats: number }[] | undefined,
  open: { open: boolean; text: string } | undefined,
): Fact[] {
  const f: Fact[] = [];
  if (open) f.push({ icon: 'clock-outline', label: open.open ? 'Open' : 'Hours', value: open.text });
  if (rooms) {
    const biggest = Math.max(...rooms.map((r) => r.seats));
    f.push({ icon: 'google-classroom', label: 'Classrooms', value: `${rooms.length} · up to ${biggest} seats` });
  }
  if (!d) return f;
  for (const x of d.facts ?? []) f.push({ icon: FACT_ICON[x.label] ?? 'information-outline', label: x.label, value: x.value });
  if (d.built) f.push({ icon: 'calendar-blank-outline', label: 'Built', value: d.built });
  if (d.floors) f.push({ icon: 'stairs', label: 'Floors', value: d.floors });
  if (d.hours && !open) f.push({ icon: 'clock-outline', label: place.category === 'worship' ? 'Friday prayer' : 'Hours', value: d.hours });
  if (d.bathrooms) f.push({ icon: 'human-male-female', label: 'Bathrooms', value: d.bathrooms });
  if (d.accessibility) f.push({ icon: 'wheelchair-accessibility', label: 'Access', value: d.accessibility });
  if (d.classrooms && !rooms) f.push({ icon: 'google-classroom', label: 'Classrooms', value: d.classrooms });
  return f;
}

const FACT_ICON: Record<string, IconName> = {
  Residents: 'account-group',
  'Hall type': 'home',
  Rooms: 'bed',
  'Air conditioning': 'weather-night',
  Laundry: 'repeat',
};

// ------------------------------------------------------------------ Hero

function Hero({
  place,
  theme,
  icon,
  photo,
  photoCount,
  compact,
  open,
  address,
  onPhotos,
}: {
  place: CampusLocation;
  theme: PlaceTheme;
  icon: IconName;
  photo?: PlacePhoto;
  photoCount: number;
  compact: boolean;
  open?: { open: boolean; text: string };
  address: string;
  onPhotos: () => void;
}) {
  const source = (compact && photo?.small) || photo?.source;
  return (
    <View style={[styles.hero, compact && styles.heroCompact, { backgroundColor: photo?.color ?? theme.deep }]}>
      {source ? (
        <Image source={source} style={imageFill} resizeMode="cover" accessibilityLabel={photo?.caption ?? `Photo of ${place.name}`} />
      ) : (
        // No photo: a poster in the place's colors, with its icon drawn large.
        <LinearGradient colors={[theme.accent, theme.deep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill}>
          <View style={[styles.ring, { width: 640, height: 640, right: -180, top: -260 }]} />
          <View style={[styles.ring, { width: 420, height: 420, right: -60, top: -120 }]} />
          <View style={styles.posterIcon}>
            <MaterialCommunityIcons name={icon} size={compact ? 180 : 260} color="rgba(255,255,255,0.14)" />
          </View>
        </LinearGradient>
      )}
      <LinearGradient
        colors={['rgba(4,30,66,0.35)', 'rgba(4,30,66,0)', 'rgba(4,30,66,0.55)', 'rgba(4,30,66,0.92)']}
        locations={[0, 0.3, 0.65, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.heroInner, compact && styles.heroInnerCompact]}>
        <View style={{ flex: 1 }} />
        <View style={styles.heroChips}>
          <View style={[styles.kindChip, { backgroundColor: theme.accent }]}>
            <MaterialCommunityIcons name={icon} size={15} color={colors.white} />
            <Text style={styles.kindChipText}>{PLACE_THEMES[place.category].noun}</Text>
          </View>
          {open && (
            <View style={[styles.kindChip, { backgroundColor: open.open ? '#1E8F55' : 'rgba(255,255,255,0.22)' }]}>
              <View style={[styles.liveDot, { backgroundColor: open.open ? '#B9F6CA' : '#FFD7D7' }]} />
              <Text style={styles.kindChipText}>{open.text}</Text>
            </View>
          )}
        </View>
        <Text style={[styles.heroTitle, compact && styles.heroTitleCompact]} accessibilityRole="header">
          {place.name}
        </Text>
        <View style={[styles.heroRule, { backgroundColor: theme.accent }]} />
        <View style={styles.heroBottom}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
            <MaterialCommunityIcons name="map-marker-outline" size={17} color="rgba(255,255,255,0.9)" />
            <Text style={styles.heroAddress} numberOfLines={2}>
              {address}
            </Text>
          </View>
          {photoCount > 0 && (
            <Pressable onPress={onPhotos} style={styles.glass} accessibilityRole="button">
              <MaterialCommunityIcons name="image-multiple-outline" size={17} color={colors.white} />
              <Text style={styles.glassText}>{photoCount === 1 ? 'View photo' : `${photoCount} photos`}</Text>
            </Pressable>
          )}
        </View>
        {photo?.credit && <Text style={styles.heroCredit}>{photo.credit.replace(/^Photo: /, 'Photo: ')}</Text>}
      </View>
    </View>
  );
}

// ------------------------------------------------------------------ Pieces

function Card({ children, compact, style }: { children: ReactNode; compact: boolean; style?: ViewStyle }) {
  return <View style={[styles.card, compact && styles.cardCompact, style]}>{children}</View>;
}

function SectionTitle({ icon, title, color }: { icon: IconName; title: string; color: string }) {
  return (
    <View style={styles.sectionTitle}>
      <View style={[styles.sectionIcon, { backgroundColor: color }]}>
        <MaterialCommunityIcons name={icon} size={16} color={colors.white} />
      </View>
      <Text style={styles.sectionText}>{title}</Text>
    </View>
  );
}

function ActionButton({
  icon,
  label,
  color,
  primary,
  onPress,
}: {
  icon: IconName;
  label: string;
  color: string;
  primary?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ hovered, pressed }: any) => [
        styles.actionButton,
        primary ? { backgroundColor: color, borderColor: color } : { borderColor: `${color}40` },
        hovered && { transform: [{ translateY: -1 }] },
        pressed && { opacity: 0.85 },
      ]}
      accessibilityRole="button"
    >
      <MaterialCommunityIcons name={icon} size={18} color={primary ? colors.white : color} />
      <Text style={[styles.actionText, { color: primary ? colors.white : colors.navy }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function FactTile({ fact, color, compact }: { fact: Fact; color: string; compact: boolean }) {
  return (
    <View style={[styles.fact, compact && styles.factCompact, { borderTopColor: color }]}>
      <View style={[styles.factIcon, { backgroundColor: `${color}1F` }]}>
        <MaterialCommunityIcons name={fact.icon} size={20} color={color} />
      </View>
      <Text style={styles.factLabel}>{fact.label}</Text>
      <Text style={styles.factValue}>{fact.value}</Text>
    </View>
  );
}

function RowAction({
  icon,
  color,
  title,
  sub,
  onPress,
}: {
  icon: IconName;
  color: string;
  title: string;
  sub?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ hovered }: any) => [styles.row, { backgroundColor: hovered ? `${color}1F` : `${color}10` }]}
      accessibilityRole="button"
    >
      <View style={[styles.rowIcon, { backgroundColor: color }]}>
        <MaterialCommunityIcons name={icon} size={18} color={colors.white} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {title}
        </Text>
        {!!sub && (
          <Text style={styles.rowSub} numberOfLines={2}>
            {sub}
          </Text>
        )}
      </View>
      <MaterialCommunityIcons name="chevron-right" size={20} color={colors.navy} />
    </Pressable>
  );
}

function Skeleton({ lines }: { lines: number }) {
  return (
    <View style={{ gap: 10, paddingVertical: 4 }} accessibilityLabel="Loading">
      {Array.from({ length: lines }, (_, i) => (
        <View key={i} style={[styles.skeleton, { width: i === lines - 1 ? '60%' : '100%' }]} />
      ))}
    </View>
  );
}

/**
 * A small, non-interactive map of where the place is: OpenStreetMap tiles
 * around the point (3 x 3 at zoom 17), shifted so the point sits in the middle.
 */
function MiniMap({ place, icon, color }: { place: CampusLocation; icon: IconName; color: string }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const Z = 17;
  const n = 2 ** Z;
  const xt = ((place.lng + 180) / 360) * n;
  const latRad = (place.lat * Math.PI) / 180;
  const yt = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  const ix = Math.floor(xt);
  const iy = Math.floor(yt);
  const offX = size.w / 2 - (xt - ix) * 256;
  const offY = size.h / 2 - (yt - iy) * 256;
  const tiles = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++)
      tiles.push(
        <Image
          key={`${dx},${dy}`}
          source={{ uri: `https://tile.openstreetmap.org/${Z}/${ix + dx}/${iy + dy}.png` }}
          style={{ position: 'absolute', width: 256, height: 256, left: offX + dx * 256, top: offY + dy * 256 }}
        />,
      );
  return (
    <Pressable
      style={styles.miniMap}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      onPress={() => router.push(`/map?to=${place.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`Map showing where ${place.name} is. Opens the full map.`}
    >
      {size.w > 0 && tiles}
      <View style={styles.miniPin} pointerEvents="none">
        <View style={[styles.miniPinHead, { backgroundColor: color }]}>
          <MaterialCommunityIcons name={icon} size={18} color={colors.white} />
        </View>
        <View style={[styles.miniPinTip, { borderTopColor: color }]} />
      </View>
    </Pressable>
  );
}

/** One big photo and the rest beside it; tap to see them full size. */
function Mosaic({ photos, compact, onOpen, name }: { photos: PlacePhoto[]; compact: boolean; onOpen: (i: number) => void; name: string }) {
  const [first, ...rest] = photos;
  const side = rest.slice(0, 4);
  const tile = (p: PlacePhoto, i: number, style: ViewStyle) => (
    <Pressable
      key={i}
      onPress={() => onOpen(i)}
      style={[styles.mosaicTile, { backgroundColor: p.color ?? colors.keaneyTint }, style]}
      accessibilityRole="button"
      accessibilityLabel={`Open photo ${i + 1}${p.caption ? `: ${p.caption}` : ''}`}
    >
      <Image source={p.small ?? p.source} style={imageFill} resizeMode="cover" />
      {!!p.caption && (
        <LinearGradient colors={['rgba(4,30,66,0)', 'rgba(4,30,66,0.8)']} style={styles.mosaicCaption}>
          <Text style={styles.mosaicCaptionText} numberOfLines={2}>
            {p.caption}
          </Text>
        </LinearGradient>
      )}
      {i === 4 && photos.length > 5 && (
        <View style={styles.mosaicMore}>
          <Text style={styles.mosaicMoreText}>+{photos.length - 5}</Text>
        </View>
      )}
    </Pressable>
  );
  return (
    <View style={{ gap: 10 }} accessibilityLabel={`Photos of ${name}`}>
      <View style={[styles.mosaic, compact && styles.mosaicCompact]}>
        {tile(first, 0, compact ? { height: 220, width: '100%' } : { flex: 1.4, height: 380 })}
        <View style={[styles.mosaicSide, compact && styles.mosaicSideCompact]}>
          {side.map((p, j) =>
            tile(
              p,
              j + 1,
              compact
                ? { height: 110, flexBasis: '48%', flexGrow: 1 }
                : { height: side.length > 2 ? 185 : 380, flexBasis: '47%', flexGrow: 1 },
            ),
          )}
        </View>
      </View>
    </View>
  );
}

function Lightbox({ photos, start, name, onClose }: { photos: PlacePhoto[]; start: number; name: string; onClose: () => void }) {
  const [i, setI] = useState(start);
  const p = photos[i];
  const go = (d: number) => setI((i + d + photos.length) % photos.length);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.lightbox}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close photos" />
        <View style={styles.lightboxFrame} pointerEvents="box-none">
          <Image source={p.source} style={styles.lightboxImage} resizeMode="contain" accessibilityLabel={p.caption ?? `Photo of ${name}`} />
        </View>
        <View style={styles.lightboxBar}>
          <View style={{ flex: 1 }}>
            {!!p.caption && <Text style={styles.lightboxCaption}>{p.caption}</Text>}
            {!!p.credit && (
              <Text style={styles.lightboxCredit} onPress={p.url ? () => Linking.openURL(p.url!) : undefined}>
                {p.credit}
                {p.url ? (p.url.includes('flickr.com') ? ' · Flickr' : ' · Wikimedia Commons') : ''}
              </Text>
            )}
          </View>
          <Text style={styles.lightboxCount}>
            {i + 1} / {photos.length}
          </Text>
        </View>
        {photos.length > 1 && (
          <>
            <Pressable style={[styles.lightboxArrow, { left: 14 }]} onPress={() => go(-1)} accessibilityLabel="Previous photo">
              <MaterialCommunityIcons name="chevron-left" size={30} color={colors.white} />
            </Pressable>
            <Pressable style={[styles.lightboxArrow, { right: 14 }]} onPress={() => go(1)} accessibilityLabel="Next photo">
              <MaterialCommunityIcons name="chevron-right" size={30} color={colors.white} />
            </Pressable>
          </>
        )}
        <Pressable style={styles.lightboxClose} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close photos">
          <MaterialCommunityIcons name="close" size={24} color={colors.white} />
        </Pressable>
      </View>
    </Modal>
  );
}

/** Every classroom as a bar sized by its seats, biggest first. */
function Classrooms({ rooms, theme, compact }: { rooms: { room: string; seats: number }[]; theme: PlaceTheme; compact: boolean }) {
  const sorted = [...rooms].sort((a, b) => b.seats - a.seats);
  const max = sorted[0].seats;
  const total = rooms.reduce((s, r) => s + r.seats, 0);
  return (
    <Card compact={compact}>
      <SectionTitle icon="google-classroom" title="Classrooms" color={theme.accent} />
      <Text style={styles.muted}>
        {rooms.length} general-purpose {rooms.length === 1 ? 'room' : 'rooms'}, {total.toLocaleString()} seats in all.
      </Text>
      <View style={styles.rooms}>
        {sorted.map((r, i) => (
          <View key={r.room} style={[styles.roomRow, compact && styles.roomRowCompact]}>
            <Text style={styles.roomName}>{r.room === 'AUD' ? 'Auditorium' : `Room ${r.room}`}</Text>
            <View style={styles.roomTrack}>
              <View
                style={[
                  styles.roomBar,
                  { width: `${Math.max(6, (r.seats / max) * 100)}%`, backgroundColor: i === 0 ? theme.accent : `${theme.accent}99` },
                ]}
              />
            </View>
            <Text style={styles.roomSeats}>{r.seats}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

function NearbyCard({ place, minutes }: { place: CampusLocation; minutes: number }) {
  const theme = PLACE_THEMES[place.category];
  const photo = placePhoto(place.id);
  const icon = place.icon ?? CATEGORY_META[place.category].icon;
  return (
    <Pressable
      onPress={() => router.push(`/place/${place.id}`)}
      onHoverIn={() => prefetchDetails(place.id)}
      onPressIn={() => prefetchDetails(place.id)}
      style={({ hovered }: any) => [styles.nearbyCard, hovered && { transform: [{ translateY: -2 }] }]}
      accessibilityRole="link"
    >
      <View style={[styles.nearbyArt, { backgroundColor: theme.tint }]}>
        {photo ? (
          <Image source={photo as ImageSourcePropType} style={imageFill} resizeMode="cover" />
        ) : (
          <MaterialCommunityIcons name={icon} size={40} color={theme.accent} />
        )}
        <View style={[styles.nearbyBadge, { backgroundColor: theme.accent }]}>
          <MaterialCommunityIcons name="walk" size={13} color={colors.white} />
          <Text style={styles.nearbyBadgeText}>{minutes} min</Text>
        </View>
      </View>
      <View style={{ padding: 12, gap: 2 }}>
        <Text style={styles.nearbyName} numberOfLines={2}>
          {place.name}
        </Text>
        <Text style={styles.nearbyKind} numberOfLines={1}>
          {PLACE_THEMES[place.category].noun}
        </Text>
      </View>
    </Pressable>
  );
}

// ------------------------------------------------------------------ Styles

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  notFound: { alignItems: 'center', gap: 12, padding: 48 },
  notFoundTitle: { fontSize: 22, fontWeight: '800', color: colors.navy },
  notFoundButton: { backgroundColor: colors.navy, borderRadius: radius.pill, paddingHorizontal: 20, paddingVertical: 12 },
  notFoundButtonText: { color: colors.white, fontWeight: '800' },

  hero: { height: 480, overflow: 'hidden' },
  heroCompact: { height: 380 },
  heroInner: { flex: 1, width: '100%', maxWidth: 1180, alignSelf: 'center', paddingHorizontal: 32, paddingTop: 20, paddingBottom: 64 },
  heroInnerCompact: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 54 },
  ring: { position: 'absolute', borderRadius: 9999, borderWidth: 34, borderColor: 'rgba(255,255,255,0.07)' },
  posterIcon: { position: 'absolute', right: '6%', bottom: '14%' },
  glass: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(4,30,66,0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  glassText: { color: colors.white, fontWeight: '700', fontSize: 14 },
  heroChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  kindChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill },
  kindChipText: { color: colors.white, fontWeight: '800', fontSize: 13 },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  heroTitle: { color: colors.white, fontSize: 54, lineHeight: 58, fontWeight: '900', letterSpacing: -1, maxWidth: 900 },
  heroTitleCompact: { fontSize: 34, lineHeight: 38, letterSpacing: -0.5 },
  heroRule: { width: 72, height: 6, borderRadius: 3, marginTop: 14, marginBottom: 14 },
  heroBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  heroAddress: { color: 'rgba(255,255,255,0.92)', fontSize: 15, fontWeight: '600' },
  heroCredit: {
    position: 'absolute',
    right: 16,
    top: 14,
    maxWidth: '55%',
    textAlign: 'right',
    color: 'rgba(255,255,255,0.75)',
    fontSize: 11,
  },

  page: { width: '100%', maxWidth: 1180, alignSelf: 'center', paddingHorizontal: 32, marginTop: -40 },
  pageCompact: { paddingHorizontal: 12, marginTop: -34 },
  actionBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    padding: 12,
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    ...shadow.card,
  },
  actionBarCompact: { gap: 8, padding: 10 },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 46,
    paddingHorizontal: 18,
    borderRadius: radius.pill,
    borderWidth: 2,
    backgroundColor: colors.white,
    // Web only: buttons lift on hover.
    ...({ transitionProperty: 'transform', transitionDuration: '120ms' } as object),
  },
  actionText: { fontWeight: '800', fontSize: 15 },

  glance: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  fact: {
    flexGrow: 1,
    flexBasis: 200,
    maxWidth: 380,
    padding: 16,
    gap: 4,
    borderRadius: radius.lg,
    backgroundColor: colors.white,
    borderTopWidth: 5,
    ...shadow.card,
    shadowOpacity: 0.06,
  },
  factCompact: { flexBasis: 150, padding: 12 },
  factIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  factLabel: { fontSize: 12, fontWeight: '800', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.6 },
  factValue: { fontSize: 15, lineHeight: 21, fontWeight: '700', color: colors.navy },

  twoCol: {},
  twoColWide: { flexDirection: 'row', alignItems: 'flex-start' },
  card: { backgroundColor: colors.white, borderRadius: radius.xl, padding: 24, gap: 16, ...shadow.card, shadowOpacity: 0.08 },
  cardCompact: { padding: 16, gap: 12, borderRadius: radius.lg },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sectionIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  sectionText: { fontSize: 20, fontWeight: '900', color: colors.navy, flexShrink: 1 },
  lede: { fontSize: 18, lineHeight: 29, color: colors.text, borderLeftWidth: 4, paddingLeft: 16 },
  ledeCompact: { fontSize: 16, lineHeight: 25, paddingLeft: 12 },
  muted: { fontSize: 14, color: colors.textMuted, lineHeight: 20 },
  small: { fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  highlights: { gap: 8 },
  highlight: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12, borderRadius: radius.md },
  highlightDot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  highlightText: { flex: 1, fontSize: 15, lineHeight: 22, color: colors.text },
  skeleton: { height: 16, borderRadius: 8, backgroundColor: colors.keaneyTint },

  address: { fontSize: 15, fontWeight: '700', color: colors.navy },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: radius.md },
  rowIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: 15, fontWeight: '800', color: colors.navy },
  rowSub: { fontSize: 13, color: colors.textMuted },
  miniMap: {
    width: '100%',
    height: 170,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.keaneyTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniPin: { alignItems: 'center', marginTop: -30 },
  miniPinHead: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.white,
    ...shadow.card,
  },
  miniPinTip: {
    width: 0,
    height: 0,
    borderLeftWidth: 7,
    borderRightWidth: 7,
    borderTopWidth: 9,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    marginTop: -2,
  },

  mosaic: { flexDirection: 'row', gap: 10 },
  mosaicCompact: { flexDirection: 'column' },
  mosaicSide: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  mosaicSideCompact: { flex: undefined },
  mosaicTile: { borderRadius: radius.lg, overflow: 'hidden' },
  mosaicCaption: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12, paddingTop: 24, paddingBottom: 10 },
  mosaicCaptionText: { color: colors.white, fontSize: 13, fontWeight: '700' },
  mosaicMore: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(4,30,66,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mosaicMoreText: { color: colors.white, fontSize: 28, fontWeight: '900' },
  lightbox: { flex: 1, backgroundColor: 'rgba(2,12,28,0.94)', justifyContent: 'center' },
  lightboxFrame: { flex: 1, margin: 56, marginBottom: 90 },
  lightboxImage: { width: '100%', height: '100%' },
  lightboxBar: { position: 'absolute', left: 20, right: 20, bottom: 20, flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  lightboxCaption: { color: colors.white, fontSize: 16, fontWeight: '800' },
  lightboxCredit: { color: 'rgba(255,255,255,0.7)', fontSize: 12, marginTop: 2 },
  lightboxCount: { color: 'rgba(255,255,255,0.8)', fontWeight: '700' },
  lightboxArrow: {
    position: 'absolute',
    top: '45%',
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightboxClose: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  rooms: { gap: 6 },
  roomRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  roomRowCompact: { gap: 8 },
  roomName: { width: 110, fontSize: 14, fontWeight: '700', color: colors.navy },
  roomTrack: { flex: 1, height: 14, borderRadius: 7, backgroundColor: colors.background, overflow: 'hidden' },
  roomBar: { height: '100%', borderRadius: 7 },
  roomSeats: { width: 44, textAlign: 'right', fontSize: 14, fontWeight: '800', color: colors.navy, fontVariant: ['tabular-nums'] },

  events: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  event: { flexGrow: 1, flexBasis: 260, maxWidth: 420 },
  prices: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  price: {
    flexGrow: 1,
    flexBasis: 150,
    gap: 2,
    padding: 14,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    borderTopWidth: 4,
  },
  priceLabel: { fontSize: 14, fontWeight: '800', color: colors.navy },
  priceValue: { fontSize: 28, fontWeight: '900', color: colors.navy },

  nearbyCard: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    overflow: 'hidden',
    ...shadow.card,
    shadowOpacity: 0.08,
    ...({ transitionProperty: 'transform', transitionDuration: '140ms' } as object),
  },
  nearbyArt: { height: 110, alignItems: 'center', justifyContent: 'center' },
  nearbyBadge: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  nearbyBadgeText: { color: colors.white, fontSize: 12, fontWeight: '800' },
  nearbyName: { fontSize: 15, fontWeight: '800', color: colors.navy },
  nearbyKind: { fontSize: 12, color: colors.textMuted },

  source: { fontSize: 14, color: colors.text },
  sourceLink: { fontSize: 14, color: '#1D5C9E', textDecorationLine: 'underline' },
});
