import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ROUTE_INFO, routeSchedule, type ShuttleRoute } from '@/data/shuttle';
import type { DepartureBoard } from '@/lib/departures';
import type { Stop } from '@/lib/shuttlePlace';
import { colors, radius } from '@/theme';

const GOLD = '#F2B705';

export type BoardWhere = {
  /** Key into the board (stop:<id> or place:<id>). */
  target: string;
  kind: 'stop' | 'place';
  name: string;
  /** Why this place: "Nearest stop", "You're in", "You picked". */
  reason: string;
  /** The walk to the stop, when known. */
  walkSeconds?: number;
  /** For a building: the stop to board at, and the walk there. */
  boardAt?: { name: string; walkSeconds: number };
  /** A note shown above the rows (location off, off campus). */
  note?: string;
  routeIds: number[];
};

const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const walkText = (s: number) => `${Math.max(1, Math.round(s / 60))} min walk`;

// The sign's LED screen: amber characters that glow, on near-black.
const AMBER = '#FFB21E';
const LED_GREEN = '#4BE38A';
const SCREEN = '#070C16';
const LED_FONT = Platform.select({
  web: '"SF Mono", "DejaVu Sans Mono", ui-monospace, Menlo, Consolas, monospace',
  ios: 'Menlo',
  default: 'monospace',
});

/** Dark text on a light route color (Rhodyville's yellow), white on a dark one. */
function inkOn(hex: string) {
  const n = parseInt(hex.replace('#', ''), 16);
  const lum = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum > 150 ? colors.navy : '#fff';
}

/** A route's tile on the sign: its bus number, or its initials. */
const tileText = (bus: string, name: string) =>
  bus ||
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 3)
    .toUpperCase();

/**
 * The live departures board. The rows come straight from a range query on the
 * red-black tree (lib/departures.ts); a one-second clock re-runs that query
 * (O(log n + k)) so the countdowns tick and due buses roll off.
 */
