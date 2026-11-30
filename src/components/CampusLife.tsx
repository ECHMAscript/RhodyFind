import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { categoryMeta, dateParts, isOngoing, monogram, shortDate, themeMeta, timeRange, type ClubEvent } from '@/data/campusLife';
import { LOCATION_BY_ID } from '@/data/locations';
import { colors, radius, shadow } from '@/theme';

// Pieces shared by the Clubs & Events page and its section on the home page:
// a string of pennants, a club's pennant badge, and an event "ticket".

const PENNANT_COLORS = [colors.keaney, colors.white, '#C69214', colors.keaney, '#9CC7F0', colors.white];

/** A string of little pennants hanging across the top of a banner. */
export function Pennants({ count = 18, style }: { count?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[pennants.row, style]} pointerEvents="none">
      <View style={pennants.string} />
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          style={[
            pennants.flag,
            { borderTopColor: PENNANT_COLORS[i % PENNANT_COLORS.length], transform: [{ rotate: `${(i % 2 ? 1 : -1) * 3}deg` }] },
          ]}
        />
      ))}
    </View>
  );
}

/** A club's badge: a small pennant in its category's color, with its initials. */
export function ClubBadge({ name, category, size = 54 }: { name: string; category?: string; size?: number }) {
  const meta = categoryMeta(category);
  const letters = monogram(name);
  return (
    <View style={{ width: size, height: size * 1.12, alignItems: 'center' }}>
      <View style={[badge.body, { width: size, height: size * 0.78, backgroundColor: meta.color, borderTopLeftRadius: size * 0.16, borderTopRightRadius: size * 0.16 }]}>
        <Text style={[badge.text, { fontSize: size * (letters.length > 2 ? 0.28 : 0.34) }]} numberOfLines={1}>
          {letters}
        </Text>
      </View>
      <View
        style={{
          width: 0,
          height: 0,
          borderLeftWidth: size / 2,
          borderRightWidth: size / 2,
          borderTopWidth: size * 0.34,
          borderLeftColor: 'transparent',
          borderRightColor: 'transparent',
          borderTopColor: meta.color,
        }}
      />
      <View style={[badge.stripe, { width: size * 0.62, top: size * 0.62 }]} />
    </View>
  );
}

/**
 * An event as a ticket: a navy date stub, a perforated edge, then the event.
 * `compact` drops the summary (for the home page and the "this week" strip).
 */
