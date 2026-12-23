// Emily's "brain": turns a message into a reply, with no AI service and no
// network. Each message goes through:
//
//   1. typo fixing            symmetric-delete index (hash map)   O(w · L^d)
//   2. finding names          Aho–Corasick over every phrase      O(n + matches)
//   3. reading the question   a frame: time, near/in, price, ...  O(n)
//   4. answering              knowledge-graph walks, the k-d tree, or BM25 search
//
// Everything runs on the device. Pure: no React, no navigation; the chat
// (Emily.tsx) carries out the actions.
import { CATEGORY_META, LOCATIONS, type CampusLocation, type Category } from '@/data/locations';
import { peekDetails } from '@/data/places/store';
import { campusNow, HS, hoursOn, SERVICES, spanText, statusOf } from '@/data/healthServices';
import { MENUS } from '@/data/menus';
import { formatMiles } from '@/lib/geo';
import { findRoute } from '@/lib/routing/router';
import { currentTopic, readReference, remember, type Attr, type EmilyMemory, type Topic } from './context';
import { FOODS, knowledge, openAt, understand, type Feature, type Understanding } from './knowledge';
import { fmtMinute, parseFrame, type Frame } from './parse';
import { clubReply, eventsReply, eventTime, findReply, priceReply, searchReply } from './queries';
import { norm } from './text';
import type { EmilyAction, EmilyReply } from './types';
import type { ClubEvent } from '@/data/campusLife';

export type { EmilyAction, EmilyReply } from './types';

export type { EmilyMemory } from './context';

const has = (toks: string[], ...words: string[]) => words.some((w) => toks.includes(w));
const hasPhrase = (text: string, ...phrases: string[]) => phrases.some((p) => ` ${text} `.includes(` ${p} `));

/** The place a message is about (the last one named), or the candidates when a name fits several. */
function pickPlace(u: Understanding): { place?: CampusLocation; options: CampusLocation[]; all: string[] } {
  const byId = knowledge().placeById;
  // "Parking" alone means somewhere to park, not the Parking Services office.
  const office = !/\bparking (services|office)\b/.test(u.text);
  const named = u.places.filter((ids) => !(office && ids.length === 1 && ids[0] === 'parking-services'));
  const sure = named.filter((ids) => ids.length === 1).map((ids) => ids[0]);
  if (sure.length) return { place: byId.get(sure[sure.length - 1]), options: [], all: sure };
  const unsure = named[named.length - 1];
  if (unsure) return { options: unsure.map((id) => byId.get(id)!).slice(0, 4), all: [] };
  return { options: [], all: [] };
}

// ------------------------------------------------------------------ Facts about a place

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

