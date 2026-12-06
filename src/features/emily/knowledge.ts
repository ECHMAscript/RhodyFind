// Everything Emily knows, built once from the app's own data the first time
// she's asked something:
//
//  - a knowledge graph of places, foods, features, events, clubs and menu items
//  - an Aho–Corasick matcher for every name and phrase she recognises
//  - a symmetric-delete index over her vocabulary, to fix typos
//  - a BM25 inverted index over the site's text, for open questions
//
// Building is O(total size of the data); after that each question only touches
// the parts it's about.
import { LOCATIONS, PLACES, type CampusLocation, type Category } from '@/data/locations';
import { PLACE_DETAILS } from '@/data/placeDetails';
import { CLUBS, EVENTS, type ClubEvent } from '@/data/campusLife';
import {
  BOOK_STEPS,
  BOOTH_NOTES,
  HS,
  IMMUNIZATIONS,
  INSURANCE,
  LAB_XRAY,
  NEW_STUDENT_NOTES,
  NEW_STUDENT_STEPS,
  PHARMACY,
} from '@/data/healthServices';
import { FACTS, PRICING } from '@/data/shuttle';
import { MENUS, type MenuItem, type MenuSection } from '@/data/menus';
import { PhraseMatcher, type PhraseMatch } from './ahoCorasick';
import { TypoIndex } from './typoIndex';
import { InvertedIndex } from './bm25';
import { KnowledgeGraph } from './graph';
import { STOP, stem, tokens } from './text';
import type { EmilyAction } from './types';

// ------------------------------------------------------------------ What the words mean

/** Words that don't tell places apart; dropped before names are matched. */
export const GENERIC = new Set(['the', 'of', 'and', 'for', 'hall', 'building', 'center', 'centre', 'j', 'l', 'u', 's', 'ri', 'a', 'an']);

// Everyday words that happen to be in a name; alone they don't pick a place.
const COMMON = new Set([
  'free',
  'fine',
  'arts',
  'social',
  'science',
  'sciences',
  'advanced',
  'market',
  'place',
  'coffee',
  'pizza',
  'hope',
  'union',
  'office',
  'post',
  'four',
  'seasons',
  'field',
  'house',
  'ice',
  'arena',
  'mart',
  'plains',
  'road',
  'lane',
  'paid',
  'customer',
  'life',
  'chemical',
  'forensic',
  'welcome',
  'memorial',
  'kingston',
  'rhody',
  'ram',
  'rams',
  'statue',
  'quad',
  'quadrangle',
  'health',
  'services',
  'fitness',
  'wellness',
  'aquatic',
  'administration',
  'engineering',
  'institute',
  'coastal',
  'library',
  'den',
  'high',
  'taste',
  'korea',
  'gymnasium',
  'auditorium',
  'lot',
  'stadium',
  'commons',
  'express',
  'pharmacy',
  'bru',
  '193',
  'dining',
  'coffeehouse',
  'robert',
  'center',
  'biotechnology',
]);

