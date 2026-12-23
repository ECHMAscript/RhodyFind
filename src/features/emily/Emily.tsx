// Emily, the experimental chat helper: a ram button in the bottom-right corner
// of every page that opens a small chat. Answers come from brain.ts, on the
// device. Turn the whole feature off in src/features/flags.ts.
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type ViewStyle,
} from 'react-native';
import { router } from 'expo-router';
import * as Location from 'expo-location';
import { MaterialCommunityIcons } from '@/components/Icon';
import { LOCATION_BY_ID, LOCATIONS, type CampusLocation, type Category } from '@/data/locations';
import { offCampusDistance } from '@/lib/campus';
import { currentPosition, encodeEndpoint, fromLocation } from '@/lib/endpoints';
import { haversineMeters, type LatLng } from '@/lib/geo';
import { findNearestByRoute } from '@/lib/nearestByRoute';
import { findRoute } from '@/lib/routing/router';
import { breakpoints, colors, radius, shadow } from '@/theme';
import { remember, type Topic } from './context';
import { GREETING, reply, type EmilyAction, type EmilyMemory, type EmilyReply } from './brain';
import { loadAllDetails, prefetchDetails } from '@/data/places/store';
import { knowledge } from './knowledge';

const AVATAR = require('../../../assets/emily/emily.webp');

type Message = { id: number; from: 'me' | 'emily'; reply: EmilyReply };

// Fixed to the window on the web (the page scrolls under it); on native the
// layout's root view is the window.
const FIXED = (Platform.OS === 'web' ? 'fixed' : 'absolute') as ViewStyle['position'];

/** The device position, or null if it's refused or takes too long. */
async function where(): Promise<LatLng | null> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return null;
    const pos = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<null>((r) => setTimeout(() => r(null), 10_000)),
    ]);
    return pos ? { lat: pos.coords.latitude, lng: pos.coords.longitude } : null;
  } catch {
    return null;
  }
}

/** Opens the map with walking directions, from the person's position when they're on campus. */
function openRoute(to: string, from: LatLng | null, fromId?: string) {
  const start =
    fromId ?? (from && offCampusDistance(currentPosition(from)) === undefined ? encodeEndpoint(currentPosition(from)) : undefined);
  router.push({ pathname: '/map', params: { ...(start && { from: start }), to, mode: 'walk' } });
}

/** The closest place by walking time: of a category (k-d tree, then A* on 4), or of a short list (A* on the 4 nearest). */
function closest(here: LatLng, a: { category?: Category; ids?: string[] }): CampusLocation | undefined {
  if (!a.ids) return findNearestByRoute(here, { category: a.category as Category, k: 1 })[0]?.location;
  const near = a.ids
    .map((id) => LOCATION_BY_ID[id])
    .filter(Boolean)
    .sort((x, y) => haversineMeters(here, x) - haversineMeters(here, y))
    .slice(0, 4);
  return near.map((l) => ({ l, s: findRoute(here, l, 'walk')?.seconds ?? Infinity })).sort((x, y) => x.s - y.s)[0]?.l;
}

let nextId = 1;

// Emily reads every place's details, which load on demand; her knowledge is
// built once they're all here. Shared, so it happens once.
let ready: Promise<unknown> | undefined;
const getReady = () => (ready ??= loadAllDetails().then(() => knowledge()));
// Read only in event handlers.
const clockMs = () => Date.now();