function placeFact(place: CampusLocation, attr: Attr, now: number, frame?: Frame): EmilyReply {
  const d = peekDetails(place.id);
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
      if (place.id === HS.placeId) return health(now, 'hours', frame);
      // Structured hours answer "is it open (at 10)?" directly.
      const o = frame && openAt(place.id, frame.moment.day, frame.moment.minute);
      if (o && frame) {
        const when = frame.moment.label;
        return {
          text: o.open
            ? `Yes, ${name} is open ${when}${o.until !== undefined ? `, until ${fmtMinute(o.until)}` : ''}.${d?.hours ? ` Hours: ${d.hours}.` : ''}`
            : `No, ${name} isn’t open ${when}.${d?.hours ? ` Hours: ${d.hours}.` : ''}`,
          actions,
        };
      }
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
      return missing(place.category === 'dining' ? 'a menu' : 'prices');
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
  'worse',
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

const DAY_INDEX = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function health(now: number, why: 'symptom' | 'hours' | 'mind', frame?: Frame): EmilyReply {
  const clinic = SERVICES.find((s) => s.id === 'clinic')!;
  const st = statusOf(clinic, now);
  const actions: EmilyAction[] = [
    { kind: 'open', href: '/health', label: 'Health Services page' },
    { kind: 'route', placeId: HS.placeId, label: 'Directions' },
    { kind: 'call', phone: HS.phone, label: `Call ${HS.phone}` },
  ];
  const about: Topic = { placeId: HS.placeId, attr: why === 'hours' ? 'hours' : undefined };
  // "Is it open tomorrow?", "at 9 tonight?": that day's hours, breaks and holidays included.
  if (why === 'hours' && frame?.timed) {
    const today = campusNow(now);
    const ahead = (frame.moment.day - DAY_INDEX.indexOf(today.weekday) + 7) % 7;
    const then = campusNow(now + ahead * 86_400_000);
    const { span } = hoursOn(clinic, then.date, then.weekend);
    const day = ahead === 0 ? 'today' : ahead === 1 ? 'tomorrow' : DAY_NAMES[frame.moment.day];
    const open = !!span && frame.moment.minute >= span[0] && frame.moment.minute < span[1];
    // A day alone reads as noon; only a time gets a yes or no.
    const verdict =
      ahead === 0 || frame.moment.minute !== 720
        ? `${open ? 'Yes, it’s open' : 'No, it’s closed'} at ${fmtMinute(frame.moment.minute)}. `
        : '';
    return {
      text: `${verdict}Health Services ${span ? `is open ${spanText(span)}` : 'is closed'} ${day}.${open ? '' : ' In an emergency, call 911.'}`,
      actions,
      about,
    };
  }
  if (why === 'mind')
    return {
      about,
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
    about,
  };
}

// ------------------------------------------------------------------ Kinds of place

const KIND_WORDS: [Category, string[]][] = [
  ['restroom', ['bathroom', 'bathrooms', 'restroom', 'restrooms', 'toilet', 'toilets', 'washroom', 'loo', 'pee', 'potty']],
  ['printing', ['printer', 'printers', 'print', 'printing']],
  ['parking', ['parking', 'park', 'lot', 'lots']],
  ['library', ['library', 'libraries', 'study']],
  ['residence', ['dorm', 'dorms', 'dormitory', 'dormitories', 'residence', 'residences']],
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
  ({ restroom: 'bathroom', printing: 'printer', parking: 'parking lot', library: 'library', dining: 'place to eat', residence: 'dorm' })[
    kind as string
  ] ?? CATEGORY_META[kind].label.toLowerCase();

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
      text: 'I can give you directions (try “Swan Hall”), find the closest bathroom, printer or parking, answer questions about buildings (“does Swan Hall have an elevator?”), find food (“coffee near Swan Hall”, “pizza open after 11”), check prices and events (“free food this week”), point you to Health Services when you’re sick, and take you to the shuttle, clubs and menus.',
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
    words: ['map'],
    reply: { text: 'Here’s the campus map.', actions: [{ kind: 'open', href: '/map', label: 'Open the map' }] },
  },
  {
    words: ['home', 'homepage'],
    reply: { text: 'Back to the home page?', actions: [{ kind: 'open', href: '/', label: 'Go home' }] },
  },
];

// ------------------------------------------------------------------ Follow-ups

/** Asks which place was meant, remembering the question so the answer to it comes next. */
const whichOne = (options: CampusLocation[], attr?: Attr, go = false): EmilyReply => ({
  text: 'Which one do you mean?',
  actions: options.map((p) => ({ kind: 'ask' as const, text: `${go ? 'Directions to ' : ''}${p.name}`, label: p.name })),
  about: { places: options.map((p) => p.id), attr, asked: true },
});

/** Where a place is, in words (a named place opens the map instead; "where is it?" stays in the chat). */
function whereIs(p: CampusLocation): EmilyReply {
  const r = placeFact(p, 'address', 0);
  return { ...r, about: { placeId: p.id, attr: 'address' } };
}

type Thread = {
  topic?: Topic;
  ref: ReturnType<typeof readReference>;
  u: Understanding;
  text: string;
  frame: Frame;
  place?: CampusLocation;
  options: CampusLocation[];
  attr?: Attr;
  kind?: Category;
  feature?: Feature;
};

/**
 * Reads a message against what was just being discussed. Gives a finished
 * answer, or the place (and question) it's about, or nothing: a new subject.
 */
