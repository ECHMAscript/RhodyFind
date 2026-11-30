import type { IconName } from './locations';
import DATA from './campusLife.json';

/**
 * URI's student organizations and their upcoming events, from URInvolved
 * (uri.campuslabs.com), the university's student-organization portal.
 * Refresh with `npm run build:campus-life` (scripts/build-campus-life.mjs).
 */
export type Club = {
  /** URInvolved's id for the club (its page is /engage/organization/<id>). */
  id: string;
  name: string;
  /** e.g. "Student Senate recognized". */
  status?: string;
  summary: string;
  categories: string[];
  url: string;
};

export type ClubEvent = {
  id: string;
  name: string;
  /** ISO times (UTC). */
  start: string;
  end: string;
  location: string;
  /** The place on the RhodyFind map, when the location is one. */
  place?: string;
  club: string;
  clubId?: string;
  theme?: string;
  /** "Free Food", "Free Stuff". */
  perks: string[];
  summary: string;
  url: string;
};

export const CLUBS = DATA.clubs as Club[];
export const EVENTS = DATA.events as ClubEvent[];
/** When the data was fetched from URInvolved. */
export const FETCHED = new Date(DATA.fetched);
export const CLUB_BY_ID: Record<string, Club> = Object.fromEntries(CLUBS.map((c) => [c.id, c]));

/** Colors and icons for club categories, in the Rhody palette's company. */
export const CLUB_CATEGORIES: Record<string, { color: string; tint: string; icon: IconName }> = {
  'Social & Recreation': { color: '#2F6FD6', tint: '#E6EFFC', icon: 'party-popper' },
  Academic: { color: '#0B2D5C', tint: '#E3E9F2', icon: 'school' },
  Service: { color: '#1E8F55', tint: '#E3F4EA', icon: 'hand-heart' },
  Multicultural: { color: '#E2703A', tint: '#FCEDE4', icon: 'earth' },
  'Faith & Spirituality': { color: '#7B4FC4', tint: '#EFE8FA', icon: 'hands-pray' },
  'Media & Arts': { color: '#C2185B', tint: '#FBE6EE', icon: 'palette' },
  'Club Sports': { color: '#0F8F7E', tint: '#E0F3F0', icon: 'run' },
  'Greek Life': { color: '#C69214', tint: '#FAF1DD', icon: 'pillar' },
  Governance: { color: '#5B6573', tint: '#ECEEF1', icon: 'gavel' },
  Business: { color: '#8A5A00', tint: '#F6EEDC', icon: 'briefcase' },
};
export const OTHER_CATEGORY = { color: '#5B6573', tint: '#ECEEF1', icon: 'account-group' as IconName };
export const categoryMeta = (c?: string) => (c && CLUB_CATEGORIES[c]) || OTHER_CATEGORY;

/** Event themes, as filter chips. */
export const EVENT_THEMES: Record<string, { color: string; icon: IconName }> = {
  Social: { color: '#2F6FD6', icon: 'party-popper' },
  Cultural: { color: '#E2703A', icon: 'earth' },
  Arts: { color: '#C2185B', icon: 'palette' },
  Service: { color: '#1E8F55', icon: 'hand-heart' },
  Learning: { color: '#0B2D5C', icon: 'book-open-variant' },
  Spirituality: { color: '#7B4FC4', icon: 'hands-pray' },
  Athletics: { color: '#0F8F7E', icon: 'basketball' },
  Fundraiser: { color: '#C69214', icon: 'charity' },
};
export const themeMeta = (t?: string) => (t && EVENT_THEMES[t]) || { color: '#5B6573', icon: 'calendar-star' as IconName };

/** Events that haven't ended yet, soonest first. */
export const upcomingEvents = (now = Date.now()) => EVENTS.filter((e) => Date.parse(e.end) > now).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));

/** A club's upcoming events. */
export const clubEvents = (clubId: string, now = Date.now()) => upcomingEvents(now).filter((e) => e.clubId === clubId);

/** Up to three letters for a club's badge: "African Student Organization" -> "ASO". */
export function monogram(name: string): string {
  const words = name
    .replace(/[^A-Za-z0-9& ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !/^(of|the|and|for|at|in|a|an|&|uri|club)$/i.test(w));
  if (!words.length) return name.slice(0, 2).toUpperCase();
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words
    .slice(0, 3)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

// Dates and times on campus (Kingston, RI), whatever the viewer's time zone.
const TZ = 'America/New_York';
const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: TZ, ...opts });
const dayKeyFmt = fmt({ year: 'numeric', month: '2-digit', day: '2-digit' });
const timeFmt = fmt({ hour: 'numeric', minute: '2-digit' });
const weekdayFmt = fmt({ weekday: 'short' });
const monthFmt = fmt({ month: 'short' });
const dayNumFmt = fmt({ day: 'numeric' });
const longDayFmt = fmt({ weekday: 'long', month: 'long', day: 'numeric' });

/** A sortable key for the campus calendar day of a time, e.g. "11/30/2026". */
export const dayKey = (iso: string | Date) => dayKeyFmt.format(new Date(iso));
export const timeOf = (iso: string) => timeFmt.format(new Date(iso)).replace(':00', '').replace(' ', ' ');
const shortDateFmt = fmt({ month: 'short', day: 'numeric' });
export const shortDate = (iso: string) => shortDateFmt.format(new Date(iso));
/** "12 PM – 5 PM", or "Dec 1 – Dec 5" for an event that runs over several days. */
export const timeRange = (e: ClubEvent) =>
  dayKey(e.start) === dayKey(e.end) ? `${timeOf(e.start)} – ${timeOf(e.end)}` : `${shortDate(e.start)} – ${shortDate(e.end)}`;
export const dateParts = (iso: string) => {
  const d = new Date(iso);
  return { weekday: weekdayFmt.format(d), month: monthFmt.format(d).toUpperCase(), day: dayNumFmt.format(d) };
};
/** "Today", "Tomorrow" or "Monday, December 1". */
export function dayLabel(iso: string, now = Date.now()): string {
  const k = dayKey(iso);
  if (k === dayKey(new Date(now))) return 'Today';
  if (k === dayKey(new Date(now + 86_400_000))) return 'Tomorrow';
  return longDayFmt.format(new Date(iso));
}
/** Already under way: started before today and still going (a drive running for weeks). */
export const isOngoing = (e: ClubEvent, now = Date.now()) => dayKey(e.start) !== dayKey(new Date(now)) && Date.parse(e.start) < now;

/** Whether an event starts within the next `days` days. */
export const withinDays = (e: ClubEvent, days: number, now = Date.now()) => Date.parse(e.start) - now < days * 86_400_000;