// Other names people use. (Ids from src/data/locations.ts.)
const ALIASES: Record<string, string[]> = {
  quad: ['quad', 'the quad', 'main quad'],
  'memorial-union': ['mu', 'memorial union', 'student union', 'union', 'the union', 'student center'],
  emporium: ['emporium', 'the emporium', 'emporium plaza'],
  'welcome-center': ['welcome center', 'visitor center', 'higgins'],
  'rhody-statue': ['rhody statue', 'ram statue', 'rhody the ram'],
  'engineering-quad': ['engineering quad'],
  'fascitelli-eng': ['engineering building', 'fascitelli engineering', 'fcae'],
  tyler: ['computer science building', 'cs building'],
  cbls: ['cbls', 'biotech', 'biotechnology'],
  beaupre: ['chemistry building', 'chem building', 'beaupre'],
  avedisian: ['college of pharmacy', 'pharmacy school'],
  'white-hall': ['nursing building', 'college of nursing'],
  ballentine: ['business school', 'college of business', 'business building'],
  'fine-arts': ['fine arts', 'fine arts center', 'fac'],
  carothers: ['carothers', 'main library', 'library', 'uri library'],
  'kingston-library': ['kingston free library', 'public library', 'kingston library'],
  'hope-commons': ['hope commons', 'hope', 'commons'],
  mainfare: ['mainfare', 'main fare'],
  // "Butterfield" alone could be the dining hall or the dorm: Emily asks which.
  butterfield: ['butterfield', 'butterfield dining'],
  'rams-den': ['rams den', 'ram den'],
  '193-coffee': ['193', '193 coffee', 'coffeehouse', '193 coffeehouse'],
  'dunkin-union': ['dunkin', 'dunkin donuts', 'dunks'],
  'bru-ri': ['bru', 'bru ri', 'bru coffee'],
  'kingston-pizza': ['kingston pizza'],
  'taste-of-korea': ['taste of korea'],
  'high-1': ['high 1', 'high one', 'high1'],
  'albies-place': ['albies', 'albie', 'albies place'],
  'health-services': ['health services', 'health center', 'potter building', 'potter', 'clinic', 'health clinic'],
  'anna-fascitelli': ['gym', 'the gym', 'fitness center', 'rec center', 'anna fascitelli', 'fitness and wellness'],
  'keaney-gym': ['keaney', 'keaney gym'],
  tootell: ['pool', 'tootell', 'aquatic center', 'swimming pool'],
  'boss-arena': ['ice rink', 'rink', 'boss arena', 'hockey rink'],
  'ryan-center': ['ryan center', 'ryan'],
  'meade-stadium': ['meade', 'football stadium', 'stadium'],
  cvs: ['cvs'],
  'post-office': ['post office', 'usps'],
  'four-seasons': ['four seasons'],
  'kingston-mart': ['kingston mart'],
  'masjid-al-huda': ['masjid', 'mosque', 'al huda'],
  carlotti: ['carlotti', 'enrollment services'],
  'green-hall': ['green hall', 'green'],
};

/** Foods and drinks, with the words for them. */
export const FOODS: Record<string, { name: string; words: string[] }> = {
  coffee: { name: 'Coffee', words: ['coffee', 'latte', 'espresso', 'cappuccino', 'iced coffee', 'cafe', 'caffeine', 'americano', 'mocha'] },
  tea: { name: 'Tea', words: ['tea', 'chai', 'matcha'] },
  boba: { name: 'Boba', words: ['boba', 'bubble tea', 'milk tea'] },
  pizza: { name: 'Pizza', words: ['pizza', 'slice', 'calzone'] },
  korean: { name: 'Korean food', words: ['korean', 'bibimbap', 'bulgogi', 'kimchi', 'tteokbokki', 'korean food'] },
  burgers: { name: 'Burgers', words: ['burger', 'burgers', 'cheeseburger', 'hamburger'] },
  subs: { name: 'Subs & sandwiches', words: ['sub', 'subs', 'sandwich', 'sandwiches', 'grinder', 'wrap', 'wraps', 'panini'] },
  breakfast: { name: 'Breakfast', words: ['breakfast', 'eggs', 'pancakes', 'omelet', 'omelette', 'brunch'] },
  dessert: { name: 'Dessert', words: ['dessert', 'gelato', 'ice cream', 'sweets', 'cake', 'cookies'] },
  wings: { name: 'Wings', words: ['wings', 'chicken wings'] },
  fries: { name: 'Fries', words: ['fries', 'french fries'] },
  salad: { name: 'Salad', words: ['salad', 'salads'] },
  donuts: { name: 'Donuts', words: ['donut', 'donuts', 'doughnut', 'doughnuts'] },
  meal: { name: 'A full meal', words: ['dining hall', 'buffet', 'all you can eat', 'meal plan'] },
};

// What places serve, from their names, subtitles and data. Menus add more below.
const SERVES: Record<string, string[]> = {
  'dunkin-union': ['coffee', 'donuts'],
  '193-coffee': ['coffee', 'tea'],
  'bru-ri': ['coffee'],
  'kingston-pizza': ['pizza'],
  'taste-of-korea': ['korean', 'boba'],
  'high-1': ['pizza', 'dessert'],
  'albies-place': ['burgers', 'subs', 'breakfast'],
  'hope-commons': ['meal'],
  mainfare: ['meal'],
  butterfield: ['meal'],
};

