import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.headIcon}>
          <MaterialCommunityIcons name={where.kind === 'place' ? 'office-building-marker' : 'bus-stop'} size={22} color={colors.navy} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.kicker}>{where.reason.toUpperCase()}</Text>
          <Text style={styles.where} numberOfLines={2}>
            {where.name}
          </Text>
          {where.walkSeconds !== undefined && <Text style={styles.small}>{walkText(where.walkSeconds)}</Text>}
        </View>
        <Pressable onPress={onShowOnMap} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Show on the map">
          <MaterialCommunityIcons name="map-marker-radius" size={20} color={colors.navy} />
        </Pressable>
      </View>

      {where.note && (
        <View style={styles.note}>
          <MaterialCommunityIcons name="information-outline" size={16} color={colors.navy} />
          <Text style={[styles.small, { flex: 1 }]}>{where.note}</Text>
        </View>
      )}

      <Text style={styles.colHead}>{where.kind === 'place' ? 'BUSES GOING BY' : 'NEXT BUSES'}</Text>
      {rows.length === 0 ? (
        <View style={styles.empty}>
          <MaterialCommunityIcons name="bus-clock" size={20} color={colors.textMuted} />
          <Text style={[styles.small, { flex: 1 }]}>
            {loading
              ? 'Getting live times…'
              : running.length
                ? 'No bus is predicted here in the next hour yet. Times appear as buses head this way.'
                : `No shuttle here right now.${nextService ? ` Next here: ${ROUTE_INFO[nextService.r.id]?.short ?? nextService.r.name}, ${nextService.s.text.replace(/^next:?\s*/i, '')}.` : ''}`}
          </Text>
        </View>
      ) : (
        rows.map((d, i) => {
          const r = routeOf(d.routeId);
          const secs = (d.at - now) / 1000;
          const due = secs <= 20;
          const mins = Math.max(1, Math.round(secs / 60));
          const walk = where.kind === 'stop' ? where.walkSeconds : where.boardAt?.walkSeconds;
          const leaveIn = walk !== undefined && where.kind === 'stop' && !picked ? Math.floor((secs - walk) / 60) : undefined;
          return (
            <View key={d.id} style={[styles.row, i === 0 && styles.rowFirst]}>
              <View style={[styles.routeBar, { backgroundColor: r?.color ?? colors.keaney }]} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.routeName} numberOfLines={1}>
                  {ROUTE_INFO[d.routeId]?.short ?? r?.name ?? 'Shuttle'}
                  {d.bus ? <Text style={styles.busNo}> · bus {d.bus}</Text> : null}
                </Text>
                <Text style={styles.small} numberOfLines={1}>
                  toward {d.toward}
                </Text>
                {i === 0 && leaveIn !== undefined && (
                  <Text style={[styles.leave, leaveIn < 0 && { color: colors.danger }]}>
                    {leaveIn < 0
                      ? 'You may not make this one on foot'
                      : leaveIn === 0
                        ? 'Leave now to catch it'
                        : `Leave in ${leaveIn} min to catch it`}
                  </Text>
                )}
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.eta, due && { color: '#0F8F7E' }]}>{due ? 'Now' : `${d.approx ? '~' : ''}${mins} min`}</Text>
                <Text style={styles.small}>{clock(d.at)}</Text>
              </View>
            </View>
          );
        })
      )}

      {where.boardAt && (
        <Text style={styles.small}>
          Buses don’t stop at the building: board at <Text style={{ fontWeight: '800', color: colors.navy }}>{where.boardAt.name}</Text> (
          {walkText(where.boardAt.walkSeconds)}). Times past a building are estimated between two stops.
        </Text>
      )}

      <View style={styles.foot}>
        <Pressable
          onPress={() => setChoosing((c) => !c)}
          style={styles.footBtn}
          accessibilityRole="button"
          accessibilityState={{ expanded: choosing }}
        >
          <MaterialCommunityIcons name="swap-horizontal" size={16} color={colors.navy} />
          <Text style={styles.footText}>{choosing ? 'Close list' : 'Another stop'}</Text>
        </Pressable>
        {picked && (
          <Pressable onPress={onUseNearest} style={styles.footBtn} accessibilityRole="button">
            <MaterialCommunityIcons name="crosshairs-gps" size={16} color={colors.navy} />
            <Text style={styles.footText}>Back to nearest</Text>
          </Pressable>
        )}
      </View>
      {choosing && (
        <ScrollView style={styles.list} nestedScrollEnabled>
          {stops.map((s) => (
            <Pressable
              key={s.stopId}
              onPress={() => {
                setChoosing(false);
                onPick(s.stopId);
              }}
              style={({ hovered }: { hovered?: boolean }) => [styles.listRow, hovered && { backgroundColor: colors.keaneyTint }]}
            >
              <View style={styles.dots}>
                {s.routeIds.map((id) => (
                  <View key={id} style={[styles.dot, { backgroundColor: routeOf(id)?.color ?? colors.keaney }]} />
                ))}
              </View>
              <Text style={styles.listText} numberOfLines={1}>
                {s.name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    padding: 18,
    gap: 10,
    borderTopWidth: 5,
    borderTopColor: GOLD,
    shadowColor: '#041E42',
    shadowOpacity: 0.1,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#FFF4CC', alignItems: 'center', justifyContent: 'center' },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1, color: '#9A6B00' },
  where: { fontSize: 18, fontWeight: '900', color: colors.navy },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    backgroundColor: colors.keaneyTint,
    borderRadius: radius.md,
    padding: 10,
  },
  colHead: { fontSize: 11, fontWeight: '800', letterSpacing: 1, color: colors.textMuted, marginTop: 2 },
  empty: { flexDirection: 'row', gap: 8, alignItems: 'center', paddingVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border },
  rowFirst: { borderTopWidth: 0, paddingTop: 2 },
  routeBar: { width: 6, alignSelf: 'stretch', borderRadius: 3 },
  routeName: { fontSize: 15, fontWeight: '800', color: colors.navy },
  busNo: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
  leave: { fontSize: 12, fontWeight: '800', color: '#0F8F7E', marginTop: 3 },
  eta: { fontSize: 20, fontWeight: '900', color: colors.navy },
  small: { fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  foot: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  footBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  footText: { fontSize: 13, fontWeight: '800', color: colors.navy },
  list: { maxHeight: 260, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 9 },
  dots: { flexDirection: 'row', gap: 3, width: 40 },
  dot: { width: 9, height: 9, borderRadius: 5, borderWidth: 1, borderColor: '#041E42' },
  listText: { flex: 1, fontSize: 14, color: colors.text },
});
