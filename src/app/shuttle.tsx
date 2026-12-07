import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@/components/Icon';
import { Header } from '@/components/Header';
import { DeparturesBoard } from '@/components/shuttle/DeparturesBoard';
import { ExpandableFrame } from '@/components/shuttle/ExpandableFrame';
import { ShuttleMap } from '@/components/shuttle/ShuttleMap';
import type { ShuttleMapHandle } from '@/components/shuttle/types';
import {
  FACTS,
  FINALS_NOTE,
  LINKS,
  ON_DEMAND,
  PRICING,
  ROUTE_INFO,
  SNAPSHOT_ROUTES,
  SOURCES,
  routeSchedule,
  weekRows,
  type ShuttleRoute,
} from '@/data/shuttle';
import type { IconName } from '@/data/locations';
import { useShuttleLive } from '@/lib/shuttleLive';
import { useShuttleBoard } from '@/lib/useShuttleBoard';
import { requestCompassPermission } from '@/lib/useCompass';
import { breakpoints, colors, radius, shadow } from '@/theme';

const GOLD = '#F2B705';
const LIVE_GREEN = '#0F8F7E';
const open = (url: string) => Linking.openURL(url);
// Read only from event handlers (taps and scrolls), never while rendering.
const clockMs = () => Date.now();

type Tab = 'map' | 'routes' | 'schedule' | 'fares' | 'signup';
// The sections; whichever starts last above the reading line is the one you're in.
const SCROLL_ORDER: Tab[] = ['map', 'fares', 'routes', 'schedule', 'signup'];
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'map', label: 'Live map', icon: 'map-marker-radius' },
  { id: 'routes', label: 'Routes', icon: 'routes' },
  { id: 'schedule', label: 'Schedule', icon: 'calendar-clock' },
  { id: 'fares', label: 'Fares', icon: 'ticket-confirmation-outline' },
  { id: 'signup', label: 'Sign up', icon: 'account-plus-outline' },
];