// Places inside others.
const INSIDE: Record<string, string> = {
  'rams-den': 'memorial-union',
  '193-coffee': 'memorial-union',
  'dunkin-union': 'memorial-union',
  'taste-of-korea': 'emporium',
  'albies-place': 'emporium',
  'high-1': 'emporium',
};

/** Minutes after midnight; a close past 24:00 runs into the next day. */
type Span = [open: number, close: number];
const h = (hh: number, mm = 0) => hh * 60 + mm;
// Opening hours by weekday (0 = Sunday), structured from the places' pages
// (src/data/placeDetails.ts, which cites each source). Places whose hours are
// unclear there are left out, and Emily says she doesn't know.
const week = (
  sun: Span | null,
  mon: Span | null,
  tue: Span | null,
  wed: Span | null,
  thu: Span | null,
  fri: Span | null,
  sat: Span | null,
) => [sun, mon, tue, wed, thu, fri, sat];
export const HOURS: Record<string, (Span | null)[]> = {
  'taste-of-korea': week([h(13), h(21)], [h(11), h(21)], [h(11), h(21)], [h(11), h(21)], [h(11), h(21)], [h(11), h(21)], [h(13), h(21)]),
  'high-1': week([h(11), h(24)], [h(11), h(24)], [h(11), h(24)], [h(11), h(24)], [h(11), h(24)], [h(11), h(26)], [h(11), h(26)]),
  'kingston-pizza': week(...(Array(7).fill([h(11), h(23)]) as [Span, Span, Span, Span, Span, Span, Span])),
  'emporium-paid-lot': week(...(Array(7).fill([0, h(24)]) as [Span, Span, Span, Span, Span, Span, Span])),
  // Health Services' academic-year clinic hours (src/data/healthServices.ts has the full calendar).
  'health-services': week([h(10), h(16)], [h(8), h(20)], [h(8), h(20)], [h(8), h(20)], [h(8), h(20)], [h(8), h(20)], [h(10), h(16)]),
};

/** Whether a place is open at a weekday and minute: true, false, or undefined (unknown). */
export function openAt(placeId: string, day: number, minute: number): { open: boolean; until?: number } | undefined {
  const spans = HOURS[placeId];
  if (!spans) return undefined;
  const today = spans[day];
  if (today && minute >= today[0] && minute < today[1]) return { open: true, until: today[1] };
  // Still open from last night (High 1 until 2 a.m.).
  const before = spans[(day + 6) % 7];
  if (before && before[1] > h(24) && minute < before[1] - h(24)) return { open: true, until: before[1] - h(24) };
  return { open: false };
}

export type Feature = 'bathroom' | 'elevator' | 'printer';
const FEATURE_WORDS: Record<Feature, string[]> = {
  bathroom: ['bathroom', 'bathrooms', 'restroom', 'restrooms', 'toilet', 'toilets', 'washroom', 'washrooms', 'loo', 'lavatory'],
  elevator: ['elevator', 'elevators', 'lift', 'wheelchair accessible', 'accessible'],
  printer: ['printer', 'printers', 'printing'],
};

export type Tag =
  { kind: 'place'; id: string } | { kind: 'food'; id: string } | { kind: 'feature'; id: Feature } | { kind: 'club'; id: string };

// ------------------------------------------------------------------ Search passages

export type Passage = {
  kind: 'place' | 'health' | 'shuttle' | 'club' | 'event' | 'item';
  title: string;
  text: string;
  action: EmilyAction;
  placeId?: string;
  price?: number;
};

export type Item = {
  id: string;
  name: string;
  placeId: string;
  price?: number;
  priceText?: string;
  desc?: string;
  kind: MenuSection['kind'];
};

const itemPrice = (item: MenuItem, section: MenuSection) => {
  const opts = item.options ?? section.options ?? [];
  if (!opts.length) return {};
  const min = Math.min(...opts.map((o) => o.price));
  const priceText = opts.length === 1 ? `$${opts[0].price.toFixed(2)}` : opts.map((o) => `${o.label} $${o.price.toFixed(2)}`).join(', ');
  return { price: min, priceText };
};

