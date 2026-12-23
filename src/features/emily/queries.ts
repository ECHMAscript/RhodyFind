// Emily's answers that come from walking the knowledge graph or searching
// the index. Each touches only the nodes and postings the question is about.
import type { CampusLocation, Category } from '@/data/locations';
import type { ClubEvent } from '@/data/campusLife';
import { haversineMeters } from '@/lib/geo';
import { HS } from '@/data/healthServices';
import { searchTerms } from './bm25';
import type { Topic } from './context';
import { FOODS, HOURS, knowledge, openAt, type Feature, type Passage } from './knowledge';
import { fmtMinute, type Frame } from './parse';
import { STOP } from './text';
import type { EmilyAction, EmilyReply } from './types';

const id = (node: string) => node.slice(node.indexOf(':') + 1);
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const meters = (m: number) => (m < 950 ? `${Math.round(m / 10) * 10} m` : `${(m / 1609).toFixed(1)} mi`);

const FEATURE_CATEGORY: Partial<Record<Feature, Category>> = { bathroom: 'restroom', printer: 'printing' };

export type FindAsk = {
  foods: string[];
  kind?: Category;
  feature?: Feature;
  /** Sort by distance from this place. */
  anchor?: string;
  /** Only places in (or the same as) this place. */
  inside?: string;
  frame: Frame;
};

/** Places that match: graph lookups, intersected, then filtered by hours and sorted by distance. */
export function findPlaces(ask: FindAsk) {
  const k = knowledge();
  const g = k.graph;
  const sets: Set<string>[] = [];
  if (ask.foods.length) sets.push(new Set(ask.foods.flatMap((f) => g.into(`food:${f}`, 'serves')).map(id)));
  const featureCat = ask.feature && FEATURE_CATEGORY[ask.feature];
  const kind = featureCat ?? ask.kind;
  if (kind && !(ask.foods.length && kind === 'dining')) sets.push(new Set(g.into(`cat:${kind}`, 'is').map(id)));
  if (ask.feature && !featureCat) sets.push(new Set(g.into(`feature:${ask.feature}`, 'has').map(id)));
  if (!sets.length && ask.frame.open) sets.push(new Set(Object.keys(HOURS)));
  if (!sets.length) return { open: [], closed: [], unknown: [], all: [] as CampusLocation[] };
  let ids = [...sets[0]].filter((p) => sets.every((s) => s.has(p)));

  if (ask.inside) {
    const inside = ask.inside;
    ids = ids.filter((p) => p === inside || g.out(`place:${p}`, 'in').includes(`place:${inside}`));
  }
  let places = ids.map((p) => k.placeById.get(p)).filter((p): p is CampusLocation => !!p);
  if (ask.anchor) {
    const a = k.placeById.get(ask.anchor)!;
    places = places
      .map((p) => ({ p, d: haversineMeters(a, p) }))
      .sort((x, y) => x.d - y.d)
      .map((x) => x.p);
  }
  const open: { place: CampusLocation; until?: number }[] = [];
  const closed: CampusLocation[] = [];
  const unknown: CampusLocation[] = [];
  for (const p of places) {
    const o = openAt(p.building ?? p.id, ask.frame.moment.day, ask.frame.moment.minute);
    if (!o) unknown.push(p);
    else if (o.open) open.push({ place: p, until: o.until });
    else closed.push(p);
  }
  return { open, closed, unknown, all: places };
}

export function findReply(ask: FindAsk, what: string): EmilyReply {
  const { reply, shown } = findAnswer(ask, what);
  return { ...reply, about: { places: shown.map((p) => p.id), find: { ask, what } } };
}

