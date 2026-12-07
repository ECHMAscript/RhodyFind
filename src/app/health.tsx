import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, Image, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@/components/Icon';
import { router } from 'expo-router';
import { Header } from '@/components/Header';
import { svgUri } from '@/components/menu/artKit';
import {
  BOOK_STEPS,
  BOOTH_NOTES,
  BOOTH_STEPS,
  DIRECTORY,
  HS,
  IMMUNIZATIONS,
  INSURANCE,
  LAB_XRAY,
  NEW_STUDENT_NOTES,
  NEW_STUDENT_STEPS,
  OUTSIDE_CARE,
  PHARMACY,
  SERVICES,
  SOURCES,
  campusNow,
  statusOf,
  weekTable,
  type Service,
  type Step,
} from '@/data/healthServices';
import type { IconName } from '@/data/locations';
import { breakpoints, colors, radius, shadow } from '@/theme';

// Health Services' accents, beside the Rhody navy and Keaney blue: a clinical
// teal for "open", and emergency red used only for 911.
const TEAL = '#0F8F7E';
const RED = '#D62839';

const tel = (phone: string) => Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`);
const open = (url: string) => Linking.openURL(url);

type SectionId = 'status' | 'book' | 'new' | 'insurance' | 'shots' | 'pharmacy' | 'closed' | 'contact';

/** "What do you need?": each answer says what to do and points to the section with the details. */
const NEEDS: { id: string; label: string; icon: IconName; color: string }[] = [
  { id: 'emergency', label: 'An emergency', icon: 'ambulance', color: RED },
  { id: 'sick', label: 'I’m sick or hurt', icon: 'thermometer', color: colors.navy },
  { id: 'rx', label: 'A prescription', icon: 'pill', color: TEAL },
  { id: 'shots', label: 'Shots & requirements', icon: 'needle', color: '#2F6FD6' },
  { id: 'insurance', label: 'Insurance or a bill', icon: 'shield-check-outline', color: '#7B4FC4' },
  { id: 'closed', label: 'Care when it’s closed', icon: 'weather-night', color: '#0B2D5C' },
  { id: 'booth', label: 'A private telehealth space', icon: 'laptop', color: '#C69214' },
  { id: 'new', label: 'I’m a new student', icon: 'school', color: '#E2703A' },
];

/** The URI Health Services guide: live hours, what to do, how to book, and who to call. */
export default function HealthScreen() {
  const { width } = useWindowDimensions();
  const compact = width < breakpoints.tablet;
  const wide = width >= 1000;

  // Live status: re-checked every minute.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  const statuses = useMemo(() => SERVICES.map((s) => ({ service: s, status: statusOf(s, now) })), [now]);
  const front = statuses[0].status;

  const [need, setNeed] = useState<string>();

  // Jumping to a section: its offset within the page, plus the page's offset in the scroll view.
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // Layout positions, kept in one stable object (written by onLayout, read on tap).
  const [pos] = useState(() => new Map<SectionId | 'page', number>());
  const jump = (id: SectionId) => scroll.current?.scrollTo({ y: Math.max(0, (pos.get('page') ?? 0) + (pos.get(id) ?? 0) - 12), animated: true });
  const section = (id: SectionId) => ({ onLayout: (e: { nativeEvent: { layout: { y: number } } }) => void pos.set(id, e.nativeEvent.layout.y) });

  return (
    <View style={styles.screen}>
      <Header crumbs={[{ label: 'Health Services' }]} />
      <ScrollView ref={scroll} contentContainerStyle={{ paddingBottom: 56 }}>
        {/* Emergency first, always */}
        <Pressable onPress={() => tel('911')} style={styles.emergency} accessibilityRole="button" accessibilityLabel="Emergency: call 911">
          <MaterialCommunityIcons name="phone-alert" size={18} color={colors.white} />
          <Text style={styles.emergencyText}>
            Emergency? <Text style={{ fontWeight: '900' }}>Call 911</Text>: URI EMS responds on campus 24/7
          </Text>
          <MaterialCommunityIcons name="chevron-right" size={18} color={colors.white} />
        </Pressable>

        <Hero compact={compact} wide={wide} status={front} onBook={() => jump('book')} />

        <View style={[styles.page, compact && styles.pageCompact]} onLayout={(e) => void pos.set('page', e.nativeEvent.layout.y)}>
          {/* Quick actions */}
          <View style={[styles.quick, compact && styles.quickCompact]}>
            <QuickAction icon="calendar-plus" label="Book online" sub="Patient Portal" onPress={() => open(HS.portal)} primary />
            <QuickAction icon="phone" label="Call to book" sub={HS.phone} onPress={() => tel(HS.phone)} />
            <QuickAction icon="map-marker-path" label="Directions" sub="Potter Building" onPress={() => router.push(`/map?to=${HS.placeId}`)} />
            <QuickAction icon="credit-card-outline" label="Pay a bill" sub="Online payment" onPress={() => open(HS.pay)} />
          </View>

          {/* What do you need? */}
          <Card>
            <Eyebrow icon="compass-outline" text="START HERE" />
            <Text style={styles.h2}>What do you need?</Text>
            <View style={styles.needs}>
              {NEEDS.map((n) => {
                const on = need === n.id;
                return (
                  <Pressable
                    key={n.id}
                    onPress={() => setNeed(on ? undefined : n.id)}
                    style={({ hovered }: any) => [styles.need, { flexBasis: compact ? '47%' : '23%' }, on && { backgroundColor: n.color, borderColor: n.color }, hovered && !on && { borderColor: n.color }]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                  >
                    <MaterialCommunityIcons name={n.icon} size={24} color={on ? colors.white : n.color} />
                    <Text style={[styles.needText, on && { color: colors.white }]}>{n.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            {need && <NeedAnswer need={need} statuses={statuses} jump={jump} />}
          </Card>

          {/* Live hours board */}
          <View {...section('status')}>
            <Card>
              <Eyebrow icon="clock-outline" text="RIGHT NOW" />
              <Text style={styles.h2}>What’s open</Text>
              <Text style={styles.muted}>
                Campus time, {campusNow(now).weekday}. {statuses[0].status.kind === 'break' ? 'Winter break hours. ' : ''}
                {statuses[0].status.kind === 'special' ? 'Holiday hours today. ' : ''}Hours change over breaks and holidays; the{' '}
                <Text style={styles.link} onPress={() => open(HS.hoursPage)}>
                  official hours page
                </Text>{' '}
                has the latest.
              </Text>
              <View style={{ gap: 8, marginTop: 6 }}>
                {statuses.map(({ service, status }) => (
                  <ServiceRow key={service.id} service={service} status={status} />
                ))}
              </View>
            </Card>
          </View>

          {/* How to book */}
          <View {...section('book')}>
            <Card>
              <Eyebrow icon="calendar-check" text="BOOK A VISIT" />
              <Text style={styles.h2}>How to book</Text>
              <Text style={styles.muted}>Online in the Patient Portal, any time, or by phone at {HS.phone}.</Text>
              <BookingGuide compact={compact} />
            </Card>
          </View>

          {/* Two columns on wide screens */}
          <View style={[styles.cols, wide && styles.colsWide]}>
            <View style={styles.col} {...section('new')}>
              <Card>
                <Eyebrow icon="school" text="NEW STUDENTS" />
                <Text style={styles.h2}>Your health requirements</Text>
                <Text style={styles.muted}>{NEW_STUDENT_NOTES.minutes} Done in the Patient Portal.</Text>
                <Checklist />
                <Notice icon="alert-circle-outline" color="#B4540F" text={NEW_STUDENT_NOTES.deadline} />
                <Text style={styles.small}>{NEW_STUDENT_NOTES.status}</Text>
                <LinkRow
                  links={[
                    { label: 'New student page', url: NEW_STUDENT_NOTES.page },
                    { label: 'FAQ (PDF)', url: NEW_STUDENT_NOTES.faq },
                  ]}
                />
              </Card>
            </View>
            <View style={styles.col} {...section('insurance')}>
              <Card>
                <Eyebrow icon="shield-check-outline" text="INSURANCE" />
                <Text style={styles.h2}>Health insurance</Text>
                <WaiverCountdown now={now} />
                <Text style={styles.body}>{INSURANCE.required}</Text>
                <View style={styles.rates}>
                  {INSURANCE.rates.map((r) => (
                    <View key={r.period} style={styles.rate}>
                      <Text style={styles.rateValue}>${r.student.toLocaleString('en-US')}</Text>
                      <Text style={styles.rateLabel}>{r.period}</Text>
                    </View>
                  ))}
                </View>
                <Text style={styles.small}>URI plan cost per student, 2026–27. {INSURANCE.dental}</Text>
                <Text style={styles.body}>{INSURANCE.fee}</Text>
                <View style={styles.actionsRow}>
                  <Pill icon="file-document-edit-outline" label="Waive the URI plan" onPress={() => open(INSURANCE.waiverUrl)} primary />
                  <Pill icon="phone" label={`AHP ${INSURANCE.help}`} onPress={() => tel(INSURANCE.help)} />
                  <Pill icon="open-in-new" label="Insurance page" onPress={() => open(INSURANCE.url)} />
                </View>
              </Card>
            </View>
          </View>

          {/* Immunizations */}
          <View {...section('shots')}>
            <Card>
              <Eyebrow icon="needle" text="IMMUNIZATIONS" />
              <Text style={styles.h2}>Required shots</Text>
              <Text style={styles.muted}>Rhode Island law requires proof of these for students. Some majors require more; ask your department.</Text>
              <View style={[styles.shots, !compact && styles.shotsWide]}>
                {IMMUNIZATIONS.required.map((v) => (
                  <Shot key={v.name} name={v.name} dose={v.dose} required />
                ))}
                {IMMUNIZATIONS.recommended.map((v) => (
                  <Shot key={v.name} name={v.name} dose={v.dose} />
                ))}
              </View>
              <Text style={styles.small}>{IMMUNIZATIONS.offered}</Text>
              <View style={styles.actionsRow}>
                <Pill icon="phone" label="Immunizations 401-874-4612" onPress={() => tel('401-874-4612')} />
                <Pill icon="file-download-outline" label="Immunization record form" onPress={() => open(IMMUNIZATIONS.record)} />
              </View>
            </Card>
          </View>

          {/* Pharmacy, lab and X-ray */}
          <View style={[styles.cols, wide && styles.colsWide]} {...section('pharmacy')}>
            <View style={styles.col}>
              <Card>
                <Eyebrow icon="pill" text="ON-SITE PHARMACY" />
                <Text style={styles.h2}>Pharmacy</Text>
                <StatusLine status={statuses.find((s) => s.service.id === 'pharmacy')!.status} />
                {PHARMACY.points.map((p) => (
                  <Bullet key={p} text={p} />
                ))}
                <View style={styles.actionsRow}>
                  <Pill icon="phone" label="401-874-4775" onPress={() => tel('401-874-4775')} />
                  <Pill icon="open-in-new" label="Pharmacy page" onPress={() => open(PHARMACY.url)} />
                </View>
              </Card>
            </View>
            <View style={styles.col}>
              <Card>
                <Eyebrow icon="test-tube" text="LAB & X-RAY" />
                <Text style={styles.h2}>Lab & X-ray</Text>
                <StatusLine status={statuses.find((s) => s.service.id === 'lab')!.status} label="Lab" />
                <StatusLine status={statuses.find((s) => s.service.id === 'xray')!.status} label="X-ray" />
                <Bullet text={LAB_XRAY.lab} />
                <Bullet text={LAB_XRAY.xray} />
                <Bullet text={LAB_XRAY.billing} />
              </Card>
            </View>
          </View>

          {/* When it's closed */}
          <View {...section('closed')}>
            <Card>
              <Eyebrow icon="weather-night" text="AFTER HOURS" />
              <Text style={styles.h2}>When Health Services is closed</Text>
              <Notice
                icon="ambulance"
                color={RED}
                text="Medical or mental health emergency: call 911. URI EMS answers on campus around the clock. Otherwise, Health Services follows up on the next business day."
              />
              <Text style={styles.muted}>Nearby walk-in, urgent care and emergency care, from Health Services’ community list (dated August 2024; call ahead).</Text>
              <View style={[styles.outside, !compact && styles.outsideWide]}>
                {OUTSIDE_CARE.map((c) => (
                  <Pressable
                    key={c.name}
                    onPress={() => tel(c.phone)}
                    style={({ hovered }: any) => [styles.place, c.er && styles.placeEr, hovered && { borderColor: c.er ? RED : colors.keaney }]}
                    accessibilityRole="button"
                    accessibilityLabel={`Call ${c.name}, ${c.phone}`}
                  >
                    <View style={[styles.placeIcon, { backgroundColor: c.er ? `${RED}1A` : colors.keaneyTint }]}>
                      <MaterialCommunityIcons name={c.er ? 'hospital-building' : 'medical-bag'} size={20} color={c.er ? RED : colors.navy} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text style={styles.placeName}>{c.name}</Text>
                      <Text style={styles.small}>{c.address}</Text>
                      <Text style={styles.small}>{c.hours}</Text>
                    </View>
                    <View style={styles.callChip}>
                      <MaterialCommunityIcons name="phone" size={14} color={colors.white} />
                    </View>
                  </Pressable>
                ))}
              </View>
            </Card>
          </View>

          {/* Directory */}
          <View {...section('contact')}>
            <Card>
              <Eyebrow icon="card-account-phone-outline" text="CONTACT" />
              <Text style={styles.h2}>Who to call</Text>
              <View style={styles.directory}>
                {DIRECTORY.map((d) => (
                  <Pressable
                    key={d.label}
                    onPress={() => (d.phone ? tel(d.phone) : open(`mailto:${d.email}`))}
                    style={({ hovered }: any) => [styles.dial, { flexBasis: compact ? '100%' : '31%' }, hovered && { borderColor: colors.keaney }]}
                    accessibilityRole="button"
                  >
                    <MaterialCommunityIcons name={d.icon} size={20} color={colors.navy} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.dialLabel}>{d.label}</Text>
                      <Text style={styles.dialValue}>{d.phone ?? d.email}</Text>
                    </View>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.small}>
                {HS.fullName} · {HS.building}, {HS.address} · {HS.accreditation}. Counseling and mental health:{' '}
                <Text style={styles.link} onPress={() => open(HS.mentalHealth)}>
                  Mental Health & Wellness
                </Text>
                .
              </Text>
            </Card>
          </View>

          <Text style={styles.sources}>
            From URI Health Services’ website, read December 2, 2026:{' '}
            {SOURCES.map((s, i) => (
              <Text key={s.url}>
                <Text style={styles.link} onPress={() => open(s.url)}>
                  {s.label}
                </Text>
                {i < SOURCES.length - 1 ? '; ' : '.'}
              </Text>
            ))}{' '}
            RhodyFind isn’t affiliated with Health Services; check with them for anything about your care.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

// ---------------------------------------------------------------- Hero

// A heartbeat line that draws itself across the hero (web; an SVG with its own animation).
const PULSE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 160" preserveAspectRatio="none">
<style>.l{fill:none;stroke:#68ABE8;stroke-width:3;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:2400;stroke-dashoffset:2400;animation:d 3.2s cubic-bezier(.45,0,.2,1) infinite}
.g{fill:none;stroke:#68ABE8;stroke-width:10;opacity:.12}
@keyframes d{0%{stroke-dashoffset:2400}60%{stroke-dashoffset:0}100%{stroke-dashoffset:0;opacity:0}}
@media (prefers-reduced-motion: reduce){.l{animation:none;stroke-dashoffset:0}}</style>
<path class="g" d="M0 100 H330 L360 100 L380 40 L405 150 L425 70 L440 100 H760 L790 100 L810 30 L835 155 L855 80 L870 100 H1200"/>
<path class="l" d="M0 100 H330 L360 100 L380 40 L405 150 L425 70 L440 100 H760 L790 100 L810 30 L835 155 L855 80 L870 100 H1200"/>
</svg>`;

