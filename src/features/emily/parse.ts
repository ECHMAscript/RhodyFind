// Reads the shape of a question into a frame: when ("after 9", "tonight",
// "this weekend"), how places relate ("near", "in"), and what kind of answer
// is wanted ("cheapest", "how much", "events", "free food"). One pass over
// the words: O(n).
import { campusNow } from '@/data/healthServices';

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** A moment on campus: weekday (0 = Sunday), minutes after midnight, and a label. */
export type Moment = { day: number; minute: number; label: string; now: boolean };
/** A span of time, in ms, for events. */
export type Window = { from: number; to: number; label: string };

export type Frame = {
  near: boolean;
  inside: boolean;
  /** "Is it open...", "what's open...". */
  open: boolean;
  /** The moment an opening question is about (now unless they said). */
  moment: Moment;
  /** Whether they named a time ("after 9", "tonight"). */
  timed: boolean;
  /** The days an events question is about. */
  window: Window;
  events: boolean;
  freeFood: boolean;
  price: boolean;
  cheapest: boolean;
  closest: boolean;
};

const has = (words: string[], ...w: string[]) => w.some((x) => words.includes(x));
const hasPhrase = (text: string, ...p: string[]) => p.some((x) => ` ${text} `.includes(` ${x} `));

export const fmtMinute = (m: number) => {
  const mm = ((m % 1440) + 1440) % 1440;
  const hh = Math.floor(mm / 60);
  const min = mm % 60;
  if (mm === 0) return 'midnight';
  if (mm === 720) return 'noon';
  return `${((hh + 11) % 12) + 1}${min ? `:${String(min).padStart(2, '0')}` : ''} ${hh < 12 ? 'AM' : 'PM'}`;
};

/** The frame of a message. `raw` keeps "9:30pm" intact; `words` are the fixed words. */
export function parseFrame(raw: string, words: string[], now: number): Frame {
  const text = words.join(' ');
  const c = campusNow(now);
  const today = SHORT_DAYS.indexOf(c.weekday);
  const startOfToday = now - c.minutes * 60_000;

  // Which day.
  let dayOffset = 0;
  let dayLabel = '';
  if (has(words, 'tomorrow', 'tmrw', 'tmr')) {
    dayOffset = 1;
    dayLabel = 'tomorrow';
  } else {
    const named = DAYS.findIndex((d) => words.includes(d) || words.includes(d.slice(0, 3)));
    if (named >= 0) {
      dayOffset = (named - today + 7) % 7;
      dayLabel = dayOffset === 0 ? 'today' : DAYS[named][0].toUpperCase() + DAYS[named].slice(1);
    }
  }

  // Which time: "at 9", "after 9:30 pm", "by 10am", or words like "tonight".
  let minute: number | undefined;
  const t = raw
    .toLowerCase()
    .match(/\b(?:at|after|by|around|past|until|till|before|for)\s+(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?(?![\d:])/);
  if (t) {
    let hh = Number(t[1]) % 24;
    const mm = Number(t[2] ?? 0);
    const ampm = t[3]?.[0];
    if (ampm === 'p' && hh < 12) hh += 12;
    else if (ampm === 'a' && hh === 12) hh = 0;
    else if (!ampm && hh >= 1 && hh <= 11) {
      // No am/pm: the next time that hour comes round ("after 9" in the afternoon is 9 PM).
      const am = hh * 60 + mm;
      hh = dayOffset === 0 && am <= c.minutes ? hh + 12 : hh <= 6 ? hh + 12 : hh;
    }
    minute = hh * 60 + mm;
  } else if (hasPhrase(text, 'late night', 'midnight', 'late')) minute = 23 * 60 + 30;
  else if (has(words, 'tonight')) minute = Math.max(c.minutes, 21 * 60);
  else if (has(words, 'morning')) minute = 9 * 60;
  else if (has(words, 'afternoon')) minute = 15 * 60;
  else if (has(words, 'evening')) minute = 19 * 60;
  const timed = minute !== undefined || dayOffset > 0;
  const atMinute = minute ?? (dayOffset ? 12 * 60 : c.minutes);
  const isNow = !timed;
  const moment: Moment = {
    day: (today + dayOffset) % 7,
    minute: atMinute,
    now: isNow,
    label: isNow ? 'right now' : `${dayLabel && dayLabel !== 'today' ? `${dayLabel} ` : ''}at ${fmtMinute(atMinute)}`,
  };

  // Which days, for events.
  const day = 86_400_000;
  let window: Window = { from: now, to: now + 14 * day, label: 'in the next two weeks' };
  if (hasPhrase(text, 'this weekend', 'weekend')) {
    const toSat = (6 - today + 7) % 7;
    const from = Math.max(now, startOfToday + toSat * day);
    window = { from, to: startOfToday + (toSat + 2) * day, label: 'this weekend' };
  } else if (hasPhrase(text, 'this week', 'week')) window = { from: now, to: now + 7 * day, label: 'this week' };
  else if (has(words, 'today', 'tonight'))
    window = { from: now, to: startOfToday + day, label: has(words, 'tonight') ? 'tonight' : 'today' };
  else if (dayOffset > 0) window = { from: startOfToday + dayOffset * day, to: startOfToday + (dayOffset + 1) * day, label: dayLabel };

  return {
    near: hasPhrase(
      text,
      'near',
      'nearby',
      'close to',
      'closest to',
      'nearest to',
      'by',
      'around',
      'next to',
      'beside',
      'walking distance',
    ),
    inside: hasPhrase(text, 'in', 'inside', 'within', 'at'),
    open: has(words, 'open', 'opens', 'close', 'closes', 'closing', 'closed', 'hours'),
    moment,
    timed,
    window,
    events:
      has(words, 'event', 'events', 'happening', 'meeting', 'meetings', 'meetup', 'activities', 'activity', 'party', 'parties') ||
      hasPhrase(text, 'going on', 'things to do', 'to do'),
    freeFood: hasPhrase(text, 'free food', 'free pizza', 'free snacks', 'free lunch', 'free dinner'),
    price:
      has(words, 'price', 'prices', 'cost', 'costs', 'cheap', 'cheapest', 'expensive', 'priciest', 'dollars', 'budget') ||
      hasPhrase(text, 'how much'),
    cheapest: has(words, 'cheap', 'cheapest', 'budget', 'affordable', 'inexpensive'),
    closest: has(words, 'closest', 'nearest', 'nearby') || hasPhrase(text, 'near me', 'close by', 'around me', 'around here'),
  };
}

export const dayName = (ms: number) => campusNow(ms).weekday;