/** The answer, and the places it shows, in order. */
function findAnswer(ask: FindAsk, what: string): { reply: EmilyReply; shown: CampusLocation[] } {
  const k = knowledge();
  const r = findPlaces(ask);
  const anchor = ask.anchor ? k.placeById.get(ask.anchor) : undefined;
  const where = anchor ? ` near ${anchor.name}` : ask.inside ? ` in ${k.placeById.get(ask.inside)?.name}` : '';
  const dist = (p: CampusLocation) =>
    anchor && p.id !== anchor.id && p.building !== anchor.id ? ` (about ${meters(haversineMeters(anchor, p))})` : '';
  const label = (p: CampusLocation) => p.name.replace(/^(Restrooms|Printing) · /, '');
  const routes = (ps: CampusLocation[]): EmilyAction[] => ps.slice(0, 3).map((p) => ({ kind: 'route', placeId: p.id, label: label(p) }));

  if (!r.all.length)
    return {
      reply: {
        text: `I don’t know of ${what}${where}.${ask.inside ? ' I can look a bit further out.' : ''}`,
        actions: ask.inside
          ? [{ kind: 'ask', text: `${what} near ${k.placeById.get(ask.inside)?.name}`, label: 'Look nearby' }]
          : undefined,
      },
      shown: [],
    };

  if (ask.frame.open) {
    const when = ask.frame.moment.label;
    const lines = r.open
      .slice(0, 4)
      .map((o) => `• ${label(o.place)}${o.until !== undefined ? `, until ${fmtMinute(o.until)}` : ''}${dist(o.place)}`);
    const unknownNote = r.unknown.length
      ? ` I don’t have hours for ${r.unknown.length === 1 ? label(r.unknown[0]) : `${r.unknown.length} other places`}, so check before you go.`
      : '';
    if (!r.open.length)
      return {
        shown: r.unknown.slice(0, 3),
        reply: {
          text: `I don’t know of ${what}${where} open ${when}.${r.closed.length ? ` ${list(r.closed.slice(0, 3).map(label))} ${r.closed.length === 1 ? 'is' : 'are'} closed then.` : ''}${unknownNote}`,
          actions: routes(r.unknown),
        },
      };
    const What = `${what[0].toUpperCase()}${what.slice(1)}`;
    return {
      shown: r.open.slice(0, 4).map((o) => o.place),
      reply: {
        text: `${What} open ${when}${where}:\n${lines.join('\n')}${unknownNote ? `\n${unknownNote.trim()}` : ''}`,
        actions: routes(r.open.map((o) => o.place)),
      },
    };
  }

  const top = r.all.slice(0, 4);
  const lines = top.map((p) => `• ${label(p)}${dist(p)}`);
  const more = r.all.length > top.length ? `\n…and ${r.all.length - top.length} more.` : '';
  const actions: EmilyAction[] = anchor
    ? routes(top)
    : [{ kind: 'nearest', ids: r.all.map((p) => p.id), label: 'Closest to me' }, ...routes(top)];
  return { reply: { text: `${what[0].toUpperCase()}${what.slice(1)}${where}:\n${lines.join('\n')}${more}`, actions }, shown: top };
}

// ------------------------------------------------------------------ Events

// Made once: building a date formatter is slow (about 0.1 ms each).
const DAY_FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric' });
const TIME_FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
export const eventTime = (e: ClubEvent) => {
  const d = new Date(e.start);
  const day = DAY_FMT.format(d);
  const time = TIME_FMT.format(d).replace(':00', '');
  return `${day}, ${time}`;
};