function Hero({ compact, wide, status, onBook }: { compact: boolean; wide: boolean; status: ReturnType<typeof statusOf>; onBook: () => void }) {
  return (
    <LinearGradient colors={[colors.navy, '#0E3B73']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, compact && styles.heroCompact]}>
      {Platform.OS === 'web' && (
        <Image source={{ uri: svgUri(PULSE) }} style={styles.pulse} resizeMode="stretch" pointerEvents="none" accessibilityElementsHidden />
      )}
      <View style={[styles.heroInner, wide && styles.heroInnerWide]}>
        <View style={{ flex: 1, gap: 10 }}>
          <View style={styles.heroKickerRow}>
            <View style={styles.cross}>
              <MaterialCommunityIcons name="medical-bag" size={18} color={colors.navy} />
            </View>
            <Text style={styles.heroKicker}>RHODY HEALTH GUIDE</Text>
          </View>
          <Text style={[styles.heroTitle, compact && styles.heroTitleCompact]}>Health Services</Text>
          <Text style={styles.heroSub}>
            {HS.fullName}, in the {HS.building} by the residence halls. Visits, a pharmacy, lab and X-ray, shots and
            more, for every student.
          </Text>
          <View style={styles.heroStats}>
            {HS.stats.map((s) => (
              <View key={s.label} style={styles.heroStat}>
                <Text style={styles.heroStatValue}>{s.value}</Text>
                <Text style={styles.heroStatLabel}>{s.label}</Text>
              </View>
            ))}
          </View>
        </View>
        <View style={[styles.statusCard, wide ? { width: 330 } : { alignSelf: 'stretch' }]}>
          <View style={styles.statusTop}>
            <LiveDot open={status.open} />
            <Text style={[styles.statusState, { color: status.open ? TEAL : RED }]}>{status.open ? 'Open now' : 'Closed now'}</Text>
          </View>
          <Text style={styles.statusText}>{status.text}</Text>
          {status.note && status.open && <Text style={styles.small}>{status.note}</Text>}
          <Pressable onPress={onBook} style={({ hovered }: any) => [styles.statusBtn, hovered && { opacity: 0.9 }]} accessibilityRole="button">
            <MaterialCommunityIcons name="calendar-plus" size={18} color={colors.white} />
            <Text style={styles.statusBtnText}>How to book a visit</Text>
          </Pressable>
          <Pressable onPress={() => tel(HS.phone)} style={styles.statusCall} accessibilityRole="button">
            <MaterialCommunityIcons name="phone" size={16} color={colors.navy} />
            <Text style={styles.statusCallText}>{HS.phone}</Text>
          </Pressable>
        </View>
      </View>
    </LinearGradient>
  );
}