/** The URI shuttle: live buses on a map, routes, run times, fares and sign-up. */
export default function ShuttleScreen() {
  const { width } = useWindowDimensions();
  const compact = width < breakpoints.tablet;
  const wide = width >= 1000;

  const live = useShuttleLive();
  const routes = live.routes;
  const [showRoutes, setShowRoutes] = useState(false);
  const [enabled, setEnabled] = useState(() => new Set(SNAPSHOT_ROUTES.map((r) => r.id)));
  const [focus, setFocus] = useState<number>();
  const [panel, setPanel] = useState(false);
  // Where you are, the stop (or building) the departures board is for, and the board.
  const sb = useShuttleBoard(live);
  // The map, pulled open to fill the screen.
  const [expanded, setExpanded] = useState(false);
  const mapHandle = useRef<ShuttleMapHandle | null>(null);
  const onMapReady = useCallback((h: ShuttleMapHandle) => {
    mapHandle.current = h;
  }, []);
  const onShift = useCallback((dx: number, dy: number) => mapHandle.current?.shifted(dx, dy), []);
  const onGlide = useCallback((dx: number, dy: number, ms: number) => mapHandle.current?.glide(dx, dy, ms), []);
  const collapse = useCallback(() => setExpanded(false), []);
  // Opens or closes the frame at once, from the tap itself (see ExpandableFrame).
  const frameMove = useRef<((open: boolean) => void) | null>(null);
  const onFrameHandle = useCallback((move: (open: boolean) => void) => {
    frameMove.current = move;
  }, []);
  const pick = sb.pick;
  const pickFromMap = useCallback(
    (id: number) => {
      pick(id);
      setExpanded(false);
    },
    [pick],
  );
  useEffect(() => {
    // Filling the screen, the mouse wheel zooms the map; in the page it scrolls the page.
    mapHandle.current?.wheelZoom(expanded);
  }, [expanded]);
  const locate = () => {
    // iPhones only share the compass after a tap asks for it.
    requestCompassPermission();
    if (sb.fix) mapHandle.current?.centerOn(sb.fix.position, 17);
  };

  const buses = [...live.tracks.values()];
  const runningByRoute = new Map<number, number>();
  for (const b of buses) runningByRoute.set(b.routeId, (runningByRoute.get(b.routeId) ?? 0) + 1);

  // Section jumps: positions in one stable map (written on layout, read on tap).
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [pos] = useState(() => new Map<Tab | 'page' | 'grid' | 'side', number>());
  const [activeTab, setActiveTab] = useState<Tab>('map');
  const tabBar = useRef<ComponentRef<typeof ScrollView>>(null);
  const [tabX] = useState(() => new Map<Tab, number>());
  useEffect(() => {
    tabBar.current?.scrollTo({ x: Math.max(0, (tabX.get(activeTab) ?? 0) - 12), animated: true });
  }, [activeTab, tabX]);
  // Where a section starts in the scrolling page, read when it's needed: live
  // content above it (bus chips, the routes panel) moves it after first layout.
  const [sections] = useState(() => new Map<Tab, ComponentRef<typeof View> | null>());
  const top = (t: Tab) => {
    const el = sections.get(t) as unknown as HTMLElement | null | undefined;
    const sc = scroll.current?.getScrollableNode?.() as HTMLElement | undefined;
    if (Platform.OS === 'web' && el?.getBoundingClientRect && sc?.getBoundingClientRect)
      return el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - 16;
    // Native: each spot is measured against its parent, so add up the boxes it sits in.
    const y = (k: Tab | 'page' | 'grid' | 'side') => pos.get(k) ?? 0;
    const inGrid = t === 'map' ? y('grid') : t === 'fares' ? y('grid') + y('side') : 0;
    return y('page') + inGrid + y(t) - 16;
  };
  // While a tap's scroll animates past other sections, the tab stays on what was tapped.
  const jumpUntil = useRef(0);
  const jump = (t: Tab) => {
    setActiveTab(t);
    jumpUntil.current = clockMs() + 900;
    scroll.current?.scrollTo({ y: Math.max(0, top(t)), animated: true });
  };
  // The highlighted tab follows the section you've scrolled to.
  const onScroll = (e: {
    nativeEvent: { contentOffset: { y: number }; layoutMeasurement: { height: number }; contentSize: { height: number } };
  }) => {
    if (clockMs() < jumpUntil.current) return;
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    const y = contentOffset.y + 80;
    const atEnd = contentOffset.y + layoutMeasurement.height >= contentSize.height - 8;
    let cur: Tab = 'map';
    let best = -Infinity;
    for (const t of SCROLL_ORDER) {
      const at = top(t);
      if (y >= at && at >= best) [cur, best] = [t, at];
    }
    if (atEnd) cur = 'signup';
    setActiveTab((a) => (a === cur ? a : cur));
  };
  const at = (t: Tab) => ({
    ref: (n: ComponentRef<typeof View> | null) => void sections.set(t, n),
    onLayout: (e: { nativeEvent: { layout: { y: number } } }) => void pos.set(t, e.nativeEvent.layout.y),
  });

  const showRoute = (id: number) => {
    setShowRoutes(true);
    setEnabled(new Set([id]));
    setFocus(id);
    jump('map');
  };
  const toggleRoute = (id: number) =>
    setEnabled((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const mapHeight = compact ? 360 : wide ? 520 : 440;

  return (
    <View style={styles.screen}>
      <Header crumbs={[{ label: 'Shuttle' }]} />
      {/* Section tabs: a fixed bar above the scrolling page (a sticky header inside it misdraws on iPhone Safari) */}
      <View style={styles.tabsWrap}>
        <ScrollView
          ref={tabBar}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.tabs, compact && { paddingHorizontal: 12 }]}
        >
          {TABS.map((t) => {
            const on = activeTab === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => jump(t.id)}
                onLayout={(e) => void tabX.set(t.id, e.nativeEvent.layout.x)}
                style={[styles.tab, on && styles.tabOn]}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
              >
                <MaterialCommunityIcons name={t.icon} size={18} color={on ? colors.white : colors.navy} />
                <Text style={[styles.tabText, on && { color: colors.white }]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <ScrollView
        ref={scroll}
        contentContainerStyle={{ paddingBottom: 56 }}
        onScroll={onScroll}
        scrollEventThrottle={100}
        scrollEnabled={!expanded}
      >
        {/* Hero */}
        <LinearGradient
          colors={[colors.navy, '#0B3B7A']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.hero, compact && styles.heroCompact]}
        >
          {/* Rhody stripes */}
          <View style={[styles.stripe, { backgroundColor: colors.keaney, left: -40 }]} />
          <View style={[styles.stripe, { backgroundColor: GOLD, left: 4, opacity: 0.9 }]} />
          <View style={[styles.heroInner, compact && { gap: 14 }]}>
            <View style={styles.heroIcon}>
              <MaterialCommunityIcons name="bus" size={compact ? 30 : 40} color={colors.white} />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
              <Text style={[styles.heroTitle, compact && { fontSize: 36 }]}>URI Shuttle</Text>
              <Text style={styles.heroSub}>Live buses, routes, run times and fares. Free to ride, weekdays on the Kingston campus.</Text>
              <View style={styles.heroPills}>
                <LivePill count={buses.length} status={live.status} />
                <View style={styles.freePill}>
                  <MaterialCommunityIcons name="ticket-confirmation-outline" size={15} color={colors.navy} />
                  <Text style={styles.freePillText}>$0 · free for everyone</Text>
                </View>
              </View>
            </View>
          </View>
        </LinearGradient>

        {/* Content */}
        <View style={[styles.page, compact && styles.pageCompact]} onLayout={(e) => void pos.set('page', e.nativeEvent.layout.y)}>
          <View style={[styles.grid, wide && styles.gridWide]} onLayout={(e) => void pos.set('grid', e.nativeEvent.layout.y)}>
            {/* Live map */}
            <View style={[styles.mainCol, wide && { flex: 1.75 }]} {...at('map')}>
              <Card pad={false}>
                <View style={styles.mapHead}>
                  <Title icon="map-marker-radius" text="Live shuttle map" />
                  <UpdatedAgo status={live.status} updatedAt={live.updatedAt} />
                </View>
                <View style={{ height: mapHeight }}>
                  <ExpandableFrame expanded={expanded} onCollapse={collapse} onShift={onShift} onHandle={onFrameHandle} onGlide={onGlide}>
                    <ShuttleMap
                      live={live}
                      showRoutes={showRoutes}
                      enabled={enabled}
                      focus={focus}
                      height={mapHeight}
                      userFix={sb.fix}
                      compass={sb.compass}
                      target={sb.mapTarget}
                      walkPath={sb.walkPath}
                      onPickStop={pickFromMap}
                      onReady={onMapReady}
                    />
                    {/* Expand and locate */}
                    <View style={styles.mapTools} pointerEvents="box-none">
                      <Pressable
                        onPress={() => {
                          requestCompassPermission();
                          frameMove.current?.(!expanded);
                          setExpanded(!expanded);
                        }}
                        style={[styles.toolBtn, expanded && styles.toolBtnOn]}
                        accessibilityRole="button"
                        accessibilityLabel={expanded ? 'Shrink the map' : 'Enlarge the map'}
                      >
                        <MaterialCommunityIcons
                          name={expanded ? 'arrow-collapse' : 'arrow-expand'}
                          size={20}
                          color={expanded ? colors.white : colors.navy}
                        />
                      </Pressable>
                      {sb.fix && (
                        <Pressable onPress={locate} style={styles.toolBtn} accessibilityRole="button" accessibilityLabel="Show where I am">
                          <MaterialCommunityIcons name="crosshairs-gps" size={20} color="#1F5FD1" />
                        </Pressable>
                      )}
                    </View>
                    {/* The Routes overlay: one tap highlights every route; the list picks which */}
                    <View style={styles.overlay} pointerEvents="box-none">
                      <Pressable
                        onPress={() => {
                          if (!showRoutes) {
                            setShowRoutes(true);
                            setPanel(true);
                          } else setPanel((p) => !p);
                        }}
                        style={[styles.routesBtn, showRoutes && styles.routesBtnOn]}
                        accessibilityRole="button"
                        accessibilityState={{ expanded: panel }}
                        accessibilityLabel="Routes"
                      >
                        <MaterialCommunityIcons name="layers-outline" size={18} color={showRoutes ? colors.white : colors.navy} />
                        <Text style={[styles.routesBtnText, showRoutes && { color: colors.white }]}>Routes</Text>
                        <MaterialCommunityIcons
                          name={panel ? 'chevron-up' : 'chevron-down'}
                          size={18}
                          color={showRoutes ? colors.white : colors.navy}
                        />
                      </Pressable>
                      {panel && (
                        <View style={styles.routesPanel}>
                          {routes.map((r) => {
                            const on = enabled.has(r.id);
                            const n = runningByRoute.get(r.id) ?? 0;
                            return (
                              <Pressable
                                key={r.id}
                                onPress={() => toggleRoute(r.id)}
                                style={styles.routeToggle}
                                accessibilityRole="checkbox"
                                accessibilityState={{ checked: on }}
                              >
                                <MaterialCommunityIcons
                                  name={on ? 'checkbox-marked' : 'checkbox-blank-outline'}
                                  size={20}
                                  color={on ? colors.navy : colors.gray}
                                />
                                <View style={[styles.swatch, { backgroundColor: r.color }]} />
                                <Text style={styles.routeToggleText} numberOfLines={1}>
                                  {ROUTE_INFO[r.id]?.short ?? r.name}
                                </Text>
                                {n > 0 && <Text style={styles.routeToggleLive}>{n} live</Text>}
                              </Pressable>
                            );
                          })}
                          <View style={styles.panelFoot}>
                            <Pressable onPress={() => setEnabled(new Set(routes.map((r) => r.id)))}>
                              <Text style={styles.panelLink}>All</Text>
                            </Pressable>
                            <Pressable
                              onPress={() => {
                                setShowRoutes(false);
                                setPanel(false);
                                setFocus(undefined);
                              }}
                            >
                              <Text style={styles.panelLink}>Hide routes</Text>
                            </Pressable>
                          </View>
                        </View>
                      )}
                    </View>
                  </ExpandableFrame>
                </View>
                {/* Buses on the road */}
                <View style={styles.busList}>
                  {buses.length === 0 ? (
                    <View style={styles.noBus}>
                      <MaterialCommunityIcons name="bus-clock" size={20} color={colors.textMuted} />
                      <Text style={styles.body}>
                        {live.status === 'loading' ? 'Looking for buses…' : 'No shuttles are on the road right now. Run times are below.'}
                      </Text>
                    </View>
                  ) : (
                    buses.map((b) => {
                      const route = routes.find((r) => r.id === b.routeId);
                      return (
                        <Pressable key={b.id} onPress={() => setFocus(b.routeId)} style={styles.busChip} accessibilityRole="button">
                          <View style={[styles.busDot, { backgroundColor: route?.color ?? colors.keaney }]}>
                            <MaterialCommunityIcons name="bus-side" size={13} color={colors.navy} />
                          </View>
                          <View>
                            <Text style={styles.busName}>
                              {ROUTE_INFO[b.routeId]?.short ?? route?.name ?? 'Shuttle'} · bus {b.name}
                            </Text>
                            <Text style={styles.small}>
                              {Math.round(b.next.speed) > 1 ? `Moving · ${Math.round(b.next.speed)} mph` : 'Stopped'}
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })
                  )}
                </View>
              </Card>
            </View>

            {/* Side: run times, fares, sign up */}
            <View style={[styles.sideCol, wide && { flex: 1 }]} onLayout={(e) => void pos.set('side', e.nativeEvent.layout.y)}>
              {sb.where && (
                <DeparturesBoard
                  board={sb.board}
                  version={sb.version}
                  where={sb.where}
                  routes={routes}
                  stops={sb.stops}
                  loading={sb.loading}
                  picked={sb.picked}
                  onPick={sb.pick}
                  onUseNearest={sb.backToNearest}
                  onShowOnMap={() => {
                    jump('map');
                    if (sb.mapTarget) mapHandle.current?.centerOn(sb.mapTarget, 17);
                  }}
                />
              )}
              <Card>
                <Title icon="clock-outline" text="Running today" />
                {routes.map((r) => {
                  const s = routeSchedule(r.id);
                  const n = runningByRoute.get(r.id) ?? 0;
                  return (
                    <View key={r.id} style={styles.runRow}>
                      <View style={[styles.swatchTall, { backgroundColor: r.color }]} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.runName}>{ROUTE_INFO[r.id]?.short ?? r.name}</Text>
                        <Text style={styles.small}>{s.text}</Text>
                      </View>
                      {n > 0 ? (
                        <View style={styles.liveTag}>
                          <View style={styles.liveDot} />
                          <Text style={styles.liveTagText}>{n} LIVE</Text>
                        </View>
                      ) : (
                        <Text style={[styles.small, { fontWeight: '800' }]}>{s.running ? 'Scheduled' : 'Off'}</Text>
                      )}
                    </View>
                  );
                })}
                <Text style={styles.small}>{FINALS_NOTE}</Text>
              </Card>

              <View {...at('fares')}>
                <Card>
                  <Title icon="ticket-confirmation-outline" text="Current fare" />
                  <View style={styles.fareBig}>
                    <Text style={styles.fareValue}>$0</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fareTitle}>Campus shuttles are free</Text>
                      <Text style={styles.small}>For students, faculty, staff and visitors.</Text>
                    </View>
                  </View>
                  <Fare price={PRICING.onDemand.price} title="Rhody On-Demand" text={PRICING.onDemand.text} />
                  <Fare price={PRICING.ripta.price} title="RIPTA buses (U-Pass)" text={PRICING.ripta.text} />
                  <Fare price={PRICING.charter.price} title="Event shuttle" text={PRICING.charter.text} />
                  <View style={styles.sourceRow}>
                    {PRICING.sources.map((s) => (
                      <Text key={s.url} style={styles.link} onPress={() => open(s.url)}>
                        {s.label}
                      </Text>
                    ))}
                  </View>
                </Card>
              </View>
            </View>
          </View>

          {/* Routes */}
          <View {...at('routes')}>
            <SectionTitle icon="routes" text="Routes" sub="Tap a route to see it on the live map." />
            <View style={[styles.routeCards, !compact && styles.routeCardsWide]}>
              {routes.map((r) => (
                <RouteCard key={r.id} route={r} live={runningByRoute.get(r.id) ?? 0} onShow={() => showRoute(r.id)} compact={compact} />
              ))}
            </View>
          </View>

          {/* Schedule */}
          <View {...at('schedule')}>
            <SectionTitle
              icon="calendar-clock"
              text="Schedule"
              sub="Weekdays while classes are in session. No service on weekends, breaks or major holidays."
            />
            <Card>
              <View style={styles.notice}>
                <MaterialCommunityIcons name="calendar-alert" size={18} color="#B4540F" />
                <Text style={styles.noticeText}>{FINALS_NOTE}</Text>
              </View>
              {routes.map((r) => {
                const info = ROUTE_INFO[r.id];
                return (
                  <View key={r.id} style={[styles.schedRow, compact && { flexDirection: 'column', alignItems: 'flex-start', gap: 4 }]}>
                    <View style={styles.schedName}>
                      <View style={[styles.swatch, { backgroundColor: r.color }]} />
                      <Text style={styles.runName}>{info?.short ?? r.name}</Text>
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      {weekRows(r.id).map((w) => (
                        <Text key={w.days} style={styles.body}>
                          <Text style={{ fontWeight: '800' }}>{w.days}</Text> {w.text}
                        </Text>
                      ))}
                    </View>
                    <Text style={styles.small}>{info?.frequency ?? ''}</Text>
                  </View>
                );
              })}
              <View style={styles.schedRow}>
                <View style={styles.schedName}>
                  <MaterialCommunityIcons name="car-clock" size={16} color={colors.navy} />
                  <Text style={styles.runName}>On-Demand</Text>
                </View>
                <Text style={[styles.body, { flex: 1 }]}>{ON_DEMAND.hours}</Text>
              </View>
              {FACTS.map((f) => (
                <View key={f} style={styles.bullet}>
                  <MaterialCommunityIcons name="information-outline" size={16} color={colors.keaney} style={{ marginTop: 2 }} />
                  <Text style={styles.body}>{f}</Text>
                </View>
              ))}
            </Card>
          </View>

          {/* Sign up */}
          <View {...at('signup')}>
            <SectionTitle
              icon="account-plus-outline"
              text="Sign up & links"
              sub="The campus shuttles need no sign-up. Evening On-Demand rides do, in the TransLoc app."
            />
            <View style={[styles.grid, wide && styles.gridWide]}>
              <View style={[styles.mainCol, wide && { flex: 1 }]}>
                <Card>
                  <Title icon="car-clock" text="Rhody On-Demand" />
                  <Text style={styles.body}>{ON_DEMAND.area}</Text>
                  {ON_DEMAND.steps.map((s, i) => (
                    <View key={s} style={styles.step}>
                      <View style={styles.stepNum}>
                        <Text style={styles.stepNumText}>{i + 1}</Text>
                      </View>
                      <Text style={styles.body}>{s}</Text>
                    </View>
                  ))}
                  <Text style={styles.small}>{ON_DEMAND.noShow}</Text>
                  <Pressable onPress={() => open('https://transloc.com/app/')} style={styles.cta} accessibilityRole="link">
                    <MaterialCommunityIcons name="cellphone-arrow-down" size={18} color={colors.white} />
                    <Text style={styles.ctaText}>Get the TransLoc app</Text>
                  </Pressable>
                </Card>
              </View>
              <View style={[styles.sideCol, wide && { flex: 1 }]}>
                <Card>
                  <Title icon="link-variant" text="Quick links" />
                  {LINKS.map((l) => (
                    <Pressable
                      key={l.id}
                      onPress={() => open(l.url)}
                      style={({ hovered }: any) => [styles.linkRow, hovered && { backgroundColor: colors.keaneyTint }]}
                      accessibilityRole="link"
                    >
                      <MaterialCommunityIcons name={l.icon as IconName} size={20} color={colors.navy} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.linkLabel}>{l.label}</Text>
                        <Text style={styles.small}>{l.sub}</Text>
                      </View>
                      <MaterialCommunityIcons name="open-in-new" size={16} color={colors.textMuted} />
                    </Pressable>
                  ))}
                </Card>
              </View>
            </View>
          </View>

          <Text style={styles.sources}>
            Sources:{' '}
            {SOURCES.map((s, i) => (
              <Text key={s.url}>
                <Text style={styles.link} onPress={() => open(s.url)}>
                  {s.label}
                </Text>
                {i < SOURCES.length - 1 ? '; ' : '.'}
              </Text>
            ))}{' '}
            Bus positions and arrival estimates come live from TransLoc; RhodyFind isn’t affiliated with URI Transportation.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

/** "Updated 4s ago": its own once-a-second clock, so only this line redraws each second. */
function UpdatedAgo({ status, updatedAt }: { status: string; updatedAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const ago = updatedAt ? Math.max(0, Math.round((now - updatedAt) / 1000)) : undefined;
  return (
    <Text style={styles.small}>
      {status === 'error'
        ? 'Can’t reach TransLoc right now; retrying…'
        : ago === undefined
          ? 'Connecting to TransLoc…'
          : `Updated ${ago < 5 ? 'just now' : `${ago}s ago`} · every 3 s`}
    </Text>
  );
}

function Card({ children, pad = true }: { children: ReactNode; pad?: boolean }) {
  return <View style={[styles.card, pad && { padding: 20 }]}>{children}</View>;
}

function Title({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.titleRow}>
      <MaterialCommunityIcons name={icon} size={20} color={colors.navy} />
      <Text style={styles.title}>{text}</Text>
    </View>
  );
}

function SectionTitle({ icon, text, sub }: { icon: IconName; text: string; sub: string }) {
  return (
    <View style={{ gap: 4, marginBottom: 12 }}>
      <View style={styles.titleRow}>
        <MaterialCommunityIcons name={icon} size={24} color={colors.navy} />
        <Text style={styles.h2}>{text}</Text>
      </View>
      <Text style={styles.muted}>{sub}</Text>
    </View>
  );
}

function LivePill({ count, status }: { count: number; status: string }) {
  const on = count > 0;
  return (
    <View style={[styles.livePill, !on && { backgroundColor: 'rgba(255,255,255,0.12)' }]}>
      <View style={[styles.liveDot, !on && { backgroundColor: '#B9C6D8' }]} />
      <Text style={styles.livePillText}>
        {status === 'loading' ? 'Connecting…' : on ? `${count} bus${count === 1 ? '' : 'es'} running now` : 'No buses running now'}
      </Text>
    </View>
  );
}

function Fare({ price, title, text }: { price: string; title: string; text: string }) {
  return (
    <View style={styles.fareRow}>
      <Text style={styles.farePrice}>{price}</Text>
      <View style={{ flex: 1 }}>
        <Text style={styles.fareTitle}>{title}</Text>
        <Text style={styles.small}>{text}</Text>
      </View>
    </View>
  );
}

function RouteCard({ route, live, onShow, compact }: { route: ShuttleRoute; live: number; onShow: () => void; compact: boolean }) {
  const [openStops, setOpenStops] = useState(false);
  const info = ROUTE_INFO[route.id];
  const s = routeSchedule(route.id);
  return (
    // Side by side (three to a row) only when the row wraps; stacked on a phone, a
    // percentage basis would be read as a height and stretch the card over the next section.
    <View style={[styles.routeCard, { borderTopColor: route.color }, !compact && { flexBasis: '31%' }]}>
      <View style={styles.routeHead}>
        <Text style={styles.routeName}>{info?.short ?? route.name}</Text>
        {live > 0 && (
          <View style={styles.liveTag}>
            <View style={styles.liveDot} />
            <Text style={styles.liveTagText}>{live} LIVE</Text>
          </View>
        )}
      </View>
      {info && <Text style={styles.body}>{info.serves}</Text>}
      <View style={styles.routeMeta}>
        {info?.frequency && <Meta icon="timer-outline" text={info.frequency} />}
        <Meta icon="clock-outline" text={s.text} />
        <Meta icon="map-marker-multiple-outline" text={`${route.stops.length} stops`} />
      </View>
      {info?.note && <Text style={styles.small}>{info.note}</Text>}
      {openStops && (
        <View style={styles.stops}>
          {route.stops.map((st, i) => (
            <View key={st.id} style={styles.stopRow}>
              <View style={[styles.stopDot, { borderColor: route.color }]} />
              {i < route.stops.length - 1 && <View style={[styles.stopLine, { backgroundColor: route.color }]} />}
              <Text style={styles.stopName}>{st.name}</Text>
            </View>
          ))}
        </View>
      )}
      <View style={styles.routeActions}>
        <Pressable onPress={onShow} style={styles.showBtn} accessibilityRole="button">
          <MaterialCommunityIcons name="map-search-outline" size={16} color={colors.white} />
          <Text style={styles.showBtnText}>Show on map</Text>
        </Pressable>
        <Pressable
          onPress={() => setOpenStops((v) => !v)}
          style={styles.stopsBtn}
          accessibilityRole="button"
          accessibilityState={{ expanded: openStops }}
        >
          <Text style={styles.stopsBtnText}>{openStops ? 'Hide stops' : 'Stops'}</Text>
          <MaterialCommunityIcons name={openStops ? 'chevron-up' : 'chevron-down'} size={16} color={colors.navy} />
        </Pressable>
      </View>
    </View>
  );
}

function Meta({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.meta}>
      <MaterialCommunityIcons name={icon} size={14} color={colors.navy} />
      <Text style={styles.metaText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },

  hero: { paddingTop: 40, paddingBottom: 40, paddingHorizontal: 24, overflow: 'hidden' },
  heroCompact: { paddingTop: 28, paddingBottom: 28, paddingHorizontal: 16 },
  stripe: { position: 'absolute', top: -40, width: 34, height: 220, transform: [{ rotate: '35deg' }] },
  heroInner: { width: '100%', maxWidth: 1180, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 22 },
  heroIcon: {
    width: 84,
    height: 84,
    borderRadius: 22,
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  heroTitle: { color: colors.white, fontSize: 52, fontWeight: '900', letterSpacing: -1.2 },
  heroSub: { color: 'rgba(255,255,255,0.88)', fontSize: 17, lineHeight: 24 },
  heroPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(15,143,126,0.9)',
  },
  livePillText: { color: colors.white, fontWeight: '800', fontSize: 14 },
  freePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: GOLD,
  },
  freePillText: { color: colors.navy, fontWeight: '900', fontSize: 14 },

  // The map's moving layers stay painted inside its own box, so the page around it scrolls cleanly.
  mapTools: { position: 'absolute', top: 12, left: 12, zIndex: 1000, gap: 8 },
  toolBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#041E42',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  toolBtnOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  tabsWrap: { backgroundColor: colors.background, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  tabs: { gap: 8, paddingHorizontal: 24, minWidth: '100%', justifyContent: 'center' },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 42,
    paddingHorizontal: 18,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  tabText: { fontSize: 15, fontWeight: '800', color: colors.navy },

  page: { width: '100%', maxWidth: 1180, alignSelf: 'center', paddingHorizontal: 28, paddingTop: 20, gap: 26 },
  pageCompact: { paddingHorizontal: 12, gap: 20 },
  grid: { gap: 18 },
  gridWide: { flexDirection: 'row', alignItems: 'flex-start' },
  mainCol: { gap: 18, minWidth: 0 },
  sideCol: { gap: 18, minWidth: 0 },

  card: { backgroundColor: colors.white, borderRadius: radius.xl, gap: 10, overflow: 'hidden', ...shadow.card, shadowOpacity: 0.08 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 19, fontWeight: '900', color: colors.navy },
  h2: { fontSize: 26, fontWeight: '900', color: colors.navy, letterSpacing: -0.4 },
  body: { fontSize: 14, lineHeight: 20, color: colors.text, flexShrink: 1 },
  muted: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
  small: { fontSize: 12, lineHeight: 17, color: colors.textMuted },
  link: { fontSize: 12, color: colors.navy, textDecorationLine: 'underline' },

  mapHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 12,
  },
  overlay: { position: 'absolute', top: 12, right: 12, zIndex: 1000, alignItems: 'flex-end', gap: 8, maxWidth: 240 },
  routesBtn: {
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
  routesBtnOn: { backgroundColor: colors.navy },
  routesBtnText: { fontSize: 14, fontWeight: '900', color: colors.navy },
  routesPanel: { backgroundColor: colors.white, borderRadius: radius.md, padding: 8, gap: 2, minWidth: 210, ...shadow.card },
  routeToggle: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, paddingHorizontal: 4 },
  routeToggleText: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.text },
  routeToggleLive: { fontSize: 11, fontWeight: '900', color: LIVE_GREEN },
  panelFoot: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 6,
    paddingHorizontal: 4,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  panelLink: { fontSize: 13, fontWeight: '800', color: colors.navy, textDecorationLine: 'underline' },
  swatch: { width: 14, height: 14, borderRadius: 4, borderWidth: 1, borderColor: 'rgba(4,30,66,0.4)' },
  swatchTall: { width: 6, alignSelf: 'stretch', borderRadius: 3 },

  busList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 14 },
  noBus: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  busChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  busDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(4,30,66,0.3)',
  },
  busName: { fontSize: 13, fontWeight: '800', color: colors.navy },

  runRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  runName: { fontSize: 15, fontWeight: '800', color: colors.navy },
  liveTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    height: 22,
    borderRadius: radius.pill,
    backgroundColor: `${LIVE_GREEN}1A`,
  },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#3BE0B0' },
  liveTagText: { fontSize: 11, fontWeight: '900', color: LIVE_GREEN, letterSpacing: 0.5 },

  fareBig: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.keaneyTint,
  },
  fareValue: { fontSize: 44, fontWeight: '900', color: colors.navy },
  fareRow: { flexDirection: 'row', gap: 12, paddingVertical: 6 },
  farePrice: { width: 66, fontSize: 16, fontWeight: '900', color: colors.navy },
  fareTitle: { fontSize: 14, fontWeight: '800', color: colors.navy },
  sourceRow: { gap: 4, marginTop: 4 },

  routeCards: { gap: 14 },
  // Each card keeps its own height: opening one card's stops doesn't stretch its neighbors.
  routeCardsWide: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start' },
  routeCard: {
    flexGrow: 1,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: 16,
    gap: 8,
    borderTopWidth: 6,
    ...shadow.card,
    shadowOpacity: 0.07,
  },
  routeHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  routeName: { fontSize: 18, fontWeight: '900', color: colors.navy },
  routeMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    height: 24,
    borderRadius: radius.pill,
    backgroundColor: colors.keaneyTint,
  },
  metaText: { fontSize: 12, fontWeight: '700', color: colors.navy },
  stops: { paddingTop: 4 },
  stopRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 26 },
  stopDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 3, backgroundColor: colors.white, zIndex: 1 },
  stopLine: { position: 'absolute', left: 5, top: 18, width: 2, height: 18, opacity: 0.7 },
  stopName: { fontSize: 13, color: colors.text },
  routeActions: { flexDirection: 'row', gap: 8, marginTop: 'auto', paddingTop: 4 },
  showBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.navy,
  },
  showBtnText: { color: colors.white, fontWeight: '800', fontSize: 13 },
  stopsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  stopsBtnText: { color: colors.navy, fontWeight: '800', fontSize: 13 },

  notice: {
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    borderRadius: radius.md,
    borderLeftWidth: 4,
    borderLeftColor: '#B4540F',
    backgroundColor: '#FFF4E8',
  },
  noticeText: { flex: 1, fontSize: 13, lineHeight: 19, color: colors.text },
  schedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  schedName: { width: 150, flexDirection: 'row', alignItems: 'center', gap: 8 },
  bullet: { flexDirection: 'row', gap: 8 },

  step: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepNum: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  stepNumText: { color: colors.white, fontWeight: '900', fontSize: 13 },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: radius.pill,
    backgroundColor: colors.navy,
    marginTop: 4,
  },
  ctaText: { color: colors.white, fontWeight: '900', fontSize: 15 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 6, borderRadius: radius.md },
  linkLabel: { fontSize: 14, fontWeight: '800', color: colors.navy },
  sources: { fontSize: 11, lineHeight: 17, color: colors.textMuted },
});