/** Events by place, club and free food (graph edges), within a time window (binary search on start). */
export function findEvents(ask: { place?: string; club?: string; freeFood: boolean; frame: Frame }): ClubEvent[] {
  const k = knowledge();
  const g = k.graph;
  const { from, to } = ask.frame.window;
  let pool: ClubEvent[];
  const byIds = (nodes: string[]) => nodes.map((n) => g.node<{ event: ClubEvent }>(n)!.props.event);
  if (ask.place) {
    // Events at the place, or at places inside it.
    const inside = g.into(`place:${ask.place}`, 'in');
    pool = byIds([ask.place, ...inside.map(id)].flatMap((p) => g.into(`place:${p}`, 'at')));
  } else if (ask.club) pool = byIds(g.into(`club:${ask.club}`, 'by'));
  else if (ask.freeFood) pool = byIds(g.into('perk:free-food', 'offers'));
  else {
    // Sorted by start: binary search for the first event in the window, then read on. O(log E + k).
    const ev = k.events;
    let lo = 0;
    let hi = ev.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (Date.parse(ev[mid].start) < from) lo = mid + 1;
      else hi = mid;
    }
    pool = [];
    for (let i = lo; i < ev.length && Date.parse(ev[i].start) < to; i++) pool.push(ev[i]);
  }
  const free = ask.freeFood ? new Set(g.into('perk:free-food', 'offers').map(id)) : undefined;
  return pool
    .filter((e) => Date.parse(e.end) > from && Date.parse(e.start) < to)
    .filter((e) => !free || free.has(e.id))
    .filter((e) => !ask.club || e.clubId === ask.club)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}

export function eventsReply(ask: { place?: string; club?: string; freeFood: boolean; frame: Frame }): EmilyReply {
  const k = knowledge();
  const found = findEvents(ask);
  const at = ask.place ? ` at ${k.placeById.get(ask.place)?.name}` : '';
  const by = ask.club ? ` from ${k.graph.node(`club:${ask.club}`)?.name}` : '';
  const kind = ask.freeFood ? 'Events with free food' : 'Events';
  const when = ask.frame.window.label;
  const actions: EmilyAction[] = [{ kind: 'open', href: '/clubs', label: 'All events' }];
  const about = { events: { ids: found.slice(0, 4).map((e) => e.id), place: ask.place, club: ask.club, freeFood: ask.freeFood } };
  if (!found.length)
    return {
      about,
      text: `I don’t see any ${kind.toLowerCase()}${at}${by} ${when}. My event list comes from URInvolved, so the Clubs & Events page has the latest.`,
      actions,
    };
  const lines = found.slice(0, 4).map((e) => `• ${eventTime(e)}: ${e.name}${ask.place ? '' : ` (${e.location})`}`);
  const more = found.length > 4 ? `\n…and ${found.length - 4} more.` : '';
  return { text: `${kind}${at}${by} ${when}:\n${lines.join('\n')}${more}`, actions, about };
}

export function clubReply(clubId: string, frame: Frame): EmilyReply {
  const k = knowledge();
  const club = k.graph.node<{ club: { name: string; summary: string } }>(`club:${clubId}`)!.props.club;
  const next = findEvents({
    club: clubId,
    freeFood: false,
    frame: { ...frame, window: { from: frame.window.from, to: frame.window.from + 60 * 86_400_000, label: '' } },
  })[0];
  return {
    text: `${club.name}: ${club.summary}${next ? `\nNext event: ${next.name}, ${eventTime(next)}.` : ''}`,
    actions: [{ kind: 'open', href: `/clubs?tab=clubs&club=${clubId}`, label: 'See the club' }],
    about: { clubId },
  };
}

// ------------------------------------------------------------------ Prices

const PRICE_WORDS = new Set([
  'price',
  'prices',
  'cost',
  'costs',
  'cheap',
  'cheapest',
  'expensive',
  'priciest',
  'dollar',
  'dollars',
  'budget',
  'affordable',
  'much',
  'menu',
  'order',
  'buy',
  'get',
  'eat',
]);