/** A status dot that pulses while open. */
function LiveDot({ open }: { open: boolean }) {
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!open) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1100, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(pulse, { toValue: 0, duration: 0, useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [open, pulse]);
  const color = open ? TEAL : RED;
  return (
    <View style={{ width: 16, height: 16, alignItems: 'center', justifyContent: 'center' }}>
      {open && (
        <Animated.View
          style={{
            position: 'absolute',
            width: 16,
            height: 16,
            borderRadius: 8,
            backgroundColor: color,
            opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 2] }) }],
          }}
        />
      )}
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
    </View>
  );
}

// ---------------------------------------------------------------- Pieces

function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

function Eyebrow({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.eyebrow}>
      <MaterialCommunityIcons name={icon} size={14} color={colors.keaney} />
      <Text style={styles.eyebrowText}>{text}</Text>
    </View>
  );
}

function QuickAction({ icon, label, sub, onPress, primary }: { icon: IconName; label: string; sub: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ hovered }: any) => [styles.qa, primary && styles.qaPrimary, hovered && styles.qaHover]} accessibilityRole="button">
      <View style={[styles.qaIcon, primary && { backgroundColor: 'rgba(255,255,255,0.15)' }]}>
        <MaterialCommunityIcons name={icon} size={22} color={primary ? colors.white : colors.navy} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.qaLabel, primary && { color: colors.white }]}>{label}</Text>
        <Text style={[styles.qaSub, primary && { color: 'rgba(255,255,255,0.75)' }]} numberOfLines={1}>
          {sub}
        </Text>
      </View>
    </Pressable>
  );
}

