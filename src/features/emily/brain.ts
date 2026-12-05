// Emily's "brain": turns a message into a reply, with no AI service and no
// network. It works out what the person wants (directions, a fact about a
// building, health help, a page, small talk) by matching words, forgiving
// typos, against the app's own data. Everything runs on the device.
//
// Pure: no React, no navigation. The chat (Emily.tsx) carries out the actions.
import { CATEGORY_META, LOCATIONS, PLACES, type CampusLocation, type Category } from '@/data/locations';
import { PLACE_DETAILS } from '@/data/placeDetails';
import { HS, SERVICES, statusOf } from '@/data/healthServices';
import { MENUS } from '@/data/menus';

export type EmilyAction =
  /** Open the map with walking directions to a place. */
  | { kind: 'route'; placeId: string; label: string }
  /** Find the closest place of a kind and route there. */
  | { kind: 'nearest'; category: Category; label: string }
  /** A page in the app. */
  | { kind: 'open'; href: string; label: string }
  /** A page on another site. */
  | { kind: 'link'; url: string; label: string }
  | { kind: 'call'; phone: string; label: string }
  /** A suggestion: sends this text as the person's next message. */
  | { kind: 'ask'; text: string; label: string };

export type EmilyReply = {
  text: string;
  /** Buttons under the reply. */
  actions?: EmilyAction[];
  /** An action to carry out right away (the person asked to be taken somewhere). */
  go?: EmilyAction;
};

/** What Emily remembers between messages, for follow-ups ("does it have an elevator?"). */
export type EmilyMemory = { placeId?: string; attr?: Attr };

// ------------------------------------------------------------------ Words

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/'s\b/g, 's')
    .replace(/'/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const tokens = (s: string) => norm(s).split(' ').filter(Boolean);

/** Edit distance with transpositions, stopping early past `max`. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = [];
  for (let i = 0; i <= a.length; i++) d.push([i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2][j - 2] + 1);
      d[i][j] = v;
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length][b.length];
}

/** Whether a typed word means a name's word: exact, a small typo, or the start of it. */
function wordMatch(typed: string, word: string): number {
  if (typed === word) return 1;
  if (typed.length >= 4 && word.startsWith(typed)) return 0.85;
  if (typed.length < 4 || word.length < 4) return 0;
  const max = word.length >= 7 ? 2 : 1;
  return distance(typed, word, max) <= max ? 0.8 : 0;
}

const has = (toks: string[], ...words: string[]) => words.some((w) => toks.includes(w));
const hasPhrase = (text: string, ...phrases: string[]) => phrases.some((p) => ` ${text} `.includes(` ${p} `));

// ------------------------------------------------------------------ Places

// Words that don't tell buildings apart.
const GENERIC = new Set(['the', 'of', 'and', 'for', 'hall', 'building', 'center', 'centre', 'dining', 'j', 'l', 'u', 's', 'ri']);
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
]);