export function DeparturesBoard({
  board,
  version,
  where,
  routes,
  stops,
  loading,
  picked,
  onPick,
  onUseNearest,
  onShowOnMap,
}: {
  board: DepartureBoard;
  /** Changes whenever the board is synced, so the rows refresh at once. */
  version: number;
  where: BoardWhere;
  routes: ShuttleRoute[];
  stops: Stop[];
  loading: boolean;
  picked: boolean;
  onPick: (stopId: number) => void;
  onUseNearest: () => void;
  onShowOnMap: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const [choosing, setChoosing] = useState(false);
  void version;
  const rows = board.upcoming(where.target, now);
  const routeOf = (id: number) => routes.find((r) => r.id === id);

  // Nothing predicted: say why (out of service hours, or just no bus due yet).
  const serving = routes.filter((r) => where.routeIds.includes(r.id));
  const running = serving.filter((r) => routeSchedule(r.id).running);
  const nextService = serving.map((r) => ({ r, s: routeSchedule(r.id) })).find((x) => x.s.text);

  // A slow blink for the LIVE lamp and buses that are due.
  const blink = Math.floor(now / 1000) % 2 === 0;

  return (
    <View>
      <View style={styles.sign}>
        {/* Lamps under the hood */}
        <View style={styles.hood}>
          <View style={styles.lamp} />
          <View style={styles.lamp} />
        </View>
        <View style={[styles.bolt, { left: 9, top: 9 }]} />
        <View style={[styles.bolt, { right: 9, top: 9 }]} />
        <View style={[styles.bolt, { left: 9, bottom: 9 }]} />
        <View style={[styles.bolt, { right: 9, bottom: 9 }]} />

        {/* The stop's name panel, in the page's navy with the Rhody stripes */}
        <View style={styles.header}>
          <View style={[styles.stripe, { backgroundColor: colors.keaney, right: 34 }]} />
          <View style={[styles.stripe, { backgroundColor: GOLD, right: -2 }]} />
          <View style={styles.headIcon}>
            <MaterialCommunityIcons name={where.kind === 'place' ? 'office-building-marker' : 'bus-stop'} size={24} color={colors.navy} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.kicker}>{where.reason.toUpperCase()}</Text>
            <Text style={styles.where} numberOfLines={2}>
              {where.name}
            </Text>
            {where.walkSeconds !== undefined && (
              <View style={styles.walk}>
                <MaterialCommunityIcons name="walk" size={14} color={colors.keaney} />
                <Text style={styles.walkText}>{walkText(where.walkSeconds)}</Text>
              </View>
            )}
          </View>
          <Pressable onPress={onShowOnMap} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Show on the map">
            <MaterialCommunityIcons name="map-marker-radius" size={20} color={colors.white} />
          </Pressable>
        </View>

        {/* The LED screen */}
        <View style={styles.screen}>
          <View style={styles.titleRow}>
            <MaterialCommunityIcons name="bus-side" size={26} color={AMBER} style={styles.glowIcon} />
            <Text style={styles.title}>{where.kind === 'place' ? 'GOING BY' : 'NEXT BUS'}</Text>
            <View style={styles.live}>
              <View style={[styles.liveDot, !blink && { opacity: 0.35 }]} />
              <Text style={styles.liveText}>LIVE</Text>
            </View>
          </View>

          {where.note && <Text style={styles.note}>{where.note}</Text>}

          <View style={styles.cols}>
            <Text style={[styles.colHead, { width: 58 }]}>BUS</Text>
            <Text style={[styles.colHead, { flex: 1 }]}>ROUTE · TOWARD</Text>
            <Text style={styles.colHead}>ARRIVES</Text>
          </View>

          {rows.length === 0 ? (
            <View style={styles.emptyRow}>
              <Text style={styles.emptyText}>
                {loading
                  ? 'GETTING LIVE TIMES…'
                  : running.length
                    ? 'NO BUS PREDICTED YET. TIMES APPEAR AS BUSES HEAD THIS WAY.'
                    : `NO SHUTTLE HERE RIGHT NOW.${nextService ? ` NEXT: ${(ROUTE_INFO[nextService.r.id]?.short ?? nextService.r.name).toUpperCase()}, ${nextService.s.text.replace(/^next:?\s*/i, '').toUpperCase()}.` : ''}`}
              </Text>
            </View>
          ) : (
            rows.map((d, i) => {
              const r = routeOf(d.routeId);
              const color = r?.color ?? colors.keaney;
              const name = ROUTE_INFO[d.routeId]?.short ?? r?.name ?? 'Shuttle';
              const secs = (d.at - now) / 1000;
              const due = secs <= 20;
              const mins = Math.max(1, Math.round(secs / 60));
              const walk = where.kind === 'stop' ? where.walkSeconds : where.boardAt?.walkSeconds;
              const leaveIn = walk !== undefined && where.kind === 'stop' && !picked ? Math.floor((secs - walk) / 60) : undefined;
              return (
                <View key={d.id} style={[styles.row, i > 0 && styles.rowRule]}>
                  <View style={[styles.tile, { backgroundColor: color }]}>
                    <Text style={[styles.tileText, { color: inkOn(color) }]} numberOfLines={1}>
                      {tileText(d.bus, name)}
                    </Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.route} numberOfLines={1}>
                      {name.toUpperCase()}
                    </Text>
                    <Text style={styles.toward} numberOfLines={1}>
                      → {d.toward}
                    </Text>
                    {i === 0 && leaveIn !== undefined && (
                      <Text style={[styles.leave, leaveIn < 0 && { color: '#FF7A6B' }]}>
                        {leaveIn < 0
                          ? 'MAY BE TOO SOON ON FOOT'
                          : leaveIn === 0
                            ? 'LEAVE NOW TO CATCH IT'
                            : `LEAVE IN ${leaveIn} MIN TO CATCH IT`}
                      </Text>
                    )}
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.eta, due && styles.etaNow, due && !blink && { opacity: 0.45 }]}>
                      {due ? 'NOW' : `${d.approx ? '~' : ''}${mins} MIN`}
                    </Text>
                    <Text style={styles.time}>{clock(d.at)}</Text>
                  </View>
                </View>
              );
            })
          )}

          {where.boardAt && (
            <Text style={styles.note}>
              Buses don’t stop at the building. Board at {where.boardAt.name} ({walkText(where.boardAt.walkSeconds)}). Times past a building
              are estimated between two stops (~).
            </Text>
          )}
          {/* The LED dots: a fine grid over the screen (web) */}
          {Platform.OS === 'web' && <View pointerEvents="none" style={styles.dotGrid} />}
        </View>

        <View style={styles.foot}>
          <Pressable
            onPress={() => setChoosing((c) => !c)}
            style={({ hovered }: any) => [styles.footBtn, hovered && styles.footBtnHover]}
            accessibilityRole="button"
            accessibilityState={{ expanded: choosing }}
          >
            <MaterialCommunityIcons name="swap-horizontal" size={16} color={AMBER} />
            <Text style={styles.footText}>{choosing ? 'Close list' : 'Another stop'}</Text>
          </Pressable>
          {picked && (
            <Pressable
              onPress={onUseNearest}
              style={({ hovered }: any) => [styles.footBtn, hovered && styles.footBtnHover]}
              accessibilityRole="button"
            >
              <MaterialCommunityIcons name="crosshairs-gps" size={16} color={AMBER} />
              <Text style={styles.footText}>Back to nearest</Text>
            </Pressable>
          )}
        </View>
        {choosing && (
          <ScrollView style={styles.list} nestedScrollEnabled>
            {stops.map((st) => (
              <Pressable
                key={st.stopId}
                onPress={() => {
                  setChoosing(false);
                  onPick(st.stopId);
                }}
                style={({ hovered }: any) => [styles.listRow, hovered && { backgroundColor: '#13213A' }]}
              >
                <View style={styles.dots}>
                  {st.routeIds.map((id) => (
                    <View key={id} style={[styles.dot, { backgroundColor: routeOf(id)?.color ?? colors.keaney }]} />
                  ))}
                </View>
                <Text style={styles.listText} numberOfLines={1}>
                  {st.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
      </View>
      {/* The sign's posts */}
      <View style={styles.posts} pointerEvents="none">
        <View style={styles.post} />
        <View style={styles.post} />
      </View>
    </View>
  );
}

const glow = (color: string, r = 8) => ({ textShadowColor: color, textShadowRadius: r, textShadowOffset: { width: 0, height: 0 } });

const styles = StyleSheet.create({
  sign: {
    backgroundColor: colors.navy,
    borderRadius: 22,
    padding: 12,
    paddingTop: 16,
    gap: 10,
    borderWidth: 2,
    borderColor: '#1B3D6E',
    shadowColor: '#041E42',
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
  },
  hood: { position: 'absolute', top: -7, left: '18%', right: '18%', height: 10, flexDirection: 'row', justifyContent: 'space-around' },
  lamp: {
    width: 56,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#FFF3C4',
    shadowColor: '#FFD666',
    shadowOpacity: 0.9,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  bolt: { position: 'absolute', width: 7, height: 7, borderRadius: 4, backgroundColor: '#5D7AA3', borderWidth: 1, borderColor: '#0A2346' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#0B2D5C',
    borderRadius: 14,
    paddingVertical: 12,
    paddingLeft: 12,
    paddingRight: 12,
    overflow: 'hidden',
  },
  stripe: { position: 'absolute', top: -30, width: 22, height: 140, transform: [{ rotate: '28deg' }], opacity: 0.9 },
  headIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: GOLD, alignItems: 'center', justifyContent: 'center' },
  kicker: { fontSize: 11, fontWeight: '900', letterSpacing: 1.6, color: GOLD },
  where: { fontSize: 20, fontWeight: '900', color: colors.white },
  walk: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  walkText: { fontSize: 12, fontWeight: '700', color: '#BFD9F5' },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(4,30,66,0.75)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 52,
  },
  screen: {
    backgroundColor: SCREEN,
    borderRadius: 12,
    padding: 14,
    paddingTop: 12,
    gap: 2,
    borderWidth: 3,
    borderColor: '#0E1A2E',
    overflow: 'hidden',
    ...(Platform.OS === 'web' ? ({ boxShadow: 'inset 0 0 24px rgba(0,0,0,.9), 0 0 0 1px #2A4A78' } as object) : null),
  },
  // The LED dots over the whole screen, light enough that the route tiles stay readable.
  dotGrid: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1,
    ...(Platform.OS === 'web'
      ? ({
          backgroundImage: 'radial-gradient(rgba(0,0,0,.36) 0.7px, transparent 1px)',
          backgroundSize: '3px 3px',
        } as object)
      : null),
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
  glowIcon: glow('rgba(255,178,30,0.8)', 10),
  title: {
    flex: 1,
    fontFamily: LED_FONT,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: 3,
    color: AMBER,
    ...glow('rgba(255,170,0,0.75)', 12),
  },
  live: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#1F3A2C',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: LED_GREEN,
    shadowColor: LED_GREEN,
    shadowOpacity: 1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
  },
  liveText: { fontFamily: LED_FONT, fontSize: 11, fontWeight: '800', letterSpacing: 1.5, color: LED_GREEN },
  note: { fontSize: 12, lineHeight: 17, color: '#9FC4EC', marginVertical: 4 },
  cols: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#22324D',
    marginTop: 2,
  },
  colHead: { fontFamily: LED_FONT, fontSize: 10, fontWeight: '800', letterSpacing: 1.5, color: '#7083A3' },
  emptyRow: { paddingVertical: 14 },
  emptyText: { fontFamily: LED_FONT, fontSize: 13, lineHeight: 20, letterSpacing: 0.8, color: AMBER, ...glow('rgba(255,170,0,0.5)', 6) },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  rowRule: { borderTopWidth: 1, borderTopColor: '#16233A', borderStyle: 'dashed' },
  tile: {
    width: 58,
    height: 38,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  tileText: { fontFamily: LED_FONT, fontSize: 17, fontWeight: '900' },
  route: { fontFamily: LED_FONT, fontSize: 16, fontWeight: '800', letterSpacing: 1, color: AMBER, ...glow('rgba(255,170,0,0.6)', 8) },
  toward: { fontSize: 12, color: '#C9D6EA', marginTop: 1 },
  leave: {
    fontFamily: LED_FONT,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: LED_GREEN,
    marginTop: 4,
    ...glow('rgba(75,227,138,0.6)', 6),
  },
  eta: { fontFamily: LED_FONT, fontSize: 22, fontWeight: '900', color: AMBER, ...glow('rgba(255,170,0,0.8)', 10) },
  etaNow: { color: LED_GREEN, ...glow('rgba(75,227,138,0.9)', 12) },
  time: { fontFamily: LED_FONT, fontSize: 11, color: '#8796B0', marginTop: 2 },
  foot: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 2 },
  footBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,178,30,0.55)',
    backgroundColor: '#0A1A33',
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  footBtnHover: { backgroundColor: '#13284A', borderColor: AMBER },
  footText: { fontSize: 13, fontWeight: '800', color: '#FFE2A3' },
  list: { maxHeight: 260, backgroundColor: SCREEN, borderRadius: 12, borderWidth: 1, borderColor: '#22324D' },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 9 },
  dots: { flexDirection: 'row', gap: 3, width: 40 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  listText: { flex: 1, fontSize: 14, color: '#E6EDF7' },
  posts: { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: '22%', marginTop: -2 },
  post: { width: 12, height: 16, backgroundColor: '#5D7AA3', borderBottomLeftRadius: 3, borderBottomRightRadius: 3 },
});