function Pill({ icon, label, onPress, primary }: { icon: IconName; label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ hovered }: any) => [styles.pill, primary && styles.pillPrimary, hovered && { opacity: 0.88 }]} accessibilityRole="button">
      <MaterialCommunityIcons name={icon} size={16} color={primary ? colors.white : colors.navy} />
      <Text style={[styles.pillText, primary && { color: colors.white }]}>{label}</Text>
    </Pressable>
  );
}

function Notice({ icon, color, text }: { icon: IconName; color: string; text: string }) {
  return (
    <View style={[styles.notice, { borderLeftColor: color, backgroundColor: `${color}12` }]}>
      <MaterialCommunityIcons name={icon} size={18} color={color} />
      <Text style={styles.noticeText}>{text}</Text>
    </View>
  );
}

function Bullet({ text }: { text: string }) {
  return (
    <View style={styles.bullet}>
      <MaterialCommunityIcons name="check-circle" size={16} color={TEAL} style={{ marginTop: 2 }} />
      <Text style={styles.body}>{text}</Text>
    </View>
  );
}

function LinkRow({ links }: { links: { label: string; url: string }[] }) {
  return (
    <View style={styles.actionsRow}>
      {links.map((l) => (
        <Pill key={l.url} icon="open-in-new" label={l.label} onPress={() => open(l.url)} />
      ))}
    </View>
  );
}