// ------------------------------------------------------------------ Building it

export type Knowledge = {
  graph: KnowledgeGraph;
  matcher: PhraseMatcher<Tag>;
  typos: TypoIndex;
  index: InvertedIndex<Passage>;
  vocab: Set<string>;
  /** Upcoming events, sorted by start, for time-window queries. */
  events: ClubEvent[];
  items: Map<string, Item>;
  placeById: Map<string, CampusLocation>;
  buildMs: number;
};

const nameWords = (s: string) => tokens(s).filter((w) => !GENERIC.has(w));

function build(): Knowledge {
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const graph = new KnowledgeGraph();
  const matcher = new PhraseMatcher<Tag>();
  const index = new InvertedIndex<Passage>();
  const vocab = new Set<string>();
  const placeById = new Map(LOCATIONS.map((l) => [l.id, l]));
  const items = new Map<string, Item>();
  const phrase = (text: string, tag: Tag) => {
    const words = nameWords(text);
    words.forEach((w) => vocab.add(w));
    matcher.add(words, tag);
  };

  // Places, with their category, what they serve, what's inside what.
  for (const l of LOCATIONS) {
    graph.addNode(`place:${l.id}`, 'place', l.name, { location: l });
    graph.addNode(`cat:${l.category}`, 'category', l.category);
    graph.addEdge(`place:${l.id}`, 'is', `cat:${l.category}`);
    if (l.building) graph.addEdge(`place:${l.id}`, 'in', `place:${l.building}`);
  }
  for (const [id, parent] of Object.entries(INSIDE)) graph.addEdge(`place:${id}`, 'in', `place:${parent}`);
  for (const [id, foods] of Object.entries(SERVES)) for (const f of foods) graph.addEdge(`place:${id}`, 'serves', `food:${f}`);
  for (const [id, food] of Object.entries(FOODS)) {
    graph.addNode(`food:${id}`, 'food', food.name);
    for (const w of food.words) phrase(w, { kind: 'food', id });
  }

  // Features: bathrooms, elevators, printers.
  for (const f of ['bathroom', 'elevator', 'printer'] as Feature[]) {
    graph.addNode(`feature:${f}`, 'feature', f);
    for (const w of FEATURE_WORDS[f]) phrase(w, { kind: 'feature', id: f });
  }
  for (const l of LOCATIONS) {
    if (l.category === 'restroom' && l.building) graph.addEdge(`place:${l.building}`, 'has', 'feature:bathroom');
    if (l.category === 'printing' && l.building) graph.addEdge(`place:${l.building}`, 'has', 'feature:printer');
  }
  for (const [id, d] of Object.entries(PLACE_DETAILS)) {
    if (d.bathrooms) graph.addEdge(`place:${id}`, 'has', 'feature:bathroom');
    if (d.accessibility && /elevator/i.test(d.accessibility) && !/no elevator|elevator: no/i.test(d.accessibility))
      graph.addEdge(`place:${id}`, 'has', 'feature:elevator');
  }

  // Place names: full names, other names, and a single telling word
  // ("carothers"); a word two places share ("fascitelli") matches both.
  const fullNames = new Set<string>();
  for (const p of PLACES) {
    phrase(p.name, { kind: 'place', id: p.id });
    fullNames.add(nameWords(p.name).join(' '));
    for (const a of ALIASES[p.id] ?? []) {
      phrase(a, { kind: 'place', id: p.id });
      fullNames.add(nameWords(a).join(' '));
    }
  }
  // A word that is itself a name ("emporium") stays that place's alone.
  for (const p of PLACES)
    for (const w of nameWords(p.name))
      if (!COMMON.has(w) && w.length >= 4 && !STOP.has(w) && !fullNames.has(w)) matcher.add([w], { kind: 'place', id: p.id });

  // Menus: each item is a node, at its restaurant; words in it link the restaurant to foods.
  const foodOfWord = new Map<string, string>();
  for (const [id, f] of Object.entries(FOODS)) for (const w of f.words) if (!w.includes(' ')) foodOfWord.set(w, id);
  for (const menu of Object.values(MENUS)) {
    let n = 0;
    for (const section of menu.sections) {
      for (const item of section.items) {
        const id = `item:${menu.placeId}#${n++}`;
        const it: Item = { id, name: item.name, placeId: menu.placeId, desc: item.desc, kind: section.kind, ...itemPrice(item, section) };
        items.set(id, it);
        graph.addNode(id, 'item', item.name, it);
        graph.addEdge(id, 'at', `place:${menu.placeId}`);
        for (const w of tokens(`${item.name} ${section.title}`)) {
          const f = foodOfWord.get(w);
          if (f) graph.addEdge(`place:${menu.placeId}`, 'serves', `food:${f}`);
        }
        index.add(
          {
            kind: 'item',
            title: `${item.name} · ${menu.name}`,
            text: item.desc ?? section.title,
            placeId: menu.placeId,
            price: it.price,
            action: { kind: 'open', href: `/menu/${menu.placeId}`, label: `${menu.name} menu` },
          },
          `${item.desc ?? ''} ${section.title}`,
          item.name,
        );
      }
    }
  }

  // Clubs and events.
  graph.addNode('perk:free-food', 'perk', 'Free food');
  for (const c of CLUBS) {
    graph.addNode(`club:${c.id}`, 'club', c.name, { club: c });
    const words = nameWords(c.name);
    // Club names of one everyday word would match too often.
    if (words.length >= 2 || (words[0] && words[0].length >= 6 && !COMMON.has(words[0]))) phrase(c.name, { kind: 'club', id: c.id });
    index.add(
      { kind: 'club', title: c.name, text: c.summary, action: { kind: 'open', href: `/clubs?tab=clubs&club=${c.id}`, label: c.name } },
      c.summary,
      c.name,
    );
  }
  const events = [...EVENTS].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  for (const e of events) {
    graph.addNode(`event:${e.id}`, 'event', e.name, { event: e });
    if (e.place) graph.addEdge(`event:${e.id}`, 'at', `place:${e.place}`);
    if (e.clubId) graph.addEdge(`event:${e.id}`, 'by', `club:${e.clubId}`);
    if (e.perks.some((p) => /food/i.test(p))) graph.addEdge(`event:${e.id}`, 'offers', 'perk:free-food');
    index.add(
      { kind: 'event', title: e.name, text: e.summary, action: { kind: 'open', href: '/clubs', label: 'Clubs & Events' } },
      `${e.summary} ${e.location}`,
      e.name,
    );
  }

  // Everything else people might ask about, as passages.
  for (const [id, d] of Object.entries(PLACE_DETAILS)) {
    const p = placeById.get(id);
    if (!p) continue;
    const action: EmilyAction = { kind: 'open', href: `/place/${id}`, label: `About ${p.name}` };
    index.add({ kind: 'place', title: p.name, text: d.about, placeId: id, action }, `${d.about} ${p.subtitle}`, p.name);
    for (const hl of d.highlights ?? []) index.add({ kind: 'place', title: p.name, text: hl, placeId: id, action }, hl, p.name);
  }
  const health: EmilyAction = { kind: 'open', href: '/health', label: 'Health Services page' };
  const addHealth = (title: string, text: string) => index.add({ kind: 'health', title, text, action: health }, text, title);
  addHealth(
    'Booking an appointment',
    `Book in the Patient Portal: ${BOOK_STEPS.map((s, i) => `${i + 1}. ${s.title}`).join('; ')}. Or call ${HS.phone}.`,
  );
  addHealth('The telehealth booth', BOOTH_NOTES.join(' '));
  for (const s of NEW_STUDENT_STEPS) addHealth(`New students: ${s.title}`, s.detail);
  addHealth('New student requirements', `${NEW_STUDENT_NOTES.minutes} ${NEW_STUDENT_NOTES.deadline}`);
  addHealth('Required immunizations', `Required: ${IMMUNIZATIONS.required.map((i) => `${i.name} (${i.dose})`).join('; ')}.`);
  addHealth('Vaccines given at Health Services', IMMUNIZATIONS.offered);
  addHealth('Health insurance', INSURANCE.required);
  addHealth('The Health Services fee', INSURANCE.fee);
  addHealth('Dental and vision', INSURANCE.dental);
  for (const pt of PHARMACY.points) addHealth('The Health Services pharmacy', pt);
  addHealth('Lab tests', LAB_XRAY.lab);
  addHealth('X-rays', LAB_XRAY.xray);
  addHealth('Lab and X-ray billing', LAB_XRAY.billing);
  const shuttle: EmilyAction = { kind: 'open', href: '/shuttle', label: 'Shuttle page' };
  for (const f of FACTS) index.add({ kind: 'shuttle', title: 'The campus shuttle', text: f, action: shuttle }, f, 'shuttle bus');
  for (const p of [PRICING.shuttle, PRICING.onDemand, PRICING.ripta, PRICING.charter])
    index.add({ kind: 'shuttle', title: 'Shuttle fares', text: p.text, action: shuttle }, p.text, 'shuttle bus fare price cost');

  // Words Emily can correct a typo to.
  for (const w of [...EXTRA_VOCAB, ...STOP]) vocab.add(w);
  const typos = new TypoIndex();
  for (const w of vocab) if (w.length >= 3 && !/^\d+$/.test(w)) typos.add(w);

  const buildMs = typeof performance !== 'undefined' ? performance.now() - t0 : 0;
  return { graph, matcher, typos, index, vocab, events, items, placeById, buildMs };
}