function continueThread(m: Thread): { answer?: EmilyReply; place?: CampusLocation; attr?: Attr; inside?: boolean } | undefined {
  const { topic, ref, u, text, frame } = m;
  if (!topic) return undefined;
  const byId = knowledge().placeById;
  const at = (id?: string) => (id ? byId.get(id) : undefined);
  const things = u.foods.length > 0 || !!m.kind || !!m.feature;
  const { find, events } = topic;

  // They named a place: a new subject, unless it changes or answers the last question.
  if (m.place) {
    if (topic.asked && topic.places?.includes(m.place.id) && !m.attr && !ref.aspect) return { attr: topic.attr };
    if (ref.points && ref.aspect === 'far' && topic.placeId && topic.placeId !== m.place.id)
      return { place: at(topic.placeId), attr: m.attr };
    if (!ref.again || m.attr || things) return undefined;
    // "What about near Tyler Hall?", "what about Tyler Hall?"
    if (find && (find.ask.anchor || find.ask.inside)) {
      const inside = find.ask.inside && !frame.near ? m.place.id : undefined;
      return { answer: findReply({ ...find.ask, anchor: inside ? undefined : m.place.id, inside }, find.what) };
    }
    if (events?.place) return { answer: eventsReply({ ...events, place: m.place.id, frame }) };
    return { attr: topic.attr ?? (find?.ask.frame.open ? 'hours' : undefined) };
  }
  if (m.options.length || u.clubs.length) return undefined;

  // "What about pizza?": the last search again, for something else.
  if (find && ref.again && things && !ref.points) {
    const what = u.foods.length
      ? list(u.foods.map((f) => FOODS[f].name.toLowerCase()))
      : m.feature
        ? FEATURE_PLURAL[m.feature]
        : (KIND_PLURAL[m.kind!] ?? CATEGORY_META[m.kind!].label.toLowerCase());
    return { answer: findReply({ ...find.ask, foods: u.foods, kind: m.kind, feature: m.feature }, what) };
  }

  const refers = ref.points || ref.bare || ref.nth !== undefined;
  // "And tomorrow?", "are any of them open now?": the same again, at that time.
  if (find && !things && (refers || ref.again) && ref.nth === undefined && (frame.timed || m.attr === 'hours'))
    return { answer: findReply({ ...find.ask, frame: { ...frame, open: true } }, find.what) };
  if (events && !things && (ref.bare || ref.again) && !ref.aspect && (frame.timed || /\b(today|tonight|week|weekend)\b/.test(text)))
    return { answer: eventsReply({ ...events, frame }) };

  if (events?.ids.length && !things && refers && ref.aspect !== 'go') {
    const picked = ref.nth === undefined ? events.ids : events.ids.slice(ref.nth, ref.nth === -1 ? undefined : ref.nth + 1);
    if (picked.length && (ref.aspect || ref.nth !== undefined || /\bwhen\b/.test(text)))
      return { answer: aboutEvents(picked, events, ref.aspect === 'about', frame) };
  }
  if (topic.clubId && !things && (ref.points || ref.bare)) return { answer: clubReply(topic.clubId, frame) };
  if (topic.page && !things && (ref.points || ref.bare)) {
    const page = PAGES.find((p) => p.words.includes(topic.page!))!;
    return { answer: (!ref.aspect && searchReply([...u.words, topic.page])) || { ...page.reply, about: { page: topic.page } } };
  }

  // Several places were listed.
  const several = topic.places && topic.places.length > 1 ? topic.places : undefined;
  if (several) {
    if (ref.nth !== undefined) {
      const p = at(several[ref.nth === -1 ? several.length - 1 : ref.nth]);
      if (p) return ref.aspect === 'where' ? { answer: whereIs(p) } : { place: p, attr: m.attr ?? (topic.asked ? topic.attr : undefined) };
    }
    if (things && !m.attr) return undefined;
    if (refers && /\b(closest|nearest)\b/.test(text)) {
      const nearest: EmilyAction = { kind: 'nearest', ids: several, label: 'Closest to me' };
      return {
        answer: { text: 'Let me see which of those is closest to you.', go: nearest, actions: [nearest], about: { places: several } },
      };
    }
    if (!(ref.points || ref.bare) || !(ref.aspect || m.attr)) return undefined;
    const ps = several.map((id) => byId.get(id)!);
    if (ref.aspect === 'where')
      return {
        answer: {
          text: ps.map((p) => `• ${p.name}: ${peekDetails(p.id)?.address ?? p.subtitle}`).join('\n'),
          actions: ps.slice(0, 3).map((p) => ({ kind: 'route', placeId: p.id, label: p.name })),
          about: { ...topic, asked: false },
        },
      };
    return { answer: whichOne(ps, m.attr, ref.aspect === 'go') };
  }

  // One place.
  const event = events?.ids.length === 1 && knowledge().graph.node<{ event: ClubEvent }>(`event:${events.ids[0]}`)?.props.event;
  const it = at(topic.placeId ?? topic.places?.[0] ?? (event ? event.place : undefined));
  if (!it || ref.nth !== undefined) return undefined;
  const nearMe = /\b(near me|around me|around here|closest|nearest)\b/.test(text);
  if (nearMe) return undefined;
  // "Is there coffee there?" is about inside it; "is there parking near it?", "food nearby?" around it.
  if (things && !m.attr) return ref.points || frame.near ? { place: it, inside: !frame.near } : undefined;
  if (things && frame.near) return { place: it };
  if (m.attr) {
    // "Bathroom" alone is a new search; "is there a bathroom?" and "does it have one?" are about here.
    const pointed = ref.points || (things && /\b(there|building|place)\b/.test(text));
    if (pointed || (ref.bare && !things)) return ref.aspect === 'where' ? { answer: whereIs(it) } : { place: it, attr: m.attr };
    return undefined;
  }
  if ((ref.bare || ref.again) && frame.timed) return { place: it, attr: 'hours' };
  if (!(ref.points || ref.bare)) return undefined;
  switch (ref.aspect) {
    case 'where':
      return { answer: whereIs(it) };
    case 'about':
      return { place: it, attr: 'about' };
    case 'go':
      return { place: it };
    case 'far':
      return {
        answer: {
          text: `Tap Directions and the map will show how far ${it.name} is from where you are, and how long the walk takes.`,
          actions: [{ kind: 'route', placeId: it.id, label: 'Directions' }],
          about: { placeId: it.id },
        },
      };
  }
  // It points at the place but asks something else ("do they take walk-ins?").
  if (ref.points && u.words.length >= 3 && !hasPhrase(text, ...SYMPTOMS, ...MIND)) return { place: it };
  return undefined;
}