export default function Emily() {
  const { width, height } = useWindowDimensions();
  const phone = width < breakpoints.tablet;
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>(() => [{ id: nextId++, from: 'emily', reply: GREETING }]);
  const [draft, setDraft] = useState('');
  const [typing, setTyping] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const memory = useRef<EmilyMemory>({});
  const turn = useRef(0);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);

  // A button they tapped, or the closest place found, is now what "it" means.
  const discussing = (topic: Topic) => {
    memory.current = remember(memory.current, { said: '', topic });
  };

  const say = (r: EmilyReply) => setMessages((m) => [...m, { id: nextId++, from: 'emily', reply: r }]);

  // Carries out a button or an automatic action.
  const run = async (a: EmilyAction) => {
    switch (a.kind) {
      case 'route': {
        discussing({ placeId: a.placeId });
        if (a.fromId) {
          setOpen(false);
          openRoute(a.placeId, null, a.fromId);
          return;
        }
        setBusy('Finding where you are…');
        const here = await where();
        setBusy(null);
        setOpen(false);
        openRoute(a.placeId, here);
        return;
      }
      case 'nearest': {
        setBusy('Finding where you are…');
        const here = await where();
        setBusy(null);
        const onCampus = here && offCampusDistance(currentPosition(here)) === undefined;
        const best = onCampus ? closest(here, a) : undefined;
        if (!best) {
          const some = (a.ids ? a.ids.map((id) => LOCATION_BY_ID[id]) : LOCATIONS.filter((l) => l.category === a.category)).slice(0, 5);
          discussing({ places: some.map((l) => l.id) });
          say({
            text: here
              ? 'You look like you’re off campus, so I can’t tell which is closest. Here are some on campus:'
              : 'I couldn’t get your location. Here are some on campus, pick one:',
            actions: some.map((l) => ({ kind: 'route' as const, placeId: l.id, label: l.name })),
          });
          return;
        }
        const loc = best;
        discussing({ placeId: loc.id });
        setOpen(false);
        router.push({
          pathname: '/map',
          params: { from: encodeEndpoint(currentPosition(here!)), to: encodeEndpoint(fromLocation(loc)), mode: 'walk' },
        });
        say({ text: `The closest is ${loc.name}. I opened the map with the way there.` });
        return;
      }
      case 'open':
        if (a.href.startsWith('/place/')) {
          prefetchDetails(a.href.slice(7));
          discussing({ placeId: a.href.slice(7) });
        }
        setOpen(false);
        router.push(a.href as never);
        return;
      case 'link':
        if (Platform.OS === 'web') window.open(a.url, '_blank', 'noopener');
        else Linking.openURL(a.url);
        return;
      case 'call':
        Linking.openURL(`tel:${a.phone.replace(/[^0-9+]/g, '')}`);
        return;
      case 'ask':
        send(a.text);
        return;
    }
  };

  const send = async (text: string) => {
    const t = text.trim();
    if (!t || typing) return;
    setDraft('');
    setMessages((m) => [...m, { id: nextId++, from: 'me', reply: { text: t } }]);
    setTyping(true);
    const started = clockMs();
    // Normally done already (it starts when the chat opens).
    await getReady().catch(() => {});
    const { reply: r, memory: mem } = reply(t, { now: clockMs(), memory: memory.current, n: turn.current++ });
    memory.current = mem;
    // A short pause so the answer reads as a reply, not a flash.
    setTimeout(
      () => {
        setTyping(false);
        say(r);
        if (r.go) run(r.go);
      },
      Math.max(0, 380 - (clockMs() - started)),
    );
  };

  const restart = () => {
    memory.current = {};
    setMessages([{ id: nextId++, from: 'emily', reply: GREETING }]);
  };

  // Build Emily's indexes as soon as the chat opens, not on the first question.
  useEffect(() => {
    if (open) setTimeout(() => getReady().catch(() => {}), 0);
  }, [open]);

  // Newest message in view.
  useEffect(() => {
    if (open) requestAnimationFrame(() => scroller.current?.scrollToEnd({ animated: true }));
  }, [messages, typing, open, busy]);
  // Escape closes it on the web.
  useEffect(() => {
    if (Platform.OS !== 'web' || !open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const panelSize: ViewStyle = phone
    ? { left: 8, right: 8, bottom: 8, top: Math.max(8, height * 0.12) }
    : { right: 20, bottom: 96, width: 380, height: Math.min(580, height - 120) };

  return (
    <>
      {open && (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.panel, { position: FIXED }, panelSize]}
          accessibilityRole={'dialog' as never}
          accessibilityLabel="Chat with Emily"
        >
          <View style={styles.head}>
            <Image source={AVATAR} style={styles.headAvatar} accessibilityIgnoresInvertColors />
            <View style={{ flex: 1 }}>
              <View style={styles.titleRow}>
                <Text style={styles.title}>Emily</Text>
                <View style={styles.badge}>
                  <MaterialCommunityIcons name="flask-outline" size={11} color={colors.navy} />
                  <Text style={styles.badgeText}>Experimental</Text>
                </View>
              </View>
              <Text style={styles.subtitle}>Your RhodyFind helper · answers stay on your device</Text>
            </View>
            <Pressable onPress={restart} style={styles.headBtn} accessibilityLabel="Start over" hitSlop={6}>
              <MaterialCommunityIcons name="refresh" size={19} color={colors.white} />
            </Pressable>
            <Pressable onPress={() => setOpen(false)} style={styles.headBtn} accessibilityLabel="Close chat" hitSlop={6}>
              <MaterialCommunityIcons name="close" size={21} color={colors.white} />
            </Pressable>
          </View>

          <ScrollView ref={scroller} style={styles.list} contentContainerStyle={styles.listInner} keyboardShouldPersistTaps="handled">
            {messages.map((m) => (
              <Bubble key={m.id} m={m} onAction={run} />
            ))}
            {(typing || busy) && (
              <View style={styles.row}>
                <Image source={AVATAR} style={styles.avatar} />
                <View style={[styles.bubble, styles.emilyBubble]}>
                  <Text style={styles.typing}>{busy ?? '• • •'}</Text>
                </View>
              </View>
            )}
          </ScrollView>

          <View style={styles.inputRow}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={() => send(draft)}
              placeholder="Ask Emily anything…"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              returnKeyType="send"
              maxLength={300}
              accessibilityLabel="Message Emily"
              autoFocus={!phone}
            />
            <Pressable
              onPress={() => send(draft)}
              disabled={!draft.trim()}
              style={[styles.send, !draft.trim() && styles.sendOff]}
              accessibilityRole="button"
              accessibilityLabel="Send"
            >
              <MaterialCommunityIcons name="send" size={19} color={colors.white} />
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      )}

      {!(open && phone) && (
        <Pressable
          onPress={() => setOpen((o) => !o)}
          style={({ hovered, pressed }: any) => [
            styles.fab,
            { position: FIXED },
            phone && styles.fabPhone,
            (hovered || open) && styles.fabHover,
            pressed && styles.fabPressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel={open ? 'Close chat with Emily' : 'Chat with Emily, the RhodyFind helper (experimental)'}
        >
          {({ hovered }: any) => (
            <>
              <Image source={AVATAR} style={[styles.fabImage, phone && styles.fabImagePhone]} accessibilityIgnoresInvertColors />
              {hovered && !open && !phone && (
                <View style={styles.tip} pointerEvents="none">
                  <Text style={styles.tipText}>Ask Emily</Text>
                </View>
              )}
            </>
          )}
        </Pressable>
      )}
    </>
  );
}

function Bubble({ m, onAction }: { m: Message; onAction: (a: EmilyAction) => void }) {
  const mine = m.from === 'me';
  const actions = m.reply.actions ?? [];
  return (
    <View style={[styles.row, mine && styles.rowMine]}>
      {!mine && <Image source={AVATAR} style={styles.avatar} />}
      <View style={{ maxWidth: '84%', gap: 6, alignItems: mine ? 'flex-end' : 'flex-start' }}>
        <View style={[styles.bubble, mine ? styles.myBubble : styles.emilyBubble]}>
          <Text style={[styles.text, mine && styles.myText]} selectable>
            {m.reply.text}
          </Text>
        </View>
        {actions.length > 0 && (
          <View style={styles.actions}>
            {actions.map((a, i) => (
              <Pressable
                key={i}
                onPress={() => onAction(a)}
                style={({ hovered }: any) => [styles.chip, a.kind !== 'ask' && styles.chipDo, hovered && styles.chipHover]}
                accessibilityRole="button"
              >
                <MaterialCommunityIcons name={ICON[a.kind]} size={14} color={a.kind === 'ask' ? colors.navy : colors.white} />
                <Text style={[styles.chipText, a.kind !== 'ask' && styles.chipDoText]}>{a.label}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const ICON = {
  route: 'directions',
  nearest: 'crosshairs-gps',
  open: 'arrow-right',
  link: 'open-in-new',
  call: 'phone',
  ask: 'chevron-right',
} as const;

const styles = StyleSheet.create({
  fab: {
    right: 20,
    bottom: 20,
    width: 62,
    height: 62,
    borderRadius: 31,
    zIndex: 1200,
    ...shadow.card,
    shadowOpacity: 0.28,
    // Web only: the hover grow eases in.
    ...({ transitionProperty: 'transform', transitionDuration: '180ms' } as object),
  },
  // Smaller on phones, where it sits over more of the page.
  fabPhone: { width: 54, height: 54, borderRadius: 27, right: 14, bottom: 14 },
  fabImagePhone: { width: 54, height: 54, borderRadius: 27 },
  fabHover: { transform: [{ scale: 1.07 }] },
  fabPressed: { transform: [{ scale: 0.95 }] },
  fabImage: { width: 62, height: 62, borderRadius: 31 },
  tip: {
    position: 'absolute',
    right: 72,
    top: 17,
    backgroundColor: colors.navy,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  tipText: { color: colors.white, fontSize: 13, fontWeight: '700', whiteSpace: 'nowrap' } as object,
  panel: {
    zIndex: 1200,
    backgroundColor: colors.background,
    borderRadius: radius.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
    shadowOpacity: 0.24,
    shadowRadius: 30,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: colors.navy,
    borderBottomWidth: 3,
    borderBottomColor: colors.keaney,
  },
  headAvatar: { width: 40, height: 40, borderRadius: 20 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: colors.white, fontSize: 17, fontWeight: '800' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.keaney,
    borderRadius: radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  badgeText: { color: colors.navy, fontSize: 10, fontWeight: '800', letterSpacing: 0.3, textTransform: 'uppercase' },
  subtitle: { color: '#BFD7EE', fontSize: 11.5, marginTop: 2 },
  headBtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  list: { flex: 1 },
  listInner: { padding: 14, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  rowMine: { justifyContent: 'flex-end' },
  avatar: { width: 28, height: 28, borderRadius: 14 },
  bubble: { paddingHorizontal: 13, paddingVertical: 9, borderRadius: 18 },
  emilyBubble: { backgroundColor: colors.white, borderBottomLeftRadius: 6, borderWidth: 1, borderColor: colors.border },
  myBubble: { backgroundColor: colors.navy, borderBottomRightRadius: 6 },
  text: { color: colors.text, fontSize: 14.5, lineHeight: 20 },
  myText: { color: colors.white },
  typing: { color: colors.textMuted, fontSize: 14, letterSpacing: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.keaneyTint,
    borderWidth: 1,
    borderColor: '#CFE3F7',
  },
  chipDo: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipHover: { opacity: 0.85 },
  chipText: { color: colors.navy, fontSize: 13, fontWeight: '600' },
  chipDoText: { color: colors.white },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.white,
  },
  input: {
    flex: 1,
    height: 42,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    fontSize: 15,
    color: colors.text,
  },
  send: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  sendOff: { opacity: 0.4 },
});
