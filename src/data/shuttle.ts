import type { LatLng } from '@/lib/geo';
import SNAPSHOT from './shuttleRoutes.json';

/**
 * The URI campus shuttle (Rhody Shuttle Service, run by Transdev with TransLoc
 * tracking). Routes, stops and lines come from the public TransLoc (Ride
 * Systems) feed behind uri.transloc.com: a snapshot ships with the site
 * (npm run build:shuttle) and the page refreshes it live. Hours, prices and
 * links are from URI Transportation & Parking's pages, read Dec 2, 2026.
 */

export const FEED = 'https://uri.transloc.com/Services/JSONPRelay.svc';

export type ShuttleStop = { id: number; stopId: number; name: string; lat: number; lng: number };
export type ShuttleRoute = { id: number; name: string; color: string; line: string; stops: ShuttleStop[] };

export const SNAPSHOT_ROUTES = SNAPSHOT.routes as ShuttleRoute[];
export const SNAPSHOT_FETCHED = new Date(SNAPSHOT.fetched);

/** Google's encoded-polyline format (precision 5), as the feed sends lines. O(n) in the string. */
export function decodePolyline(s: string): LatLng[] {
  const pts: LatLng[] = [];
  let i = 0;
  let lat = 0;
  let lng = 0;
  while (i < s.length) {
    for (let k = 0; k < 2; k++) {
      let result = 0;
      let shift = 0;
      let b: number;
      do {
        b = s.charCodeAt(i++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (k === 0) lat += d;
      else lng += d;
    }
    pts.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return pts;
}

// ---------------------------------------------------------------- Schedule

type Span = [open: number, close: number]; // minutes after midnight
const h = (hh: number, mm = 0) => hh * 60 + mm;

export type RouteInfo = {
  /** Plain name used on the page. */
  short: string;
  serves: string;
  frequency?: string;
  /** Weekday hours, index 1 = Monday ... 5 = Friday (no weekend service). */
  weekdays: Partial<Record<1 | 2 | 3 | 4 | 5, Span>>;
  note?: string;
};

const MF = (span: Span) => ({ 1: span, 2: span, 3: span, 4: span, 5: span });

/** By TransLoc route id. */
export const ROUTE_INFO: Record<number, RouteInfo> = {
  5: {
    short: 'Blue Line',
    serves: 'Keaney parking lots, Boss Ice Arena, Fraternity Circle, Independence Square and the residence halls, to the Memorial Union and the academic core.',
    frequency: 'Every 8–15 min',
    weekdays: MF([h(7, 30), h(19)]),
    note: 'Riders who used the Ram Line to Independence Square: use the stop near the Boss Ice Arena lot (fall 2026 construction change).',
  },
  10: {
    short: 'Ram Line',
    serves: 'The Memorial Union, the Quad, the Engineering complex, Upper College Road and Gateway Apartments.',
    frequency: 'Every 15–20 min',
    weekdays: MF([h(7, 30), h(17)]),
  },
  6: {
    short: 'Hill Climber',
    serves: 'A continuous loop from the Plains Road lot through the core of campus up to Upper College Road.',
    frequency: 'Every 8–15 min',
    weekdays: { 1: [h(7, 30), h(19)], 2: [h(7, 30), h(19)], 3: [h(7, 30), h(19)], 4: [h(7, 30), h(19)], 5: [h(7, 30), h(18)] },
  },
  9: {
    short: 'Rhodyville',
    serves: 'Both directions between Plains Road, the Quad, Engineering, Butterfield Road and the Memorial Union.',
    frequency: 'Every 20 min',
    weekdays: MF([h(7, 30), h(19)]),
  },
  11: {
    short: 'Evening',
    serves: 'A continuous loop from the Plains Road lot through the Quad and down Butterfield Road.',
    weekdays: MF([h(19), h(23)]),
  },
};

/** Days that differ: URI's revised schedule for Reading Day and finals 2026 (null = no service). */
const SPECIAL: Record<string, Record<number, Span | null>> = {
  '2026-12-15': { 6: [h(8), h(15)], 5: [h(8), h(16, 30)], 10: [h(8), h(15)], 9: null, 11: null },
};
for (const d of ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-21', '2026-12-22']) {
  SPECIAL[d] = { 6: [h(7, 30), h(16, 30)], 9: [h(8), h(16)], 5: [h(7, 30), h(16, 30)], 10: [h(7, 30), h(16)], 11: null };
}
/** No shuttles over winter break; spring classes begin Jan 26, 2027 (URI academic calendar). */
const BREAK: [string, string] = ['2026-12-23', '2027-01-25'];

export const FINALS_NOTE =
  'Reading Day (Dec 15) and finals (Dec 16–18, 21–22): shorter hours, no Evening shuttle. No shuttles over winter break; service returns with spring classes on Jan 26.';

const parts = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const WEEKDAY: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
function campus(at: number) {
  const p = Object.fromEntries(parts.formatToParts(new Date(at)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, dow: WEEKDAY[p.weekday], minutes: Number(p.hour) * 60 + Number(p.minute) };
}

/** A route's scheduled hours on a campus date (null = no service). */
export function scheduledSpan(routeId: number, date: string, dow: number): Span | null {
  if (date >= BREAK[0] && date <= BREAK[1]) return null;
  const special = SPECIAL[date];
  if (special && routeId in special) return special[routeId];
  return ROUTE_INFO[routeId]?.weekdays[dow as 1] ?? null;
}

const clock = (m: number) => {
  const hh = Math.floor(m / 60) % 24;
  const mm = m % 60;
  return `${((hh + 11) % 12) + 1}${mm ? `:${String(mm).padStart(2, '0')}` : ''} ${hh < 12 ? 'AM' : 'PM'}`;
};
export const spanText = (s: Span | null) => (s ? `${clock(s[0])} – ${clock(s[1])}` : 'No service');

/** Scheduled right now? Else when it next runs (two weeks ahead, then "after break"). */
export function routeSchedule(routeId: number, at = Date.now()): { running: boolean; today: Span | null; text: string } {
  const now = campus(at);
  const today = scheduledSpan(routeId, now.date, now.dow);
  if (today && now.minutes >= today[0] && now.minutes < today[1]) return { running: true, today, text: `Until ${clock(today[1])}` };
  if (today && now.minutes < today[0]) return { running: false, today, text: `Starts ${clock(today[0])} today` };
  for (let d = 1; d <= 14; d++) {
    const n = campus(at + d * 86_400_000);
    const s = scheduledSpan(routeId, n.date, n.dow);
    if (s) return { running: false, today, text: `Next: ${d === 1 ? 'tomorrow' : new Date(`${n.date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} ${clock(s[0])}` };
  }
  return { running: false, today, text: 'Back with spring classes, Jan 26' };
}

/** The usual week for the schedule table. */
export function weekRows(routeId: number) {
  const w = ROUTE_INFO[routeId]?.weekdays ?? {};
  const mt = w[1];
  const fr = w[5];
  const same = mt && fr && mt[0] === fr[0] && mt[1] === fr[1];
  return same ? [{ days: 'Mon – Fri', text: spanText(mt) }] : [{ days: 'Mon – Thu', text: spanText(mt ?? null) }, { days: 'Fri', text: spanText(fr ?? null) }];
}

// ---------------------------------------------------------------- Info and links

export const PRICING = {
  shuttle: { price: '$0', text: 'Free. The campus shuttles are open to students, faculty, staff and visitors.' },
  onDemand: { price: '$0', text: 'Rhody On-Demand evening rides are booked in the TransLoc app with your URI account.' },
  ripta: { price: '$0', text: 'Since Oct 1, 2026, URI students, faculty and staff ride every RIPTA bus in Rhode Island free with their URI ID (U-Pass).' },
  charter: { price: '$140/hr', text: 'Shuttle for a special event: 4-hour minimum, requested 14 business days ahead.' },
  sources: [
    { label: 'URI Maps & Directions: “Free campus shuttles…”', url: 'https://web.uri.edu/visit/maps-and-directions/' },
    { label: 'URI Shuttle Service', url: 'https://web.uri.edu/transportation/shuttle/' },
    { label: 'URI News: RIPTA U-Pass (Sept. 30, 2026)', url: 'https://www.uri.edu/news/2026/09/new-ripta-u-pass-benefit-provides-free-bus-access-for-students-faculty-and-staff/' },
  ],
};

export const ON_DEMAND = {
  hours: 'Mon – Fri 5:30 PM – 1 AM · Sat – Sun 6 PM – 1 AM (finals week Dec 15–22: weekdays from 4:30 PM)',
  area: 'Curb to curb on the Kingston campus, the Emporium, and to and from the Kingston train station. Book by 12:45 AM.',
  steps: [
    'Download the TransLoc app',
    'Settings → Login → “Login with University Account”',
    'Choose University of Rhode Island and sign in with your URI account',
    'Pick a username, then tap “OnDemand” to book a ride',
  ],
  noShow: 'Riders who don’t show up for a booked ride can be suspended from On-Demand.',
};

export const LINKS = [
  { id: 'app', label: 'Get the TransLoc app', sub: 'Live tracking and On-Demand sign-up', icon: 'cellphone-arrow-down', url: 'https://transloc.com/app/' },
  { id: 'tracker', label: 'TransLoc live tracker', sub: 'uri.transloc.com', icon: 'map-marker-radius', url: 'https://uri.transloc.com/' },
  { id: 'howto', label: 'On-Demand sign-up guide (PDF)', sub: 'Step by step, from URI', icon: 'file-document-outline', url: 'https://web.uri.edu/wp-content/uploads/sites/834/TransLoc-OnDemand-Instructions-2021.pdf' },
  { id: 'shuttle', label: 'URI Shuttle Service page', sub: 'Official hours and updates', icon: 'bus', url: 'https://web.uri.edu/transportation/shuttle/' },
  { id: 'event', label: 'Request a shuttle for an event', sub: '$140/hr · 14 business days ahead', icon: 'calendar-star', url: 'https://docs.google.com/forms/d/e/1FAIpQLScIHBZofDd0eZ5TWDFjvJ4sAf2oF6B43e6tfHFrtHReSzGWIA/viewform' },
  { id: 'feedback', label: 'Shuttle feedback', sub: 'Suggestions to Transportation', icon: 'message-text-outline', url: 'https://web.uri.edu/transportation/feedback/' },
  { id: 'ripta', label: 'RIPTA U-Pass', sub: 'Free buses statewide with your URI ID', icon: 'bus-side', url: 'https://www.ripta.com/Students' },
] as const;

export const FACTS = [
  'All shuttles are ADA accessible.',
  'Weekdays only while classes are in session: no weekends, breaks, or major holidays.',
  'Narragansett Bay Campus: Tuesdays and Thursdays, leaves the Memorial Union bus circle at 2:30 PM; returns from the Bay Campus at 6:15 PM.',
  'Late at night (weekdays 1 – 7:30 AM, weekends 1 AM – sunrise), SafeRide gets you anywhere on campus for health or safety reasons: 401-874-SAFE.',
];

export const SOURCES = [
  { label: 'URI Shuttle Service (updated Nov 30, 2026)', url: 'https://web.uri.edu/transportation/shuttle/' },
  { label: 'Rhody On-Demand', url: 'https://web.uri.edu/transportation/rhodysaferides/' },
  { label: 'URI Maps & Directions (free shuttles)', url: 'https://web.uri.edu/visit/maps-and-directions/' },
  { label: 'URI News: RIPTA U-Pass', url: 'https://www.uri.edu/news/2026/09/new-ripta-u-pass-benefit-provides-free-bus-access-for-students-faculty-and-staff/' },
  { label: 'Routes, stops and live buses: TransLoc / Ride Systems (uri.transloc.com)', url: 'https://uri.transloc.com/' },
];