// Other names people use. (Ids from src/data/locations.ts.)
const ALIASES: Record<string, string[]> = {
  quad: ['quad', 'the quad', 'main quad'],
  'memorial-union': ['mu', 'memorial union', 'student union', 'union', 'the union', 'student center'],
  emporium: ['emporium', 'the emporium'],
  'welcome-center': ['welcome center', 'visitor center', 'higgins'],
  'rhody-statue': ['rhody statue', 'ram statue', 'rhody the ram'],
  'engineering-quad': ['engineering quad'],
  'fascitelli-eng': ['engineering building', 'fascitelli engineering', 'fcae'],
  tyler: ['computer science building', 'cs building'],
  cbls: ['cbls', 'biotech', 'biotechnology'],
  beaupre: ['chemistry building', 'chem building', 'beaupre'],
  avedisian: ['pharmacy building', 'college of pharmacy'],
  'white-hall': ['nursing building', 'college of nursing'],
  ballentine: ['business school', 'college of business', 'business building'],
  'fine-arts': ['fine arts', 'fine arts center', 'fac'],
  carothers: ['carothers', 'main library', 'library', 'uri library'],
  'kingston-library': ['kingston free library', 'public library', 'kingston library'],
  'hope-commons': ['hope commons', 'hope', 'commons'],
  mainfare: ['mainfare', 'main fare'],
  'rams-den': ['rams den', 'ram den'],
  '193-coffee': ['193', '193 coffee', 'coffeehouse'],
  'dunkin-union': ['dunkin', 'dunkin donuts', 'dunks'],
  'bru-ri': ['bru', 'bru ri', 'bru coffee'],
  'kingston-pizza': ['kingston pizza'],
  'taste-of-korea': ['taste of korea', 'korean food', 'boba'],
  'high-1': ['high 1', 'high one', 'high1'],
  'albies-place': ['albies', 'albie'],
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

type PlaceKey = { place: CampusLocation; phrases: string[][]; words: string[] };

const KEYS: PlaceKey[] = PLACES.map((place) => {
  const words = tokens(place.name).filter((w) => !GENERIC.has(w));
  const phrases = [words, ...(ALIASES[place.id] ?? []).map(tokens)].filter((p) => p.length);
  return { place, phrases, words };
});

// How many places share each name word: a word only one place has picks it out.
const WORD_PLACES = new Map<string, number>();
for (const k of KEYS) for (const w of new Set(k.words)) WORD_PLACES.set(w, (WORD_PLACES.get(w) ?? 0) + 1);

export type PlaceMatch = { place: CampusLocation; score: number; full: boolean };

/** Places named in some words, best first. */
export function findPlaces(text: string): PlaceMatch[] {
  const typed = tokens(text).filter((t) => !GENERIC.has(t));
  if (!typed.length) return [];
  const out: PlaceMatch[] = [];
  for (const k of KEYS) {
    let best: PlaceMatch | undefined;
    for (const phrase of k.phrases) {
      // Every word of the phrase must be typed (in any order).
      let sum = 0;
      let all = true;
      for (const w of phrase) {
        const m = Math.max(0, ...typed.map((t) => wordMatch(t, w)));
        if (!m) all = false;
        sum += m * w.length;
      }
      if (all) {
        const score = sum + phrase.length * 2;
        if (!best || score > best.score) best = { place: k.place, score, full: true };
      }
    }
    if (!best) {
      // One telling word ("carothers", "fascitelli") is enough on its own.
      for (const w of k.words) {
        if (COMMON.has(w) || w.length < 4) continue;
        const m = Math.max(0, ...typed.map((t) => wordMatch(t, w)));
        if (m) {
          const unique = WORD_PLACES.get(w) === 1;
          const score = m * w.length * (unique ? 1 : 0.6);
          if (!best || score > best.score) best = { place: k.place, score, full: unique };
        }
      }
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => Number(b.full) - Number(a.full) || b.score - a.score);
}

/** The one place a message is about, or the close candidates when it's unclear. */
function pickPlace(text: string): { place?: CampusLocation; options: CampusLocation[] } {
  const found = findPlaces(text);
  if (!found.length) return { options: [] };
  const [top, second] = found;
  if (top.full && (!second || !second.full || top.score > second.score + 1.5)) return { place: top.place, options: [] };
  const close = found.filter((f) => f.full === top.full && f.score >= top.score - 1.5).slice(0, 4);
  if (close.length === 1) return { place: close[0].place, options: [] };
  return { options: close.map((c) => c.place) };
}

// ------------------------------------------------------------------ Facts about a place

type Attr =
  'bathroom' | 'elevator' | 'floors' | 'classrooms' | 'hours' | 'phone' | 'address' | 'built' | 'website' | 'printer' | 'menu' | 'about';

const ATTR_WORDS: [Attr, string[]][] = [
  [
    'bathroom',
    [
      'bathroom',
      'bathrooms',
      'restroom',
      'restrooms',
      'toilet',
      'toilets',
      'washroom',
      'washrooms',
      'wc',
      'loo',
      'potty',
      'pee',
      'lavatory',
    ],
  ],
  ['elevator', ['elevator', 'elevators', 'lift', 'wheelchair', 'accessible', 'accessibility', 'ramp', 'stairs', 'handicap', 'ada']],
  ['floors', ['floors', 'floor', 'stories', 'storeys', 'levels', 'tall']],
  ['classrooms', ['classroom', 'classrooms', 'rooms', 'seats']],
  ['hours', ['hours', 'open', 'opens', 'close', 'closes', 'closing', 'closed', 'opening']],
  ['phone', ['phone', 'call', 'number', 'contact']],
  ['address', ['address']],
  ['built', ['built', 'old', 'history', 'year', 'founded', 'opened', 'named']],
  ['website', ['website', 'site', 'online', 'order', 'doordash']],
  ['printer', ['printer', 'printers', 'print', 'printing']],
  ['menu', ['menu', 'menus', 'sell', 'serve', 'serves', 'price', 'prices', 'cost']],
];

function attrOf(toks: string[]): Attr | undefined {
  for (const [attr, words] of ATTR_WORDS) if (words.some((w) => toks.includes(w))) return attr;
  return undefined;
}

const amenity = (category: Category, buildingId: string) =>
  LOCATIONS.filter((l) => l.category === category && l.building === buildingId).map((l) => l.subtitle);

const firstSentences = (s: string, n = 2) => (s.match(/[^.!?]+[.!?]+/g) ?? [s]).slice(0, n).join('').trim();

function placeFact(place: CampusLocation, attr: Attr, now: number): EmilyReply {
  const d = PLACE_DETAILS[place.id];
  const name = place.name;
  const learn: EmilyAction = { kind: 'open', href: `/place/${place.id}`, label: `About ${shortName(place)}` };
  const route: EmilyAction = { kind: 'route', placeId: place.id, label: 'Directions' };
  const actions = d ? [route, learn] : [route];
  const missing = (what: string): EmilyReply => ({
    text: `I don't have ${what} for ${name} yet, and I'd rather not guess.${d ? ' Its page has everything we’ve confirmed.' : ''}`,
    actions,
  });

  switch (attr) {
    case 'bathroom': {
      // The building's own note first; the restroom list adds gender-inclusive ones.
      const lines = [d?.bathrooms, ...amenity('restroom', place.id).filter((l) => !d?.bathrooms || l.startsWith('Gender'))].filter(
        Boolean,
      ) as string[];
      if (!lines.length)
        return {
          text: `I don't have bathroom details for ${name} yet, so I can't say for sure. I can find the closest bathroom we know about.`,
          actions: [{ kind: 'nearest', category: 'restroom', label: 'Closest bathroom' }, ...actions],
        };
      return { text: `Yes! ${name} has bathrooms: ${unique(lines).join('. ')}.`, actions };
    }
    case 'elevator':
      if (!d?.accessibility) return missing('accessibility details');
      if (/^elevator: yes/i.test(d.accessibility)) return { text: `Yes, ${name} has an elevator${d.accessibility.slice(13)}.`, actions };
      return { text: `${name} accessibility: ${d.accessibility}.`, actions };
    case 'floors':
      return d?.floors
        ? { text: `${name} has ${d.floors} floors.`.replace(/(\d) \((.*)\) floors\./, '$1 floors ($2).'), actions }
        : missing('the number of floors');
    case 'classrooms':
      return d?.classrooms ? { text: `${name} classrooms: ${d.classrooms}.`, actions } : missing('classroom details');
    case 'hours': {
      if (place.id === HS.placeId) return health(now, 'hours');
      return d?.hours ? { text: `${name} hours: ${d.hours}.`, actions } : missing('hours');
    }
    case 'phone':
      if (place.id === HS.placeId)
        return {
          text: `You can call Health Services at ${HS.phone}.`,
          actions: [{ kind: 'call', phone: HS.phone, label: `Call ${HS.phone}` }, ...actions],
        };
      return d?.phone
        ? { text: `${name}: ${d.phone}.`, actions: [{ kind: 'call', phone: d.phone, label: `Call ${d.phone}` }, ...actions] }
        : missing('a phone number');
    case 'address':
      return d?.address ? { text: `${name} is at ${d.address}.`, actions } : { text: `${name}: ${place.subtitle}.`, actions };
    case 'built':
      return d?.built ? { text: `${name} was built in ${d.built}. ${firstSentences(d.about, 1)}`, actions } : missing('its history');
    case 'website':
      return d?.website
        ? { text: `Here's the website for ${name}.`, actions: [{ kind: 'link', url: d.website, label: 'Open website' }, ...actions] }
        : missing('a website');
    case 'printer': {
      const p = amenity('printing', place.id);
      return p.length
        ? { text: `Yes, there's printing in ${name}: ${p.join('. ')}.`, actions }
        : {
            text: `I don't know of a student printer in ${name}.`,
            actions: [{ kind: 'nearest', category: 'printing', label: 'Closest printer' }, ...actions],
          };
    }
    case 'menu': {
      if (MENUS[place.id])
        return {
          text: `Here's the menu for ${name}.`,
          actions: [{ kind: 'open', href: `/menu/${place.id}`, label: 'See the menu' }, route],
        };
      return missing('a menu');
    }
    case 'about':
      return d ? { text: firstSentences(d.about), actions } : { text: `${name}: ${place.subtitle}.`, actions };
  }
}

const unique = (xs: string[]) => [...new Set(xs.map((x) => x.replace(/\.$/, '')))];
const shortName = (p: CampusLocation) => (p.name.length > 22 ? p.name.split(' ').slice(0, 2).join(' ') : p.name);

// ------------------------------------------------------------------ Health

const EMERGENCY = [
  'chest pain',
  'cant breathe',
  'can not breathe',
  'cannot breathe',
  'not breathing',
  'trouble breathing',
  'unconscious',
  'passed out',
  'overdose',
  'overdosed',
  'seizure',
  'bleeding a lot',
  'heavy bleeding',
  'severe bleeding',
  'choking',
  'stroke',
  'anaphylaxis',
  'throat closing',
  'heart attack',
  'emergency',
  'ambulance',
  'broken bone',
  'head injury',
  'alcohol poisoning',
];
const CRISIS = ['suicide', 'suicidal', 'kill myself', 'end my life', 'want to die', 'self harm', 'hurt myself', 'cutting myself'];
const SYMPTOMS = [
  'headache',
  'migraine',
  'fever',
  'sick',
  'ill',
  'cold',
  'flu',
  'cough',
  'coughing',
  'sore',
  'throat',
  'nausea',
  'nauseous',
  'vomit',
  'vomiting',
  'throwing',
  'stomach',
  'stomachache',
  'dizzy',
  'rash',
  'allergy',
  'allergies',
  'injury',
  'injured',
  'hurt',
  'hurts',
  'pain',
  'ache',
  'aches',
  'sprain',
  'sprained',
  'ankle',
  'cut',
  'burn',
  'infection',
  'uti',
  'std',
  'sti',
  'pregnant',
  'pregnancy',
  'contraception',
  'vaccine',
  'vaccines',
  'shot',
  'shots',
  'flu shot',
  'immunization',
  'immunizations',
  'prescription',
  'medicine',
  'medication',
  'meds',
  'covid',
  'doctor',
  'nurse',
  'appointment',
  'checkup',
  'physical',
  'unwell',
  'feverish',
  'diarrhea',
  'cramps',
  'earache',
  'toothache',
  'bleeding',
  'swollen',
  'swelling',
  'insurance',
  'xray',
  'x ray',
  'lab',
  'bloodwork',
  'concussion',
  'tired',
  'exhausted',
  'hangover',
];
const MIND = [
  'stressed',
  'stress',
  'anxious',
  'anxiety',
  'depressed',
  'depression',
  'sad',
  'lonely',
  'overwhelmed',
  'panic',
  'counseling',
  'counselor',
  'therapy',
  'therapist',
  'mental',
];

function health(now: number, why: 'symptom' | 'hours' | 'mind'): EmilyReply {
  const clinic = SERVICES.find((s) => s.id === 'clinic')!;
  const st = statusOf(clinic, now);
  const actions: EmilyAction[] = [
    { kind: 'open', href: '/health', label: 'Health Services page' },
    { kind: 'route', placeId: HS.placeId, label: 'Directions' },
    { kind: 'call', phone: HS.phone, label: `Call ${HS.phone}` },
  ];
  if (why === 'mind')
    return {
      text:
        "I'm sorry you're going through that. You don't have to handle it alone. URI Health Services has mental health and wellness support, " +
        'and the Health Services page shows how to reach them. If you ever feel unsafe, call or text 988 any time.',
      actions: [{ kind: 'link', url: HS.mentalHealth, label: 'Mental health support' }, ...actions],
    };
  const now_ = `Right now: ${st.open ? st.text : `closed (${st.text.toLowerCase()})`}.`;
  const intro =
    why === 'hours'
      ? `URI Health Services is in the Potter Building, 6 Butterfield Rd. ${now_}`
      : `Sorry you're not feeling well! I'd go to URI Health Services, in the Potter Building at 6 Butterfield Rd. ${now_}`;
  const closed = st.open ? '' : ' While it’s closed, the Health Services page lists walk-in clinics nearby.';
  return {
    text: `${intro}${closed} Call ${HS.phone} to make an appointment. In an emergency, call 911.`,
    actions,
  };
}

// ------------------------------------------------------------------ Kinds of place

const KIND_WORDS: [Category, string[]][] = [
  ['restroom', ['bathroom', 'bathrooms', 'restroom', 'restrooms', 'toilet', 'toilets', 'washroom', 'loo', 'pee', 'potty']],
  ['printing', ['printer', 'printers', 'print', 'printing']],
  ['parking', ['parking', 'park', 'lot', 'lots']],
  ['library', ['library', 'libraries', 'study']],
  [
    'dining',
    ['food', 'eat', 'eating', 'hungry', 'lunch', 'dinner', 'breakfast', 'restaurant', 'restaurants', 'snack', 'meal', 'starving', 'dining'],
  ],
];

const kindOf = (toks: string[]) => KIND_WORDS.find(([, words]) => words.some((w) => toks.includes(w)))?.[0];

function kindReply(kind: Category, go: boolean): EmilyReply {
  const label = CATEGORY_META[kind].label.toLowerCase();
  const nearest: EmilyAction = { kind: 'nearest', category: kind, label: `Closest ${singular(kind)}` };
  if (kind === 'dining') {
    return {
      text: 'Hungry? The dining halls are Hope Commons, Mainfare and Butterfield. The Memorial Union has the Ram’s Den and Dunkin’, and the Emporium on Fortin Rd has Taste of Korea, High 1, Albie’s Place and Kingston Pizza (I have their menus).',
      actions: [
        nearest,
        ...Object.values(MENUS).map((m) => ({ kind: 'open' as const, href: `/menu/${m.placeId}`, label: `${m.name} menu` })),
      ],
    };
  }
  if (go) return { text: `Let me find the closest ${singular(kind)} to you.`, go: nearest, actions: [nearest] };
  return {
    text: `I can find the closest ${singular(kind)} and show you the way. I know about ${LOCATIONS.filter((l) => l.category === kind).length} ${label} on campus.`,
    actions: [nearest],
  };
}

const singular = (kind: Category) =>
  ({ restroom: 'bathroom', printing: 'printer', parking: 'parking lot', library: 'library', dining: 'place to eat' })[kind as string] ??
  CATEGORY_META[kind].label.toLowerCase();

// ------------------------------------------------------------------ Small talk

const pick = <T>(xs: T[], n: number) => xs[Math.abs(n) % xs.length];

const SUGGEST: EmilyAction[] = [
  { kind: 'ask', text: 'How do I get to Swan Hall?', label: 'Directions to Swan Hall' },
  { kind: 'ask', text: 'Where is the closest bathroom?', label: 'Closest bathroom' },
  { kind: 'ask', text: 'I have a headache, where should I go?', label: 'I feel sick' },
  { kind: 'ask', text: 'When is the next shuttle?', label: 'Shuttle times' },
];

const JOKES = [
  'Why did the ram cross the Quad? To get to the other side of the Quad. I never said I was good at jokes.',
  'What do you call a ram who knows every shortcut on campus? A wayfinder. (That’s me.)',
  'I tried to take the shuttle to class once. Turns out it doesn’t stop for rams who can’t find their ID.',
  'Why don’t rams ever get lost at URI? Because they’re always heading to the next Rhody adventure. Also, they ask me.',
];

type Talk = { test: (text: string, toks: string[]) => boolean; reply: (n: number) => EmilyReply };

const TALK: Talk[] = [
  {
    test: (t, k) =>
      /^(hi+|hey+|hello+|yo|hiya|howdy|sup|whats up|wassup|good (morning|afternoon|evening)|greetings)( emily)?$/.test(t) ||
      (k.length <= 3 && has(k, 'hi', 'hello', 'hey')),
    reply: (n) => ({
      text: pick(
        [
          'Hi! I’m Emily, your RhodyFind helper. Where are you headed?',
          'Hey there! Need directions, a bathroom, or something else?',
          'Hello! Ask me about any place on campus.',
        ],
        n,
      ),
      actions: SUGGEST,
    }),
  },
  {
    test: (t) => /\b(how are you|how r u|hows it going|how are things|how you doing|how are u)\b/.test(t),
    reply: (n) => ({
      text: pick(
        [
          'I’m great, thanks for asking! Ready to help you find your way. How are you?',
          'Doing well! Just watching the shuttles go round. What can I help with?',
        ],
        n,
      ),
    }),
  },
  {
    test: (t) => /\b(im (good|fine|great|ok|okay|well|doing well)|not bad|pretty good)\b/.test(t),
    reply: () => ({ text: 'Glad to hear it! Let me know if you need to find anything.' }),
  },
  {
    test: (t) => /\b(who are you|what are you|your name|are you (a )?(bot|robot|ai|real|human|person)|whats your name)\b/.test(t),
    reply: () => ({
      text: 'I’m Emily, a little ram who lives in RhodyFind. I’m not a big internet AI: I run right here on your device and answer from what RhodyFind knows about campus, so what you type stays with you.',
    }),
  },
  {
    test: (t) => /\b(what can you do|help me|how does this work|what do you do|what can i ask|help)$/.test(t) || t === 'help',
    reply: () => ({
      text: 'I can give you directions (try “Swan Hall”), find the closest bathroom, printer or parking, answer questions about buildings (“does Swan Hall have an elevator?”), point you to Health Services when you’re sick, and take you to the shuttle, clubs and menus.',
      actions: SUGGEST,
    }),
  },
  {
    test: (t) => /\b(thanks|thank you|thx|ty|appreciate it|cheers)\b/.test(t),
    reply: (n) => ({ text: pick(['You’re welcome! Go Rhody!', 'Anytime!', 'Happy to help!'], n) }),
  },
  {
    test: (t) => /^(bye|goodbye|see you|see ya|later|cya|good night|gn|night)\b/.test(t),
    reply: () => ({ text: 'Bye! I’ll be right here in the corner if you need me.' }),
  },
  {
    test: (t) => /\b(joke|funny|make me laugh)\b/.test(t),
    reply: (n) => ({ text: pick(JOKES, n) }),
  },
  {
    test: (t) => /\b(who (made|built|created) you|who is your (creator|maker))\b/.test(t),
    reply: () => ({ text: 'The RhodyFind team made me, along with the rest of the app.' }),
  },
  {
    test: (t) => /\b(i love you|love you|youre (the best|great|awesome|cute|amazing)|good (bot|job)|nice)\b/.test(t),
    reply: () => ({ text: 'Aww, thank you! You’re pretty great yourself.' }),
  },
  {
    test: (t) => /^(go rhody|go rams|rhody|rams)$/.test(t),
    reply: () => ({ text: 'Go Rhody! 🐏' }),
  },
  {
    test: (t) => /^(ok|okay|k|cool|nice|great|awesome|alright|sure|yes|yeah|yep|no|nope|lol|haha+|hmm+)$/.test(t),
    reply: (n) => ({ text: pick(['👍 Anything else?', 'Got it! Anything else I can find for you?'], n) }),
  },
];

// ------------------------------------------------------------------ Pages

const PAGES: { words: string[]; phrases?: string[]; reply: EmilyReply }[] = [
  {
    words: ['shuttle', 'shuttles', 'bus', 'buses', 'transloc', 'transit'],
    reply: {
      text: 'The Shuttle page shows the buses live on the map and when the next one reaches the stop closest to you.',
      actions: [{ kind: 'open', href: '/shuttle', label: 'Open the Shuttle page' }],
    },
  },
  {
    words: ['club', 'clubs', 'event', 'events', 'happening', 'activities', 'activity', 'organization', 'organizations'],
    phrases: ['things to do', 'whats going on', 'anything to do', 'bored'],
    reply: {
      text: 'Clubs & Events has what’s coming up on campus and every student club.',
      actions: [
        { kind: 'open', href: '/clubs', label: 'Upcoming events' },
        { kind: 'open', href: '/clubs?tab=clubs', label: 'Browse clubs' },
      ],
    },
  },
  {
    words: ['performance', 'benchmark', 'benchmarks', 'kd', 'tree'],
    reply: {
      text: 'The Performance page shows how fast RhodyFind’s search runs.',
      actions: [{ kind: 'open', href: '/performance', label: 'Open Performance' }],
    },
  },
  {
    words: ['map'],
    reply: { text: 'Here’s the campus map.', actions: [{ kind: 'open', href: '/map', label: 'Open the map' }] },
  },
  {
    words: ['home', 'homepage'],
    reply: { text: 'Back to the home page?', actions: [{ kind: 'open', href: '/', label: 'Go home' }] },
  },
];

// ------------------------------------------------------------------ The reply

const DIRECTIONS = [
  'how do i get to',
  'how can i get to',
  'how to get to',
  'how do i go to',
  'how to go to',
  'how do i get',
  'how get to',
  'directions to',
  'direction to',
  'directions for',
  'take me to',
  'bring me to',
  'navigate to',
  'route to',
  'walk me to',
  'get me to',
  'show me the way to',
  'way to',
  'where is',
  'wheres',
  'where are',
  'where can i find',
  'find',
  'show me',
  'go to',
  'walk to',
  'get to',
  'heading to',
  'i need to go to',
  'i want to go to',
  'lead me to',
  'guide me to',
  'locate',
  'where',
  'directions',
  'navigate',
];
const OPEN_WORDS = ['open', 'show', 'take', 'go', 'bring'];

/** Emily's answer to one message. `n` varies the wording between turns. */
export function reply(
  message: string,
  opts: { now: number; memory?: EmilyMemory; n?: number },
): { reply: EmilyReply; memory: EmilyMemory } {
  const { now, memory = {}, n = 0 } = opts;
  const text = norm(message);
  const toks = text.split(' ').filter(Boolean);
  const done = (r: EmilyReply, m: EmilyMemory = memory) => ({ reply: r, memory: m });

  if (!toks.length) return done({ text: 'Ask me anything about campus!', actions: SUGGEST });

  // Safety first.
  if (hasPhrase(text, ...CRISIS))
    return done({
      text:
        'I’m really glad you told me. Please reach out right now: call or text 988 (Suicide & Crisis Lifeline, 24/7), or call 911 if you’re in danger. ' +
        'You matter, and people want to help.',
      actions: [
        { kind: 'call', phone: '988', label: 'Call 988' },
        { kind: 'call', phone: '911', label: 'Call 911' },
        { kind: 'link', url: HS.mentalHealth, label: 'URI mental health support' },
      ],
    });
  if (hasPhrase(text, ...EMERGENCY))
    return done({
      text: 'This sounds like an emergency. Please call 911 now.',
      actions: [
        { kind: 'call', phone: '911', label: 'Call 911' },
        { kind: 'link', url: HS.ems, label: 'URI EMS' },
      ],
    });

  // Small talk, when the message is only that.
  for (const t of TALK) if (t.test(text, toks) && toks.length <= 7 && !findPlaces(text).some((f) => f.full)) return done(t.reply(n));

  const direction = DIRECTIONS.find((p) => hasPhrase(text, p));
  // The part naming the place, after "how do I get to".
  const subject = direction ? ` ${text} `.split(` ${direction} `).slice(1).join(' ').trim() || text : text;
  let attr = attrOf(toks);
  const kind = kindOf(toks);
  let { place, options } = pickPlace(subject);
  if (!place && !options.length && subject !== text) ({ place, options } = pickPlace(text));

  // Follow-ups: "does it have an elevator?", "what about Tyler?"
  const followUp = /^(and|what about|how about|what of|and what about)\b/.test(text);
  if (!place && !options.length && attr && memory.placeId && has(toks, 'it', 'there', 'its', 'they', 'that', 'this', 'building', 'place'))
    place = PLACES.find((p) => p.id === memory.placeId);
  if (place && !attr && followUp && memory.attr) attr = memory.attr;
  if (!attr && place && /^(what is|whats|tell me about|what about|info on|information on|about)\b/.test(text) && !direction) attr = 'about';

  // Health: symptoms, or Health Services' hours.
  const symptom = hasPhrase(text, ...SYMPTOMS);
  const feeling = /\b(feel|feeling|i am|im|i have|ive got|i got|my)\b/.test(text);
  if (!place || place.id === HS.placeId) {
    if (hasPhrase(text, ...MIND) && (feeling || has(toks, 'counseling', 'counselor', 'therapy', 'therapist', 'mental')))
      return done(health(now, 'mind'));
    if (symptom && !(kind && kind !== 'dining' && !feeling)) return done(health(now, 'symptom'), { placeId: HS.placeId });
    if (place?.id === HS.placeId && attr === 'hours') return done(health(now, 'hours'), { placeId: HS.placeId, attr });
  }

  // A menu question about a restaurant, or "menus".
  if (attr === 'menu' && has(toks, 'menu', 'menus') && !place && !options.length)
    return done({
      text: 'I have menus for these places on Fortin Rd:',
      actions: Object.values(MENUS).map((m) => ({ kind: 'open' as const, href: `/menu/${m.placeId}`, label: m.name })),
    });

  // A question about a place: "does Swan Hall have a bathroom?"
  if (place && attr) return done(placeFact(place, attr, now), { placeId: place.id, attr });

  // Directions to a place, or just its name: take them there.
  if (place) {
    const learn: EmilyAction[] = PLACE_DETAILS[place.id]
      ? [{ kind: 'open', href: `/place/${place.id}`, label: `About ${shortName(place)}` }]
      : [];
    const route: EmilyAction = { kind: 'route', placeId: place.id, label: 'Directions' };
    return done({ text: `Taking you to ${place.name}. Here’s the way!`, go: route, actions: [route, ...learn] }, { placeId: place.id });
  }
  if (options.length)
    return done({
      text: 'Which one do you mean?',
      actions: options.map((p) => ({
        kind: 'ask' as const,
        text: `${direction && direction !== 'find' ? 'Directions to' : ''} ${p.name}`.trim(),
        label: p.name,
      })),
    });

  // "closest bathroom", "where can I print", "I'm hungry"
  if (kind) {
    const go = !!direction || toks.length <= 3 || hasPhrase(text, 'closest', 'nearest', 'near me', 'nearby', 'need');
    return done(kindReply(kind, go && kind !== 'dining'));
  }
  if (symptom) return done(health(now, 'symptom'));

  // A page: shuttle, clubs, ...
  for (const p of PAGES) {
    if (p.words.some((w) => toks.includes(w)) || (p.phrases && hasPhrase(text, ...p.phrases))) {
      const go = toks.length <= 3 || OPEN_WORDS.some((w) => toks.includes(w));
      return done(go && p.reply.actions?.length ? { ...p.reply, go: p.reply.actions[0] } : p.reply);
    }
  }
  if (has(toks, 'health', 'hospital', 'medical', 'clinic', 'pharmacy')) return done(health(now, 'hours'));

  // Small talk inside a longer message.
  for (const t of TALK) if (t.test(text, toks)) return done(t.reply(n));

  // Close guesses from the names, for a typo too far off.
  const guesses = PLACES.map((p) => ({
    p,
    d: Math.min(
      Infinity,
      ...tokens(p.name)
        .filter((w) => w.length >= 4)
        .map((w) => Math.min(...toks.map((t) => (t.length >= 3 ? distance(t, w, 3) : 9)))),
    ),
  }))
    .filter((g) => g.d <= 3)
    .sort((a, b) => a.d - b.d)
    .slice(0, 3);
  return done({
    text: guesses.length
      ? 'I’m not sure I got that. Did you mean one of these?'
      : 'Hmm, I don’t know that one yet. I’m best at campus places: directions, bathrooms, building facts, health help, the shuttle and events.',
    actions: guesses.length ? guesses.map((g) => ({ kind: 'ask' as const, text: g.p.name, label: g.p.name })) : SUGGEST,
  });
}

/** The first thing Emily says. */
export const GREETING: EmilyReply = {
  text: 'Hi, I’m Emily! 🐏 Ask me how to get anywhere on campus, or anything about a building.',
  actions: SUGGEST,
};