// Question words Emily should recognise even when misspelled.
const EXTRA_VOCAB = (
  'where directions direction route navigate closest nearest near nearby around open close closes closing hours tonight tomorrow today ' +
  'morning afternoon evening late night midnight week weekend monday tuesday wednesday thursday friday saturday sunday ' +
  'event events happening club clubs meeting free food price cost cheap cheapest expensive menu menus shuttle bus buses ' +
  'parking park bathroom restroom printer print library study eat hungry lunch dinner breakfast coffee elevator ' +
  'headache fever sick appointment pharmacy prescription immunization vaccine insurance doctor nurse ' +
  'inside within building floors classrooms address phone website history built dorm dorms dormitory dormitories residence residences ' +
  'office offices class classes lecture'
).split(' ');

let cached: Knowledge | undefined;
/** Emily's knowledge, built on first use. */
export const knowledge = () => (cached ??= build());

// ------------------------------------------------------------------ Reading a message

export type Understanding = {
  /** The words, typos fixed. */
  words: string[];
  text: string;
  fixes: { from: string; to: string }[];
  /** Phrases found, longest first where they overlap, in order. */
  matches: PhraseMatch<Tag>[];
  places: string[][];
  foods: string[];
  features: Feature[];
  clubs: string[];
};

/** Fixes typos (symmetric-delete index), then finds every known name and phrase (Aho–Corasick). */
export function understand(message: string): Understanding {
  const k = knowledge();
  const fixes: { from: string; to: string }[] = [];
  const words = tokens(message).map((w) => {
    // Known words, and words the site's text uses, are left alone.
    if (w.length < 4 || k.vocab.has(w) || /\d/.test(w) || k.index.has(stem(w))) return w;
    const to = k.typos.correct(w);
    if (to && to !== w) fixes.push({ from: w, to });
    return to ?? w;
  });
  const named = words.filter((w) => !GENERIC.has(w));
  const matches = k.matcher.matchLongest(named);
  const of = <K extends Tag['kind']>(kind: K) => matches.filter((m) => m.values.some((v) => v.kind === kind));
  const ids = (m: PhraseMatch<Tag>, kind: Tag['kind']) => [...new Set(m.values.filter((v) => v.kind === kind).map((v) => v.id))];
  return {
    words,
    text: words.join(' '),
    fixes,
    matches,
    places: of('place').map((m) => ids(m, 'place')),
    foods: [...new Set(of('food').flatMap((m) => ids(m, 'food')))],
    features: [...new Set(of('feature').flatMap((m) => ids(m, 'feature')))] as Feature[],
    clubs: [...new Set(of('club').flatMap((m) => ids(m, 'club')))],
  };
}

export const placeOf = (id: string) => knowledge().placeById.get(id);
export type { Category };