export function EventTicket({
  event,
  onPress,
  compact = false,
  open = false,
  style,
}: {
  event: ClubEvent;
  onPress?: () => void;
  compact?: boolean;
  open?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  // An event already under way shows the day it runs through instead.
  const ongoing = isOngoing(event);
  const d = dateParts(ongoing ? event.end : event.start);
  const theme = themeMeta(event.theme);
  const place = event.place ? LOCATION_BY_ID[event.place] : undefined;
  return (
    <Pressable
      onPress={onPress}
      style={({ hovered }: any) => [ticket.card, open && ticket.cardOpen, hovered && ticket.cardHover, style]}
      accessibilityRole="button"
      accessibilityLabel={`${event.name}, ${d.weekday} ${d.month} ${d.day}, ${timeRange(event)}, ${event.location}`}
    >
      <View style={ticket.stub}>
        <Text style={ticket.stubMonth}>{ongoing ? 'THRU' : d.month}</Text>
        <Text style={ticket.stubDay}>{d.day}</Text>
        <Text style={ticket.stubWeekday}>{ongoing ? d.month : d.weekday}</Text>
      </View>
      <View style={ticket.perforation}>
        <View style={[ticket.notch, ticket.notchTop]} />
        {Array.from({ length: compact ? 5 : 7 }, (_, i) => (
          <View key={i} style={ticket.hole} />
        ))}
        <View style={[ticket.notch, ticket.notchBottom]} />
      </View>
      <View style={ticket.body}>
        <View style={ticket.metaRow}>
          <View style={[ticket.theme, { backgroundColor: `${theme.color}1A` }]}>
            <MaterialCommunityIcons name={theme.icon} size={12} color={theme.color} />
            <Text style={[ticket.themeText, { color: theme.color }]}>{event.theme ?? 'Event'}</Text>
          </View>
          <Text style={ticket.time}>{ongoing ? `On now · through ${shortDate(event.end)}` : timeRange(event)}</Text>
        </View>
        <Text style={ticket.name} numberOfLines={compact ? 2 : 3}>
          {event.name}
        </Text>
        <Text style={ticket.club} numberOfLines={1}>
          {event.club}
        </Text>
        <View style={ticket.footer}>
          <View style={ticket.where}>
            <MaterialCommunityIcons name={place ? 'map-marker' : 'map-marker-outline'} size={13} color={place ? colors.keaney : colors.textMuted} />
            <Text style={ticket.whereText} numberOfLines={1}>
              {event.location || 'Location on URInvolved'}
            </Text>
          </View>
          {event.perks.map((p) => (
            <View key={p} style={ticket.perk}>
              <MaterialCommunityIcons name={p === 'Free Food' ? 'food' : 'gift'} size={12} color="#8A5A00" />
              {!compact && <Text style={ticket.perkText}>{p}</Text>}
            </View>
          ))}
        </View>
      </View>
    </Pressable>
  );
}

const pennants = StyleSheet.create({
  row: { position: 'absolute', left: 0, right: 0, top: 0, height: 40, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 8, overflow: 'hidden' },
  string: { position: 'absolute', left: 0, right: 0, top: 6, height: 2, backgroundColor: 'rgba(255,255,255,0.55)' },
  flag: {
    marginTop: 7,
    width: 0,
    height: 0,
    borderLeftWidth: 13,
    borderRightWidth: 13,
    borderTopWidth: 26,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
});

const badge = StyleSheet.create({
  body: { alignItems: 'center', justifyContent: 'center', paddingTop: 4 },
  text: { color: colors.white, fontWeight: '900', letterSpacing: 0.5 },
  stripe: { position: 'absolute', height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.55)' },
});

const ticket = StyleSheet.create({
  card: { flexDirection: 'row', backgroundColor: colors.white, borderRadius: radius.lg, overflow: 'hidden', minHeight: 112, ...shadow.card, shadowOpacity: 0.08 },
  cardOpen: { borderWidth: 2, borderColor: colors.keaney },
  cardHover: { transform: [{ translateY: -2 }], shadowOpacity: 0.16 },
  stub: { width: 74, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center', paddingVertical: 10 },
  stubMonth: { color: colors.keaney, fontSize: 12, fontWeight: '800', letterSpacing: 2 },
  stubDay: { color: colors.white, fontSize: 32, fontWeight: '900', lineHeight: 36 },
  stubWeekday: { color: 'rgba(255,255,255,0.75)', fontSize: 12, fontWeight: '700' },
  perforation: { width: 12, alignItems: 'center', justifyContent: 'space-evenly', backgroundColor: colors.white },
  hole: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.border },
  notch: { position: 'absolute', width: 16, height: 16, borderRadius: 8, backgroundColor: colors.background, left: -2 },
  notchTop: { top: -8 },
  notchBottom: { bottom: -8 },
  body: { flex: 1, minWidth: 0, paddingVertical: 12, paddingRight: 14, gap: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  theme: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, height: 22, borderRadius: radius.pill },
  themeText: { fontSize: 11, fontWeight: '800' },
  time: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  name: { fontSize: 16, fontWeight: '800', color: colors.navy, lineHeight: 21 },
  club: { fontSize: 13, color: colors.textMuted },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  where: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 3 },
  whereText: { flexShrink: 1, fontSize: 12, color: colors.text },
  perk: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, height: 22, borderRadius: radius.pill, backgroundColor: '#FBF1DA' },
  perkText: { fontSize: 11, fontWeight: '800', color: '#8A5A00' },
});