function StatusLine({ status, label }: { status: ReturnType<typeof statusOf>; label?: string }) {
  return (
    <View style={styles.statusLine}>
      <LiveDot open={status.open} />
      <Text style={[styles.statusLineText, { color: status.open ? TEAL : RED }]}>
        {label ? `${label}: ` : ''}
        {status.open ? 'Open' : 'Closed'}
      </Text>
      <Text style={styles.small}>{status.text}</Text>
    </View>
  );
}

/** One service on the hours board: live status, and its usual week when opened. */
function ServiceRow({ service, status }: { service: Service; status: ReturnType<typeof statusOf> }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <View style={[styles.svc, expanded && { borderColor: colors.keaney }]}>
      <Pressable onPress={() => setExpanded((v) => !v)} style={styles.svcRow} accessibilityRole="button" accessibilityState={{ expanded }}>
        <View style={[styles.svcIcon, { backgroundColor: status.open ? `${TEAL}1A` : colors.background }]}>
          <MaterialCommunityIcons name={service.icon} size={20} color={status.open ? TEAL : colors.textMuted} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.svcName}>{service.name}</Text>
          <Text style={styles.small}>
            {status.text}
            {status.open && status.note ? ` · ${status.note.toLowerCase()}` : ''}
          </Text>
        </View>
        <View style={[styles.badge, { backgroundColor: status.open ? TEAL : '#E9ECF1' }]}>
          <Text style={[styles.badgeText, { color: status.open ? colors.white : colors.textMuted }]}>{status.open ? 'OPEN' : 'CLOSED'}</Text>
        </View>
        <MaterialCommunityIcons name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textMuted} />
      </Pressable>
      {expanded && (
        <View style={styles.week}>
          {weekTable(service).map((r) => (
            <View key={r.label} style={styles.weekRow}>
              <Text style={styles.weekLabel}>{r.label}</Text>
              <Text style={styles.weekText}>{r.text}</Text>
            </View>
          ))}
          {service.note && <Text style={styles.small}>{service.note}</Text>}
          <View style={styles.actionsRow}>
            <Pill icon="phone" label={service.phone} onPress={() => tel(service.phone)} />
            <Pill icon="open-in-new" label="More" onPress={() => open(service.url)} />
          </View>
        </View>
      )}
    </View>
  );
}

/** A walkthrough with a progress bar: one step at a time, or all at once. */
function BookingGuide({ compact }: { compact: boolean }) {
  const [which, setWhich] = useState<'visit' | 'booth'>('visit');
  const [step, setStep] = useState(0);
  const steps: Step[] = which === 'visit' ? BOOK_STEPS : BOOTH_STEPS;
  const s = steps[step];
  const switchTo = (w: 'visit' | 'booth') => {
    setWhich(w);
    setStep(0);
  };
  return (
    <View style={{ gap: 14, marginTop: 4 }}>
      <View style={styles.seg}>
        {(['visit', 'booth'] as const).map((w) => (
          <Pressable key={w} onPress={() => switchTo(w)} style={[styles.segBtn, which === w && styles.segBtnOn]} accessibilityRole="tab" accessibilityState={{ selected: which === w }}>
            <MaterialCommunityIcons name={w === 'visit' ? 'stethoscope' : 'laptop'} size={16} color={which === w ? colors.white : colors.navy} />
            <Text style={[styles.segText, which === w && { color: colors.white }]}>{w === 'visit' ? 'A visit' : 'Telehealth booth'}</Text>
          </Pressable>
        ))}
      </View>

      {/* Progress: one segment per step, tap any to jump */}
      <View style={styles.progress}>
        {steps.map((_, i) => (
          <Pressable key={i} onPress={() => setStep(i)} style={[styles.progressSeg, i <= step && styles.progressSegOn]} accessibilityLabel={`Step ${i + 1}`} hitSlop={6} />
        ))}
      </View>

      <View style={[styles.stepCard, compact && { flexDirection: 'column' }]}>
        <View style={styles.stepNum}>
          <Text style={styles.stepNumText}>{step + 1}</Text>
          <Text style={styles.stepOf}>of {steps.length}</Text>
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={styles.stepTitle}>{s.title}</Text>
          <Text style={styles.body}>{s.detail}</Text>
          {step === 0 && <Pill icon="open-in-new" label="Open the Patient Portal" onPress={() => open(HS.portal)} primary />}
        </View>
      </View>

      <View style={styles.stepNav}>
        <Pill icon="chevron-left" label="Back" onPress={() => setStep((v) => Math.max(0, v - 1))} />
        {step < steps.length - 1 ? (
          <Pill icon="chevron-right" label="Next step" onPress={() => setStep((v) => v + 1)} primary />
        ) : (
          <Pill icon="check" label="Start over" onPress={() => setStep(0)} primary />
        )}
      </View>
      {which === 'booth' && BOOTH_NOTES.map((n) => <Bullet key={n} text={n} />)}
      {which === 'visit' && <Text style={styles.small}>Need a visit but booking online isn’t working? Call {HS.phone}.</Text>}
    </View>
  );
}

const CHECK_KEY = 'rhodyfind-health-checklist';
const readChecks = (): string[] => {
  try {
    return Platform.OS === 'web' ? JSON.parse(window.localStorage.getItem(CHECK_KEY) ?? '[]') : [];
  } catch {
    return [];
  }
};