/** Menu items matching the words (search restricted to items, and to a place if named). */
export function priceReply(words: string[], ask: { place?: string; foods: string[]; frame: Frame }): EmilyReply | undefined {
  const k = knowledge();
  const placeWords = new Set(ask.place ? searchTerms(k.placeById.get(ask.place)?.name ?? '') : []);
  const foodWords = ask.foods.flatMap((f) => FOODS[f].words.flatMap((w) => searchTerms(w)));
  const terms = [
    ...searchTerms(words.filter((w) => !PRICE_WORDS.has(w) && !STOP.has(w)).join(' ')).filter((t) => !placeWords.has(t)),
    ...foodWords,
  ];
  if (!terms.length && !ask.place) return undefined;
  const hits = terms.length
    ? k.index.search(terms, 25, (d: Passage) => d.kind === 'item' && (!ask.place || d.placeId === ask.place) && d.price !== undefined)
    : [];
  let picks = hits.filter((h) => h.score >= (hits[0]?.score ?? 0) * 0.6).map((h) => h.doc);
  if (!picks.length && ask.place) {
    // "How much is High 1?": its cheapest meals.
    picks = [...k.items.values()]
      .filter((i) => i.placeId === ask.place && i.price !== undefined && (i.kind === 'main' || i.kind === 'breakfast'))
      .map((i) => ({
        kind: 'item' as const,
        title: i.name,
        text: '',
        placeId: i.placeId,
        price: i.price,
        action: { kind: 'open' as const, href: `/menu/${i.placeId}`, label: 'Menu' },
      }));
  }
  if (!picks.length) return undefined;
  if (ask.frame.cheapest || !terms.length) picks = [...picks].sort((a, b) => (a.price ?? 0) - (b.price ?? 0));
  const shown = picks.slice(0, 3);
  const name = (d: Passage) => d.title.split(' · ')[0];
  const where = (d: Passage) => k.placeById.get(d.placeId!)?.name;
  const lines = shown.map((d) => `• ${name(d)} at ${where(d)}: $${d.price!.toFixed(2)}`);
  const lead = ask.frame.cheapest ? 'The cheapest I can find:' : 'From the menus I have:';
  const placesShown = [...new Set(shown.map((d) => d.placeId!))];
  return {
    about: { places: placesShown },
    text: `${lead}\n${lines.join('\n')}\nPrices are from the menu boards and can change.`,
    actions: placesShown.slice(0, 2).map((p) => ({ kind: 'open', href: `/menu/${p}`, label: `${k.placeById.get(p)?.name} menu` })),
  };
}

// ------------------------------------------------------------------ Open questions

// A short passage whole; a long one cut at a sentence end (not at "1." in a list).
const firstSentences = (s: string, n = 2) =>
  s.length <= 340 ? s : (s.match(/[^.!?]+(?<!\d)[.!?]+(\s|$)/g) ?? [s]).slice(0, n).join('').trim();

/** The best passage for an open question, if one fits well enough. */
export function searchReply(words: string[], only?: Passage['kind']): EmilyReply | undefined {
  const k = knowledge();
  const terms = searchTerms(words.join(' '));
  if (!terms.length) return undefined;
  const hits = k.index.search(terms, 3, only ? (d) => d.kind === only : undefined);
  const best = hits[0];
  // Enough of the question has to be there: a single common word isn't a match.
  const needed = terms.length >= 3 ? 2 : 1;
  if (!best || best.matched < needed || best.score < 2.2) return undefined;
  const d = best.doc;
  if (d.kind === 'item') {
    const where = k.placeById.get(d.placeId!)?.name;
    return {
      text: `${where} has ${d.title.split(' · ')[0]}${d.price !== undefined ? ` ($${d.price.toFixed(2)})` : ''}.${d.text && d.text !== d.title ? ` ${firstSentences(d.text, 1)}` : ''}`,
      actions: [d.action, { kind: 'route', placeId: d.placeId!, label: 'Directions' }],
      about: { placeId: d.placeId },
    };
  }
  const clubId = d.action.kind === 'open' ? /[?&]club=([^&]+)/.exec(d.action.href)?.[1] : undefined;
  const about: Topic =
    d.kind === 'health'
      ? { placeId: HS.placeId }
      : d.kind === 'shuttle'
        ? { page: 'shuttle' }
        : clubId
          ? { clubId }
          : { placeId: d.placeId };
  return { text: `${d.title}: ${firstSentences(d.text, 3)}`, actions: [d.action], about };
}