/** When and where events are, for "where is it?" and "the second one". */
function aboutEvents(ids: string[], asked: NonNullable<Topic['events']>, more: boolean, frame: Frame): EmilyReply {
  if (more && asked.club) return clubReply(asked.club, frame);
  const g = knowledge().graph;
  const found = ids.map((id) => g.node<{ event: ClubEvent }>(`event:${id}`)!.props.event);
  const about: Topic = { events: { ...asked, ids } };
  const routes = [...new Set(found.map((e) => e.place).filter((p): p is string => !!p))].slice(0, 3);
  return {
    text: found
      .map(
        (e) =>
          `${found.length > 1 ? '• ' : ''}${e.name}: ${e.location}, ${eventTime(e)}${more && found.length === 1 ? `. ${e.summary}` : ''}`,
      )
      .join('\n'),
    actions: [
      ...routes.map((p) => ({ kind: 'route' as const, placeId: p, label: knowledge().placeById.get(p)!.name })),
      { kind: 'open', href: '/clubs', label: 'All events' },
    ],
    about,
  };
}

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
  const raw = norm(message);
  // Every message joins the history with what its answer was about (see context.ts).
  const done = (r: EmilyReply, topic: Topic = r.about ?? {}) => ({ reply: r, memory: remember(memory, { said: message, topic }) });
  // Small talk, and answers that aren't about anything: the thread goes on.
  const chat = (r: EmilyReply) => ({ reply: r, memory: remember(memory, { said: message }) });
  if (!raw) return chat({ text: 'Ask me anything about campus!', actions: SUGGEST });

  // Safety first, on the words as typed.
  if (hasPhrase(raw, ...CRISIS))
    return chat({
      text:
        'I’m really glad you told me. Please reach out right now: call or text 988 (Suicide & Crisis Lifeline, 24/7), or call 911 if you’re in danger. ' +
        'You matter, and people want to help.',
      actions: [
        { kind: 'call', phone: '988', label: 'Call 988' },
        { kind: 'call', phone: '911', label: 'Call 911' },
        { kind: 'link', url: HS.mentalHealth, label: 'URI mental health support' },
      ],
    });
  if (hasPhrase(raw, ...EMERGENCY))
    return chat({
      text: 'This sounds like an emergency. Please call 911 now.',
      actions: [
        { kind: 'call', phone: '911', label: 'Call 911' },
        { kind: 'link', url: HS.ems, label: 'URI EMS' },
      ],
    });

  // 1–2. Fix typos, find names. 3. Read the question's shape.
  const u = understand(message);
  const toks = u.words;
  const text = u.text;
  const frame = parseFrame(message, toks, now);
  let { place, options, all: placesNamed } = pickPlace(u);
  const topic = currentTopic(memory);
  // An answer to "Which one do you mean?": the full name settles it, where "Butterfield" alone fits two.
  const meant =
    topic?.asked && topic.places?.find((id) => norm(knowledge().placeById.get(id)!.name) === text.replace(/^directions to /, ''));
  if (meant) {
    place = knowledge().placeById.get(meant);
    options = [];
    placesNamed = [meant];
  }

  let direction = DIRECTIONS.find((p) => hasPhrase(text, p));
  let attr = attrOf(toks);
  const kind = kindOf(toks);
  const feature: Feature | undefined = u.features[0];

  // Is it about what we were just discussing, or something new?
  const ref = readReference(text);
  const thread = continueThread({ topic, ref, u, text, frame, place, options, attr, kind, feature });
  if (thread?.answer) return done(thread.answer);
  const borrowed = thread?.place;
  if (borrowed) {
    place = borrowed;
    attr = thread.attr;
    if (ref.aspect !== 'go') direction = undefined;
    if (thread.inside) frame.inside = true;
    if (placesNamed.length === 1) placesNamed.unshift(borrowed.id);
  } else if (thread?.attr) attr = thread.attr;

  // Small talk, when the message is only that.
  if (!borrowed) for (const t of TALK) if (t.test(text, toks) && toks.length <= 7 && !placesNamed.length) return chat(t.reply(n));

  // "Where is it?" with nothing to go on.
  if (
    !place &&
    !options.length &&
    !kind &&
    !feature &&
    !u.foods.length &&
    !u.clubs.length &&
    ref.points &&
    ref.bare &&
    (ref.aspect || attr)
  )
    return chat({ text: 'Which place do you mean? Tell me its name and I’ll look it up.' });

  if (!attr && place && /^(what is|whats|tell me about|what about|info on|information on|about)\b/.test(text) && !direction) attr = 'about';

  // Health: symptoms, or Health Services' hours.
  const symptom = hasPhrase(text, ...SYMPTOMS);
  const feeling = /\b(feel|feeling|i am|im|i have|ive got|i got|my)\b/.test(text);
  if (!place || place.id === HS.placeId) {
    if (hasPhrase(text, ...MIND) && (feeling || has(toks, 'counseling', 'counselor', 'therapy', 'therapist', 'mental')))
      return done(health(now, 'mind'));
    // A question about how Health Services works ("how do I book an appointment?",
    // "what vaccines do they give?") is answered from its page; feeling unwell gets the visit advice.
    if ((symptom || place?.id === HS.placeId) && !feeling && toks.length >= 3 && attr !== 'hours' && attr !== 'phone') {
      const answer = searchReply(toks, 'health');
      if (answer)
        return done({ ...answer, actions: [...(answer.actions ?? []), { kind: 'call', phone: HS.phone, label: `Call ${HS.phone}` }] });
    }
    if (symptom && !u.foods.length && !(kind && kind !== 'dining' && !feeling)) return done(health(now, 'symptom'));
    if (place?.id === HS.placeId && attr === 'hours') return done(health(now, 'hours', frame));
  }

  // Two places: "how far is Hope Commons from Swan Hall", "from the union to Tyler".
  if (placesNamed.length >= 2 && (hasPhrase(text, 'how far', 'distance', 'how long', 'far', 'from') || direction)) {
    const byId = knowledge().placeById;
    const fromFirst = hasPhrase(text, 'from') && toks.indexOf('from') < toks.indexOf('to') && toks.includes('to');
    const [a, b] = fromFirst || !hasPhrase(text, 'from') ? [placesNamed[0], placesNamed[1]] : [placesNamed[1], placesNamed[0]];
    const A = byId.get(a)!;
    const B = byId.get(b)!;
    const r = walk(A, B);
    const route: EmilyAction = { kind: 'route', placeId: B.id, fromId: A.id, label: 'Show the route' };
    const asked = hasPhrase(text, 'how far', 'distance', 'how long', 'far');
    if (r && asked)
      return done(
        {
          text: `${B.name} is about ${/^(8|11|18)\b/.test(String(r.minutes)) ? 'an' : 'a'} ${r.minutes} min walk (${formatMiles(r.meters)}) from ${A.name}.`,
          actions: [route],
        },
        { placeId: B.id },
      );
    return done({ text: `Here’s the way from ${A.name} to ${B.name}.`, go: route, actions: [route] }, { placeId: B.id });
  }

  // 4a. Events: "what's happening in the union this week", "free food today".
  const club = u.clubs[0];
  if (frame.events || frame.freeFood || (club && has(toks, 'meet', 'meets', 'meeting', 'next', 'when')))
    if (frame.events || frame.freeFood || club)
      return done(
        eventsReply({
          place: place?.id,
          club: frame.events || frame.freeFood || has(toks, 'next', 'when', 'meet', 'meets', 'meeting') ? club : undefined,
          freeFood: frame.freeFood,
          frame,
        }),
      );

  // 4b. Prices: "how much is a cheeseburger at Albie's", "cheapest pizza".
  if (frame.price) {
    const r = priceReply(toks, { place: place?.id, foods: u.foods, frame });
    if (r) return done(r, place ? { placeId: place.id } : r.about);
  }

  // 4c. Places by what they serve or have, near or in somewhere, open at a time:
  // "coffee near Swan Hall", "pizza open after 11", "elevators near the quad".
  const wants = u.foods.length || (kind && kind !== 'library') || feature;
  const anchored = place && (frame.near || (frame.inside && (u.foods.length || kind === 'dining')));
  if (wants && (anchored || u.foods.length || frame.open || (frame.timed && (u.foods.length || kind === 'dining')))) {
    if (!(place && attr && !frame.near && !u.foods.length && !frame.open)) {
      const what = u.foods.length
        ? list(u.foods.map((f) => FOODS[f].name.toLowerCase()))
        : feature
          ? FEATURE_PLURAL[feature]
          : kind
            ? (KIND_PLURAL[kind] ?? CATEGORY_META[kind].label.toLowerCase())
            : 'places';
      const inside = place && frame.inside && !frame.near ? place.id : undefined;
      const anchor = place && !inside ? place.id : undefined;
      return done(findReply({ foods: u.foods, kind, feature, anchor, inside, frame }, what));
    }
  }
  // "What's open now?", "anything open late?"
  if (frame.open && !place && !options.length) return done(findReply({ foods: [], frame }, 'places'));

  // A club by name (or a place that's also a club, asked about as one).
  if (club && (!place || has(toks, 'club', 'clubs', 'who', 'join', 'runs', 'run', 'member', 'members', 'organization')))
    return done(clubReply(club, frame));

  // A menu question about a restaurant, or "menus".
  if (attr === 'menu' && has(toks, 'menu', 'menus') && !place && !options.length)
    return done({
      text: 'I have menus for these places on Fortin Rd:',
      about: { places: Object.keys(MENUS), attr: 'menu' },
      actions: Object.values(MENUS).map((m) => ({ kind: 'open' as const, href: `/menu/${m.placeId}`, label: m.name })),
    });

  // A question about a place: "does Swan Hall have a bathroom?", "is High 1 open?"
  if (place && attr) return done(placeFact(place, attr, now, frame), { placeId: place.id, attr });

  // About the place we were discussing, but nothing I have a fact for.
  if (borrowed && !attr && ref.aspect !== 'go' && ref.nth === undefined) {
    const found = searchReply(toks, borrowed.id === HS.placeId ? 'health' : undefined);
    if (found && (borrowed.id === HS.placeId || found.about?.placeId === borrowed.id)) return done(found);
    const page = borrowed.id === HS.placeId ? '/health' : `/place/${borrowed.id}`;
    return done(
      {
        text: `I’m not sure about that for ${borrowed.name}. Its page has everything I know.`,
        actions: [
          { kind: 'open', href: page, label: `About ${shortName(borrowed)}` },
          { kind: 'route', placeId: borrowed.id, label: 'Directions' },
        ],
      },
      { placeId: borrowed.id },
    );
  }

  // Directions to a place, or just its name: take them there.
  if (place) {
    // Every place has a page.
    const learn: EmilyAction[] = [{ kind: 'open', href: `/place/${place.id}`, label: `About ${shortName(place)}` }];
    const route: EmilyAction = { kind: 'route', placeId: place.id, label: 'Directions' };
    return done({ text: `Taking you to ${place.name}. Here’s the way!`, go: route, actions: [route, ...learn] }, { placeId: place.id });
  }
  if (options.length) return done(whichOne(options, attr, !!direction && direction !== 'find'));

  // "closest bathroom", "where can I print", "I'm hungry"
  if (kind) {
    const go = !!direction || toks.length <= 3 || hasPhrase(text, 'closest', 'nearest', 'near me', 'nearby', 'need');
    return done(kindReply(kind, go && kind !== 'dining'));
  }
  if (symptom) return done(health(now, 'symptom'));

  // A page: shuttle, clubs, ...
  for (const p of PAGES) {
    if (p.words.some((w) => toks.includes(w)) || (p.phrases && hasPhrase(text, ...p.phrases))) {
      // A specific question about the shuttle may be answered by the site's text.
      const live = has(toks, 'next', 'track', 'live', 'arrive', 'arriving', 'coming');
      const specific = toks.length >= 3 && !live && searchReply(toks);
      if (specific) return done(specific);
      const about: Topic = p.words[0] === 'shuttle' ? { page: 'shuttle' } : {};
      const go = toks.length <= 3 || OPEN_WORDS.some((w) => toks.includes(w));
      return done(go && p.reply.actions?.length ? { ...p.reply, go: p.reply.actions[0] } : p.reply, about);
    }
  }

  // 4d. Anything else the site's text answers: ranked search over every passage.
  const found = searchReply(toks);
  if (found) return done(found);
  if (has(toks, 'health', 'hospital', 'medical', 'clinic', 'pharmacy')) return done(health(now, 'hours'));

  // Small talk inside a longer message.
  for (const t of TALK) if (t.test(text, toks)) return chat(t.reply(n));

  // Close guesses, for a typo too far off to fix on its own.
  const k = knowledge();
  const guessIds = new Set<string>();
  for (const w of toks.filter((t) => t.length >= 4 && !k.vocab.has(t)))
    for (const c of k.typos.near(w, 3)) {
      for (const m of k.matcher.match([c.word])) for (const v of m.values) if (v.kind === 'place') guessIds.add(v.id);
      if (guessIds.size >= 3) break;
    }
  const guesses = [...guessIds].slice(0, 3).map((g) => k.placeById.get(g)!);
  return chat({
    text: guesses.length
      ? 'I’m not sure I got that. Did you mean one of these?'
      : 'Hmm, I don’t know that one yet. I’m best at campus places: directions, bathrooms, building facts, food, events, health help and the shuttle.',
    actions: guesses.length ? guesses.map((g) => ({ kind: 'ask' as const, text: g.name, label: g.name })) : SUGGEST,
  });
}

// Walking routes already worked out (A* on the campus graph is the slowest step).
const ROUTES = new Map<string, ReturnType<typeof findRoute>>();
function walk(a: CampusLocation, b: CampusLocation) {
  const key = `${a.id}>${b.id}`;
  if (!ROUTES.has(key)) {
    if (ROUTES.size > 200) ROUTES.delete(ROUTES.keys().next().value!);
    ROUTES.set(key, findRoute(a, b, 'walk'));
  }
  return ROUTES.get(key)!;
}

const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`);
const FEATURE_PLURAL: Record<Feature, string> = { bathroom: 'bathrooms', elevator: 'buildings with elevators', printer: 'printers' };
const KIND_PLURAL: Partial<Record<Category, string>> = {
  restroom: 'bathrooms',
  printing: 'printers',
  parking: 'parking lots',
  dining: 'places to eat',
  residence: 'dorms',
};

/** The first thing Emily says. */
export const GREETING: EmilyReply = {
  text: 'Hi, I’m Emily! 🐏 Ask me how to get anywhere on campus, or anything about a building.',
  actions: SUGGEST,
};