/** The new-student requirements as a checklist, remembered in this browser. */
function Checklist() {
  const [done, setDone] = useState<string[]>(readChecks);
  const toggle = (id: string) =>
    setDone((d) => {
      const next = d.includes(id) ? d.filter((x) => x !== id) : [...d, id];
      try {
        if (Platform.OS === 'web') window.localStorage.setItem(CHECK_KEY, JSON.stringify(next));
      } catch {
        // Private mode or storage off: the checklist still works for this visit.
      }
      return next;
    });
  const count = NEW_STUDENT_STEPS.filter((s) => done.includes(s.id)).length;
  return (
    <View style={{ gap: 8, marginTop: 4 }}>
      <View style={styles.checkProgressRow}>
        <View style={styles.checkBar}>
          <View style={[styles.checkFill, { width: `${(count / NEW_STUDENT_STEPS.length) * 100}%` }]} />
        </View>
        <Text style={styles.checkCount}>
          {count}/{NEW_STUDENT_STEPS.length}
        </Text>
      </View>
      {NEW_STUDENT_STEPS.map((s) => {
        const on = done.includes(s.id);
        return (
          <Pressable key={s.id} onPress={() => toggle(s.id)} style={[styles.check, on && styles.checkOn]} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
            <MaterialCommunityIcons name={on ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'} size={22} color={on ? TEAL : colors.gray} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.checkTitle, on && styles.checkTitleOn]}>
                {s.title}
                {s.who ? <Text style={styles.who}> · {s.who}</Text> : null}
              </Text>
              {!on && <Text style={styles.small}>{s.detail}</Text>}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Days left to waive the URI plan. */
function WaiverCountdown({ now }: { now: number }) {
  const today = campusNow(now).date;
  const days = Math.round((Date.parse(INSURANCE.waiverDeadline) - Date.parse(today)) / 86_400_000);
  const passed = days < 0;
  return (
    <View style={[styles.countdown, passed && { backgroundColor: '#ECEEF1' }]}>
      <View style={styles.countdownNum}>
        <Text style={styles.countdownValue}>{passed ? '—' : days}</Text>
        <Text style={styles.countdownUnit}>{passed ? '' : days === 1 ? 'day' : 'days'}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.countdownTitle}>{INSURANCE.waiverLabel}</Text>
        <Text style={styles.small}>
          {passed ? 'This deadline has passed; check the insurance page for the next one.' : 'January 8, 2027. Do nothing and you’re enrolled in the URI plan.'}
        </Text>
      </View>
    </View>
  );
}

function Shot({ name, dose, required }: { name: string; dose: string; required?: boolean }) {
  return (
    <View style={[styles.shot, !required && styles.shotRec]}>
      <View style={[styles.shotTag, { backgroundColor: required ? colors.navy : colors.keaneyTint }]}>
        <Text style={[styles.shotTagText, { color: required ? colors.white : colors.navy }]}>{required ? 'REQUIRED' : 'RECOMMENDED'}</Text>
      </View>
      <Text style={styles.shotName}>{name}</Text>
      <Text style={styles.small}>{dose}</Text>
    </View>
  );
}

/** The answer to "What do you need?". */
function NeedAnswer({ need, statuses, jump }: { need: string; statuses: { service: Service; status: ReturnType<typeof statusOf> }[]; jump: (id: SectionId) => void }) {
  const st = (id: string) => statuses.find((s) => s.service.id === id)!.status;
  const answer: { title: string; lines: string[]; actions: { icon: IconName; label: string; onPress: () => void; primary?: boolean }[] } = (() => {
    switch (need) {
      case 'emergency':
        return {
          title: 'Call 911 now',
          lines: ['URI EMS sends an ambulance on campus 24/7/365. For a mental health emergency, call 911 too.'],
          actions: [{ icon: 'phone-alert', label: 'Call 911', onPress: () => tel('911'), primary: true }],
        };
      case 'sick':
        return {
          title: st('appointments').open ? 'Book a visit today' : 'Book the next opening',
          lines: [
            `Appointments: ${st('appointments').text}.`,
            'About 80% of patients are seen the same day. Weekends are urgent care only (10 a.m. – 4 p.m. in the school year).',
          ],
          actions: [
            { icon: 'calendar-plus', label: 'Book online', onPress: () => open(HS.portal), primary: true },
            { icon: 'phone', label: `Call ${HS.phone}`, onPress: () => tel(HS.phone) },
            { icon: 'format-list-numbered', label: 'Step-by-step', onPress: () => jump('book') },
          ],
        };
      case 'rx':
        return {
          title: `Pharmacy: ${st('pharmacy').open ? 'open now' : 'closed now'}`,
          lines: [`${st('pharmacy').text}. Most prescriptions are $0 – $15 with the Health Fee.`],
          actions: [
            { icon: 'phone', label: 'Call 401-874-4775', onPress: () => tel('401-874-4775'), primary: true },
            { icon: 'arrow-down', label: 'Pharmacy details', onPress: () => jump('pharmacy') },
          ],
        };
      case 'shots':
        return {
          title: 'Vaccines and requirements',
          lines: ['Five shots are required by state law. Health Services gives most vaccines on site, and flu shots are free in season.'],
          actions: [
            { icon: 'arrow-down', label: 'See what’s required', onPress: () => jump('shots'), primary: true },
            { icon: 'phone', label: 'Call 401-874-4612', onPress: () => tel('401-874-4612') },
          ],
        };
      case 'insurance':
        return {
          title: 'Insurance, waivers and bills',
          lines: ['Waive the URI plan by January 8, 2027 for spring, or you’re enrolled automatically. Pay a Health Services bill online.'],
          actions: [
            { icon: 'arrow-down', label: 'Insurance details', onPress: () => jump('insurance'), primary: true },
            { icon: 'credit-card-outline', label: 'Pay a bill', onPress: () => open(HS.pay) },
          ],
        };
      case 'closed':
        return {
          title: 'Care when it’s closed',
          lines: ['Emergencies: call 911. Otherwise, walk-in and urgent care clinics nearby are listed below, and South County Hospital’s ER is open 24 hours.'],
          actions: [{ icon: 'arrow-down', label: 'Nearby care', onPress: () => jump('closed'), primary: true }],
        };
      case 'booth':
        return {
          title: 'Reserve the telehealth booth',
          lines: ['A free, private room for an online or phone visit with your own provider. One-hour slots, booked in the Patient Portal.'],
          actions: [{ icon: 'arrow-down', label: 'How to reserve', onPress: () => jump('book'), primary: true }],
        };
      default:
        return {
          title: 'Finish your health requirements',
          lines: ['About 10 to 15 minutes in the Patient Portal. A missed deadline can block registration.'],
          actions: [{ icon: 'arrow-down', label: 'Open the checklist', onPress: () => jump('new'), primary: true }],
        };
    }
  })();
  return (
    <View style={[styles.answer, need === 'emergency' && { borderColor: RED, backgroundColor: `${RED}0D` }]}>
      <Text style={[styles.answerTitle, need === 'emergency' && { color: RED }]}>{answer.title}</Text>
      {answer.lines.map((l) => (
        <Text key={l} style={styles.body}>
          {l}
        </Text>
      ))}
      <View style={styles.actionsRow}>
        {answer.actions.map((a) => (
          <Pill key={a.label} {...a} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  emergency: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 16, backgroundColor: RED },
  emergencyText: { color: colors.white, fontSize: 14, fontWeight: '600', flexShrink: 1, textAlign: 'center' },

  hero: { paddingTop: 44, paddingBottom: 56, paddingHorizontal: 24, overflow: 'hidden' },
  heroCompact: { paddingTop: 30, paddingBottom: 30, paddingHorizontal: 16 },
  pulse: { position: 'absolute', left: 0, right: 0, bottom: 10, height: 140, opacity: 0.9 },
  heroInner: { width: '100%', maxWidth: 1120, alignSelf: 'center', gap: 22 },
  heroInnerWide: { flexDirection: 'row', alignItems: 'center' },
  heroKickerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cross: { width: 30, height: 30, borderRadius: 8, backgroundColor: colors.keaney, alignItems: 'center', justifyContent: 'center' },
  heroKicker: { color: colors.keaney, fontSize: 13, fontWeight: '800', letterSpacing: 3 },
  heroTitle: { color: colors.white, fontSize: 56, fontWeight: '900', letterSpacing: -1.5 },
  heroTitleCompact: { fontSize: 40 },
  heroSub: { color: 'rgba(255,255,255,0.86)', fontSize: 17, lineHeight: 25, maxWidth: 600 },
  heroStats: { flexDirection: 'row', flexWrap: 'wrap', gap: 22, marginTop: 6 },
  heroStat: { gap: 0 },
  heroStatValue: { color: colors.white, fontSize: 28, fontWeight: '900' },
  heroStatLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 13, fontWeight: '600' },
  statusCard: { backgroundColor: colors.white, borderRadius: radius.xl, padding: 20, gap: 8, ...shadow.card },
  statusTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusState: { fontSize: 14, fontWeight: '900', letterSpacing: 0.5 },
  statusText: { fontSize: 22, fontWeight: '900', color: colors.navy },
  statusBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 46, borderRadius: radius.pill, backgroundColor: colors.navy, marginTop: 6 },
  statusBtnText: { color: colors.white, fontWeight: '800', fontSize: 15 },
  statusCall: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40 },
  statusCallText: { color: colors.navy, fontWeight: '800', fontSize: 15 },

  page: { width: '100%', maxWidth: 1120, alignSelf: 'center', paddingHorizontal: 32, marginTop: -26, gap: 18 },
  pageCompact: { paddingHorizontal: 14, marginTop: 14, gap: 14 },
  quick: { flexDirection: 'row', gap: 12 },
  quickCompact: { flexWrap: 'wrap' },
  qa: { flex: 1, flexBasis: '45%', flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg, backgroundColor: colors.white, ...shadow.card, shadowOpacity: 0.08 },
  qaPrimary: { backgroundColor: TEAL },
  qaHover: { transform: [{ translateY: -2 }] },
  qaIcon: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.keaneyTint },
  qaLabel: { fontSize: 15, fontWeight: '800', color: colors.navy },
  qaSub: { fontSize: 12, color: colors.textMuted },

  card: { backgroundColor: colors.white, borderRadius: radius.xl, padding: 22, gap: 10, ...shadow.card, shadowOpacity: 0.07 },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  eyebrowText: { color: colors.keaney, fontSize: 12, fontWeight: '900', letterSpacing: 2 },
  h2: { fontSize: 24, fontWeight: '900', color: colors.navy, letterSpacing: -0.3 },
  body: { fontSize: 15, lineHeight: 22, color: colors.text, flexShrink: 1 },
  muted: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
  small: { fontSize: 12, lineHeight: 17, color: colors.textMuted },
  link: { textDecorationLine: 'underline', color: colors.navy },

  needs: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  need: { flexGrow: 1, minHeight: 84, padding: 12, gap: 8, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.white, justifyContent: 'space-between' },
  needText: { fontSize: 14, fontWeight: '800', color: colors.navy },
  answer: { marginTop: 6, padding: 16, gap: 8, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.keaney, backgroundColor: colors.keaneyTint },
  answerTitle: { fontSize: 18, fontWeight: '900', color: colors.navy },

  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, alignSelf: 'flex-start' },
  pillPrimary: { backgroundColor: colors.navy, borderColor: colors.navy },
  pillText: { fontSize: 13, fontWeight: '800', color: colors.navy },

  svc: { borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.border, overflow: 'hidden' },
  svcRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  svcIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  svcName: { fontSize: 15, fontWeight: '800', color: colors.navy },
  badge: { paddingHorizontal: 9, height: 24, borderRadius: radius.pill, justifyContent: 'center' },
  badgeText: { fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  week: { paddingHorizontal: 14, paddingBottom: 14, gap: 6, backgroundColor: colors.background, paddingTop: 10 },
  weekRow: { flexDirection: 'row', gap: 10 },
  weekLabel: { width: 90, fontSize: 13, fontWeight: '800', color: colors.navy },
  weekText: { flex: 1, fontSize: 13, color: colors.text },
  statusLine: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  statusLineText: { fontSize: 14, fontWeight: '900' },

  seg: { flexDirection: 'row', alignSelf: 'flex-start', padding: 4, gap: 4, borderRadius: radius.pill, backgroundColor: colors.background },
  segBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 16, borderRadius: radius.pill },
  segBtnOn: { backgroundColor: colors.navy },
  segText: { fontSize: 14, fontWeight: '800', color: colors.navy },
  progress: { flexDirection: 'row', gap: 6 },
  progressSeg: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.border },
  progressSegOn: { backgroundColor: TEAL },
  stepCard: { flexDirection: 'row', gap: 16, padding: 18, borderRadius: radius.lg, backgroundColor: colors.keaneyTint },
  stepNum: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  stepNumText: { color: colors.white, fontSize: 24, fontWeight: '900', lineHeight: 26 },
  stepOf: { color: colors.keaney, fontSize: 11, fontWeight: '700' },
  stepTitle: { fontSize: 18, fontWeight: '900', color: colors.navy },
  stepNav: { flexDirection: 'row', justifyContent: 'space-between' },

  cols: { gap: 18 },
  colsWide: { flexDirection: 'row', alignItems: 'flex-start' },
  col: { flex: 1, minWidth: 0 },

  checkProgressRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkBar: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: 'hidden' },
  checkFill: { height: '100%', backgroundColor: TEAL, borderRadius: 4 },
  checkCount: { fontSize: 13, fontWeight: '900', color: colors.navy },
  check: { flexDirection: 'row', gap: 10, padding: 10, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  checkOn: { backgroundColor: `${TEAL}0D`, borderColor: `${TEAL}55` },
  checkTitle: { fontSize: 14, fontWeight: '800', color: colors.navy },
  checkTitleOn: { color: TEAL, textDecorationLine: 'line-through' },
  who: { fontSize: 12, fontWeight: '700', color: '#E2703A' },
  notice: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: radius.md, borderLeftWidth: 4 },
  noticeText: { flex: 1, fontSize: 13, lineHeight: 19, color: colors.text },

  countdown: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: radius.lg, backgroundColor: '#EFE8FA' },
  countdownNum: { width: 72, height: 72, borderRadius: 18, backgroundColor: '#7B4FC4', alignItems: 'center', justifyContent: 'center' },
  countdownValue: { color: colors.white, fontSize: 28, fontWeight: '900', lineHeight: 30 },
  countdownUnit: { color: 'rgba(255,255,255,0.85)', fontSize: 11, fontWeight: '800' },
  countdownTitle: { fontSize: 15, fontWeight: '900', color: colors.navy },
  rates: { flexDirection: 'row', gap: 10 },
  rate: { flex: 1, padding: 12, borderRadius: radius.md, backgroundColor: colors.background },
  rateValue: { fontSize: 22, fontWeight: '900', color: colors.navy },
  rateLabel: { fontSize: 12, color: colors.textMuted },

  shots: { gap: 10 },
  shotsWide: { flexDirection: 'row', flexWrap: 'wrap' },
  shot: { flexBasis: '31%', flexGrow: 1, padding: 12, gap: 4, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.navy },
  shotRec: { borderColor: colors.border, borderStyle: 'dashed' },
  shotTag: { alignSelf: 'flex-start', paddingHorizontal: 8, height: 20, justifyContent: 'center', borderRadius: radius.pill },
  shotTagText: { fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  shotName: { fontSize: 15, fontWeight: '800', color: colors.navy },
  bullet: { flexDirection: 'row', gap: 8 },

  outside: { gap: 10 },
  outsideWide: { flexDirection: 'row', flexWrap: 'wrap' },
  place: { flexBasis: '48%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.white },
  placeEr: { borderColor: `${RED}55` },
  placeIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  placeName: { fontSize: 14, fontWeight: '800', color: colors.navy },
  callChip: { width: 32, height: 32, borderRadius: 16, backgroundColor: TEAL, alignItems: 'center', justifyContent: 'center' },

  directory: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  dial: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.border },
  dialLabel: { fontSize: 12, color: colors.textMuted, fontWeight: '700' },
  dialValue: { fontSize: 15, fontWeight: '900', color: colors.navy },
  sources: { fontSize: 11, lineHeight: 17, color: colors.textMuted, marginTop: 4 },
});
