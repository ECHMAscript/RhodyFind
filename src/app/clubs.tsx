import { useMemo, useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@/components/Icon';
import { router, useLocalSearchParams } from 'expo-router';
import { Header } from '@/components/Header';
import { ClubBadge, EventTicket, Pennants } from '@/components/CampusLife';
import {
  CLUB_BY_ID,
  CLUB_CATEGORIES,
  CLUBS,
  EVENT_THEMES,
  FETCHED,
  categoryMeta,
  clubEvents,
  dayKey,
  dayLabel,
  isOngoing,
  upcomingEvents,
  withinDays,
  type Club,
  type ClubEvent,
} from '@/data/campusLife';
import { LOCATION_BY_ID, type IconName } from '@/data/locations';
import { useReveal } from '@/lib/useReveal';
import { breakpoints, colors, radius, shadow } from '@/theme';

type Tab = 'events' | 'clubs';
const PERKS: { id: string; label: string; icon: IconName }[] = [
  { id: 'Free Food', label: 'Free food', icon: 'food' },
  { id: 'Free Stuff', label: 'Free stuff', icon: 'gift' },
];

/** Clubs & Events: every URI student organization and what's coming up, from URInvolved. */
export default function ClubsScreen() {
  const params = useLocalSearchParams<{ tab?: string; club?: string }>();
  const { width } = useWindowDimensions();
  const compact = width < breakpoints.tablet;
  const wide = width >= 1000;

  const [tab, setTab] = useState<Tab>(params.tab === 'clubs' ? 'clubs' : 'events');
  const [query, setQuery] = useState('');
  const [perk, setPerk] = useState<string>();
  const [theme, setTheme] = useState<string>();
  const [category, setCategory] = useState<string>();
  const [openEvent, setOpenEvent] = useState<string>();
  const [openClub, setOpenClub] = useState<Club | undefined>(() => (params.club ? CLUB_BY_ID[params.club] : undefined));
  const [now] = useState(() => Date.now());

  const upcoming = useMemo(() => upcomingEvents(now), [now]);
  const thisWeek = useMemo(() => upcoming.filter((e) => withinDays(e, 7, now) && !isOngoing(e, now)), [upcoming, now]);
  const freeFood = useMemo(() => upcoming.filter((e) => e.perks.includes('Free Food')).length, [upcoming]);
  const eventsByClub = useMemo(() => {
    const m: Record<string, number> = {};
    for (const e of upcoming) if (e.clubId) m[e.clubId] = (m[e.clubId] ?? 0) + 1;
    return m;
  }, [upcoming]);

  const q = query.trim().toLowerCase();
  const events = useMemo(
    () =>
      upcoming.filter(
        (e) =>
          (!perk || e.perks.includes(perk)) &&
          (!theme || e.theme === theme) &&
          (!q || `${e.name} ${e.club} ${e.location} ${e.summary}`.toLowerCase().includes(q)),
      ),
    [upcoming, perk, theme, q],
  );
  const days = useMemo(() => {
    // Events already under way first, as one "Ongoing" group; then day by day.
    const ongoing = events.filter((e) => isOngoing(e, now));
    const groups: { key: string; label: string; events: ClubEvent[] }[] = ongoing.length
      ? [{ key: 'ongoing', label: 'Ongoing now', events: ongoing }]
      : [];
    for (const e of events) {
      if (isOngoing(e, now)) continue;
      const key = dayKey(e.start);
      const last = groups[groups.length - 1];
      if (last?.key === key) last.events.push(e);
      else groups.push({ key, label: dayLabel(e.start, now), events: [e] });
    }
    return groups;
  }, [events, now]);

  // A screenful first, everything a beat later, so the page opens at once.
  const reveal = useReveal(16);
  const shownDays = useMemo(() => {
    let left = reveal;
    const out: ((typeof days)[number] & { shown: ClubEvent[] })[] = [];
    for (const d of days) {
      if (left <= 0) break;
      out.push({ ...d, shown: d.events.slice(0, left) });
      left -= d.events.length;
    }
    return out;
  }, [days, reveal]);

  const clubs = useMemo(
    () =>
      CLUBS.filter(
        (c) => (!category || c.categories.includes(category)) && (!q || `${c.name} ${c.summary} ${c.categories.join(' ')}`.toLowerCase().includes(q)),
      ),
    [category, q],
  );
  const categoryCounts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const c of CLUBS) for (const cat of c.categories) m[cat] = (m[cat] ?? 0) + 1;
    return m;
  }, []);

  const openEventClub = (e: ClubEvent) => e.clubId && CLUB_BY_ID[e.clubId] && setOpenClub(CLUB_BY_ID[e.clubId]);

  return (
    <View style={styles.screen}>
      <Header crumbs={[{ label: 'Clubs & Events' }]} />
      <ScrollView contentContainerStyle={{ paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        {/* Hero: a navy banner strung with pennants */}
        <LinearGradient colors={[colors.navy, colors.navySoft]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, compact && styles.heroCompact]}>
          <Pennants count={compact ? 10 : 22} />
          <View style={styles.heroInner}>
            <Text style={styles.kicker}>URINVOLVED · CAMPUS LIFE</Text>
            <Text style={[styles.heroTitle, compact && styles.heroTitleCompact]}>Get Involved</Text>
            <Text style={[styles.heroSub, compact && { fontSize: 15 }]}>
              Every student club at URI and what they’re up to: meetings, socials, fundraisers and free food.
            </Text>
            <View style={styles.stats}>
              <Stat value={CLUBS.length} label="student clubs" icon="account-group" />
              <Stat value={upcoming.length} label="upcoming events" icon="calendar-star" />
              <Stat value={thisWeek.length} label="this week" icon="calendar-month" />
              <Stat value={freeFood} label="with free food" icon="food" />
            </View>
          </View>
        </LinearGradient>

        {/* Events | Clubs */}
        <View style={styles.switchWrap}>
          <View style={styles.switch}>
            {(['events', 'clubs'] as Tab[]).map((t) => (
              <Pressable
                key={t}
                onPress={() => {
                  setTab(t);
                  setQuery('');
                }}
                style={[styles.switchBtn, tab === t && styles.switchBtnOn]}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === t }}
              >
                <MaterialCommunityIcons name={t === 'events' ? 'ticket' : 'flag-variant'} size={18} color={tab === t ? colors.white : colors.navy} />
                <Text style={[styles.switchText, tab === t && { color: colors.white }]}>{t === 'events' ? 'Events' : 'Clubs'}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={[styles.page, compact && styles.pageCompact]}>
          {/* Search */}
          <View style={styles.search}>
            <MaterialCommunityIcons name="magnify" size={20} color={colors.textMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={tab === 'events' ? 'Search events, clubs or places' : 'Search 165 clubs'}
              placeholderTextColor={colors.textMuted}
              style={styles.searchInput}
              accessibilityLabel={tab === 'events' ? 'Search events' : 'Search clubs'}
            />
            {!!query && (
              <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Clear search">
                <MaterialCommunityIcons name="close-circle" size={18} color={colors.textMuted} />
              </Pressable>
            )}
          </View>

          {tab === 'events' ? (
            <>
              {/* This week, as a strip of tickets */}
              {!q && !perk && !theme && thisWeek.length > 0 && (
                <View style={{ gap: 10 }}>
                  <SectionTitle title="Happening this week" note={`${thisWeek.length} events`} />
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
                    {thisWeek.slice(0, 12).map((e) => (
                      <EventTicket
                        key={e.id}
                        event={e}
                        compact
                        style={{ width: compact ? 290 : 330 }}
                        onPress={() => setOpenEvent(openEvent === e.id ? undefined : e.id)}
                        open={openEvent === e.id}
                      />
                    ))}
                  </ScrollView>
                </View>
              )}

              {/* Filters */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                {PERKS.map((p) => (
                  <Chip key={p.id} label={p.label} icon={p.icon} color="#8A5A00" on={perk === p.id} onPress={() => setPerk(perk === p.id ? undefined : p.id)} />
                ))}
                <View style={styles.chipDivider} />
                {Object.entries(EVENT_THEMES).map(([t, m]) => (
                  <Chip key={t} label={t} icon={m.icon} color={m.color} on={theme === t} onPress={() => setTheme(theme === t ? undefined : t)} />
                ))}
              </ScrollView>

              {/* The calendar, day by day */}
              {days.length === 0 && <Empty text="No upcoming events match. Try another filter." />}
              {shownDays.map((d) => (
                <View key={d.key} style={styles.day}>
                  <View style={styles.dayHead}>
                    <View style={styles.dayDot} />
                    <Text style={styles.dayLabel}>{d.label}</Text>
                    <Text style={styles.dayCount}>
                      {d.events.length} event{d.events.length === 1 ? '' : 's'}
                    </Text>
                  </View>
                  <View style={[styles.dayList, wide && styles.dayListWide]}>
                    {d.shown.map((e) => (
                      <View key={e.id} style={wide ? styles.dayCell : undefined}>
                        <EventTicket event={e} open={openEvent === e.id} onPress={() => setOpenEvent(openEvent === e.id ? undefined : e.id)} />
                        {openEvent === e.id && <EventDetails event={e} onClub={() => openEventClub(e)} />}
                      </View>
                    ))}
                  </View>
                </View>
              ))}
            </>
          ) : (
            <>
              {/* Category pennants */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                <Chip label={`All ${CLUBS.length}`} icon="account-group" color={colors.navy} on={!category} onPress={() => setCategory(undefined)} />
                {Object.entries(CLUB_CATEGORIES)
                  .filter(([c]) => categoryCounts[c])
                  .map(([c, m]) => (
                    <Chip key={c} label={`${c} ${categoryCounts[c]}`} icon={m.icon} color={m.color} on={category === c} onPress={() => setCategory(category === c ? undefined : c)} />
                  ))}
              </ScrollView>

              {clubs.length === 0 && <Empty text="No clubs match. Try another search." />}
              <View style={styles.grid}>
                {clubs.slice(0, reveal).map((c) => (
                  <ClubCard key={c.id} club={c} events={eventsByClub[c.id] ?? 0} compact={compact} wide={wide} onPress={() => setOpenClub(c)} />
                ))}
              </View>
            </>
          )}

          <Text style={styles.credit}>
            Clubs and events from{' '}
            <Text style={styles.creditLink} onPress={() => Linking.openURL('https://uri.campuslabs.com/engage/')}>
              URInvolved
            </Text>
            , URI’s student organization portal, as of {FETCHED.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}. RSVP and full
            details are on each club’s and event’s URInvolved page.
          </Text>
        </View>
      </ScrollView>

      <ClubSheet club={openClub} onClose={() => setOpenClub(undefined)} now={now} />
    </View>
  );
}

function Stat({ value, label, icon }: { value: number; label: string; icon: IconName }) {
  return (
    <View style={styles.stat}>
      <MaterialCommunityIcons name={icon} size={18} color={colors.keaney} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function SectionTitle({ title, note }: { title: string; note?: string }) {
  return (
    <View style={styles.sectionTitleRow}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {note && <Text style={styles.sectionNote}>{note}</Text>}
    </View>
  );
}

function Chip({ label, icon, color, on, onPress }: { label: string; icon: IconName; color: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ hovered }: any) => [styles.chip, on ? { backgroundColor: color, borderColor: color } : hovered && { borderColor: color }]}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
    >
      <MaterialCommunityIcons name={icon} size={15} color={on ? colors.white : color} />
      <Text style={[styles.chipText, on && { color: colors.white }]}>{label}</Text>
    </Pressable>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <View style={styles.empty}>
      <MaterialCommunityIcons name="calendar-search" size={28} color={colors.keaney} />
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

/** Under an opened ticket: the description and where to go next. */
function EventDetails({ event, onClub }: { event: ClubEvent; onClub: () => void }) {
  const place = event.place ? LOCATION_BY_ID[event.place] : undefined;
  return (
    <View style={styles.details}>
      {!!event.summary && <Text style={styles.detailsText}>{event.summary}</Text>}
      <View style={styles.actions}>
        {place && (
          <Action icon="map-marker-radius" label={`Show ${place.name} on the map`} primary onPress={() => router.push(`/map?to=${place.id}`)} />
        )}
        <Action icon="open-in-new" label="RSVP on URInvolved" onPress={() => Linking.openURL(event.url)} />
        {event.clubId && <Action icon="flag-variant" label={`About ${event.club}`} onPress={onClub} />}
      </View>
    </View>
  );
}

function Action({ icon, label, onPress, primary }: { icon: IconName; label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ hovered }: any) => [styles.action, primary && styles.actionPrimary, hovered && { opacity: 0.88 }]}
      accessibilityRole="button"
    >
      <MaterialCommunityIcons name={icon} size={16} color={primary ? colors.white : colors.navy} />
      <Text style={[styles.actionText, primary && { color: colors.white }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function ClubCard({ club, events, compact, wide, onPress }: { club: Club; events: number; compact: boolean; wide: boolean; onPress: () => void }) {
  const meta = categoryMeta(club.categories[0]);
  return (
    <Pressable
      onPress={onPress}
      style={({ hovered }: any) => [styles.clubCard, { flexBasis: wide ? '31%' : compact ? '100%' : '47%' }, hovered && styles.clubCardHover]}
      accessibilityRole="button"
      accessibilityLabel={`${club.name}${events ? `, ${events} upcoming events` : ''}`}
    >
      <View style={[styles.clubTop, { backgroundColor: meta.tint }]}>
        <ClubBadge name={club.name} category={club.categories[0]} size={48} />
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text style={styles.clubName} numberOfLines={2}>
            {club.name}
          </Text>
          {club.status === 'Student Senate recognized' && (
            <View style={styles.recognized}>
              <MaterialCommunityIcons name="check-decagram" size={13} color={colors.keaney} />
              <Text style={styles.recognizedText}>Senate recognized</Text>
            </View>
          )}
        </View>
      </View>
      <View style={styles.clubBody}>
        <Text style={styles.clubSummary} numberOfLines={3}>
          {club.summary || 'See this club’s page on URInvolved.'}
        </Text>
        <View style={styles.clubFoot}>
          <View style={styles.cats}>
            {club.categories.slice(0, 2).map((c) => (
              <View key={c} style={[styles.cat, { backgroundColor: categoryMeta(c).tint }]}>
                <Text style={[styles.catText, { color: categoryMeta(c).color }]}>{c}</Text>
              </View>
            ))}
          </View>
          {events > 0 && (
            <View style={styles.eventsPill}>
              <MaterialCommunityIcons name="ticket" size={12} color={colors.white} />
              <Text style={styles.eventsPillText}>{events}</Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}

/** A club's details, over the page: about, upcoming events, and its URInvolved page. */
function ClubSheet({ club, onClose, now }: { club?: Club; onClose: () => void; now: number }) {
  const { width, height } = useWindowDimensions();
  const events = club ? clubEvents(club.id, now) : [];
  const meta = categoryMeta(club?.categories[0]);
  return (
    <Modal visible={!!club} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close">
        <Pressable style={[styles.sheet, { width: Math.min(620, width - 24), maxHeight: height - 60 }]} onPress={() => {}}>
          {club && (
            <ScrollView contentContainerStyle={{ gap: 14, padding: 22 }}>
              <View style={[styles.sheetBand, { backgroundColor: meta.color }]} />
              <View style={styles.sheetHead}>
                <ClubBadge name={club.name} category={club.categories[0]} size={64} />
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={styles.sheetName}>{club.name}</Text>
                  <View style={styles.cats}>
                    {club.categories.map((c) => (
                      <View key={c} style={[styles.cat, { backgroundColor: categoryMeta(c).tint }]}>
                        <Text style={[styles.catText, { color: categoryMeta(c).color }]}>{c}</Text>
                      </View>
                    ))}
                  </View>
                  {club.status && <Text style={styles.sheetStatus}>{club.status}</Text>}
                </View>
                <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close" style={styles.close}>
                  <MaterialCommunityIcons name="close" size={22} color={colors.navy} />
                </Pressable>
              </View>
              {!!club.summary && <Text style={styles.sheetSummary}>{club.summary}</Text>}
              <Text style={styles.sheetSection}>{events.length ? `Upcoming events (${events.length})` : 'No upcoming events posted'}</Text>
              {events.slice(0, 6).map((e) => (
                <EventTicket key={e.id} event={e} compact onPress={() => Linking.openURL(e.url)} />
              ))}
              <Action icon="open-in-new" label="Open on URInvolved: join, contact and more" primary onPress={() => Linking.openURL(club.url)} />
            </ScrollView>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },

  hero: { paddingTop: 64, paddingBottom: 64, paddingHorizontal: 24, overflow: 'hidden' },
  heroCompact: { paddingTop: 52, paddingBottom: 56, paddingHorizontal: 16 },
  heroInner: { width: '100%', maxWidth: 1120, alignSelf: 'center', gap: 10 },
  kicker: { color: colors.keaney, fontSize: 13, fontWeight: '800', letterSpacing: 3 },
  heroTitle: { color: colors.white, fontSize: 56, fontWeight: '900', letterSpacing: -1.5 },
  heroTitleCompact: { fontSize: 40 },
  heroSub: { color: 'rgba(255,255,255,0.88)', fontSize: 17, lineHeight: 24, maxWidth: 620 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 40, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.10)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  statValue: { color: colors.white, fontSize: 17, fontWeight: '900' },
  statLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 13, fontWeight: '600' },

  switchWrap: { alignItems: 'center', marginTop: -26, zIndex: 2 },
  switch: { flexDirection: 'row', padding: 5, gap: 4, borderRadius: radius.pill, backgroundColor: colors.white, ...shadow.card },
  switchBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 42, paddingHorizontal: 26, borderRadius: radius.pill },
  switchBtnOn: { backgroundColor: colors.navy },
  switchText: { fontSize: 16, fontWeight: '800', color: colors.navy },

  page: { width: '100%', maxWidth: 1120, alignSelf: 'center', paddingHorizontal: 32, paddingTop: 22, gap: 20 },
  pageCompact: { paddingHorizontal: 14, gap: 16 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 50, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  searchInput: { flex: 1, minWidth: 0, fontSize: 16, color: colors.text, height: '100%', outlineStyle: 'none' } as object,

  sectionTitleRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  sectionTitle: { fontSize: 22, fontWeight: '900', color: colors.navy },
  sectionNote: { fontSize: 14, color: colors.textMuted, fontWeight: '600' },
  strip: { gap: 14, paddingVertical: 4, paddingRight: 8 },

  chips: { gap: 8, paddingVertical: 2, alignItems: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 13, borderRadius: radius.pill, backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.border },
  chipText: { fontSize: 13, fontWeight: '700', color: colors.navy },
  chipDivider: { width: 1, height: 22, backgroundColor: colors.border, marginHorizontal: 4 },

  day: { gap: 10, paddingLeft: 18, borderLeftWidth: 2, borderLeftColor: colors.keaneyTint, marginLeft: 6 },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dayDot: { position: 'absolute', left: -26, width: 14, height: 14, borderRadius: 7, backgroundColor: colors.keaney, borderWidth: 3, borderColor: colors.background },
  dayLabel: { fontSize: 18, fontWeight: '900', color: colors.navy },
  dayCount: { fontSize: 13, color: colors.textMuted, fontWeight: '600' },
  dayList: { gap: 12 },
  dayListWide: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: { flexBasis: '48.5%', flexGrow: 1, gap: 0 },

  details: { marginTop: -6, paddingTop: 16, padding: 14, gap: 12, borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg, backgroundColor: colors.keaneyTint },
  detailsText: { fontSize: 14, lineHeight: 20, color: colors.text },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, maxWidth: '100%' },
  actionPrimary: { backgroundColor: colors.navy, borderColor: colors.navy },
  actionText: { fontSize: 13, fontWeight: '800', color: colors.navy, flexShrink: 1 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  clubCard: { flexGrow: 1, backgroundColor: colors.white, borderRadius: radius.lg, overflow: 'hidden', ...shadow.card, shadowOpacity: 0.07 },
  clubCardHover: { transform: [{ translateY: -2 }], shadowOpacity: 0.15 },
  clubTop: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 8 },
  clubName: { fontSize: 16, fontWeight: '800', color: colors.navy, lineHeight: 20 },
  recognized: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  recognizedText: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  clubBody: { padding: 14, paddingTop: 10, gap: 10, flex: 1 },
  clubSummary: { fontSize: 13, lineHeight: 19, color: colors.text },
  clubFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 'auto' },
  cats: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, flexShrink: 1 },
  cat: { paddingHorizontal: 8, height: 22, justifyContent: 'center', borderRadius: radius.pill },
  catText: { fontSize: 11, fontWeight: '800' },
  eventsPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, height: 24, borderRadius: radius.pill, backgroundColor: colors.navy },
  eventsPillText: { fontSize: 12, fontWeight: '900', color: colors.white },

  empty: { alignItems: 'center', gap: 8, paddingVertical: 36 },
  emptyText: { fontSize: 15, color: colors.textMuted },
  credit: { fontSize: 12, lineHeight: 18, color: colors.textMuted, marginTop: 8 },
  creditLink: { textDecorationLine: 'underline' },

  backdrop: { flex: 1, backgroundColor: 'rgba(4,30,66,0.55)', alignItems: 'center', justifyContent: 'center', padding: 12 },
  sheet: { backgroundColor: colors.background, borderRadius: radius.xl, overflow: 'hidden', ...shadow.card },
  sheetBand: { position: 'absolute', left: 0, right: 0, top: 0, height: 6 },
  sheetHead: { flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
  sheetName: { fontSize: 22, fontWeight: '900', color: colors.navy, lineHeight: 27 },
  sheetStatus: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  sheetSummary: { fontSize: 15, lineHeight: 22, color: colors.text },
  sheetSection: { fontSize: 15, fontWeight: '900', color: colors.navy, marginTop: 4 },
});
