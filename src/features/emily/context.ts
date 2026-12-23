// Emily's memory of the conversation, and how she tells a follow-up ("where
// is it?") from a new subject ("where is Tyler Hall?").
//
// Every message is kept with its topic: what the answer was about. A
// follow-up is read against the newest topic. Small talk has no topic, so
// "thanks!" in between doesn't break the thread; anything else does set one,
// even an empty one, so "it" never reaches back past a change of subject and
// gets answered about the wrong place.
//
// The history is an array used as a queue, newest last. Adding a turn and
// finding the topic are O(1): both are capped, whatever the chat's length.
// It lives in memory only: closing or reloading the app forgets it.
import type { FindAsk } from './queries';
import { STOP } from './text';

export type Attr =
  'bathroom' | 'elevator' | 'floors' | 'classrooms' | 'hours' | 'phone' | 'address' | 'built' | 'website' | 'printer' | 'menu' | 'about';

/** What an answer was about. Empty: a subject of its own that "it" can't mean. */
export type Topic = {
  /** The one place it was about, and what was asked of it. */
  placeId?: string;
  attr?: Attr;
  /** Several places, in the order shown ("the second one"). */
  places?: string[];
  /** Emily asked which of `places` was meant; `attr` is the question still waiting. */
  asked?: boolean;
  /** The search that found `places`, to run again with a change ("what about pizza?"). */
  find?: { ask: FindAsk; what: string };
  clubId?: string;
  /** The events shown, and what was asked for. */
  events?: { ids: string[]; place?: string; club?: string; freeFood: boolean };
  /** A page's subject, as a search word. */
  page?: 'shuttle';
};

export type Turn = { said: string; topic?: Topic };
/** The conversation so far, oldest first. */
export type EmilyMemory = { turns?: Turn[] };

const KEEP = 20;
// How far back a topic still counts as what's being talked about.
const REACH = 6;

export const remember = (m: EmilyMemory, turn: Turn): EmilyMemory => ({ turns: [...(m.turns ?? []), turn].slice(-KEEP) });

/** What's being talked about: the newest topic, past any small talk. */
export function currentTopic(m: EmilyMemory): Topic | undefined {
  const turns = m.turns ?? [];
  for (let i = turns.length - 1; i >= Math.max(0, turns.length - REACH); i--) if (turns[i].topic) return turns[i].topic;
  return undefined;
}

export type Aspect = 'where' | 'go' | 'far' | 'about';

export type Reference = {
  /** Says "it", "there", "they"...: something already mentioned. */
  points: boolean;
  /** Nothing but question words: "hours?", "where", "and tomorrow?". It has no subject of its own. */
  bare: boolean;
  /** "What about...", "and...": the last question again, with a change. */
  again: boolean;
  /** "The second one": its place in the list (-1 is the last). */
  nth?: number;
  aspect?: Aspect;
};

const words = (s: string) => s.split(' ');
// Words that ask something without saying about what.
const ASKING = new Set(
  words(
    'where wheres whereabouts located location address far long distance way directions direction route navigate take bring walk guide lead ' +
      'head building place one ones now today tomorrow tonight right currently still time times number phone hours open opens close closes ' +
      'closed closing opening call contact website site online menu menus floors floor old built info information more details describe ' +
      'their they them theirs hows whens later early again ok okay cool great morning afternoon evening night late next week weekend noon ' +
      'midnight am pm oclock sunday monday tuesday wednesday thursday friday saturday sun mon tue wed thu fri sat closest nearest each all both',
  ),
);

const NTH: [RegExp, number][] = [
  [/\b(first|1st)\b/, 0],
  [/\b(second|2nd)\b/, 1],
  [/\b(third|3rd)\b/, 2],
  [/\b(fourth|4th)\b/, 3],
  [/\blast\b/, -1],
];

/** How a message refers back to the conversation, from its words alone. */
export function readReference(text: string): Reference {
  // A pleasantry first ("ok thanks, where is it?") isn't the question.
  const t = text.replace(/^((ok|okay|thanks|thank you|thx|cool|great|nice|got it|perfect|alright|so|but|hmm|oh|um|well)\s+)+(?=\S)/, '');
  const none: Reference = { points: false, bare: false, again: false };
  // "It" that means nothing in particular.
  if (/\b(what (time|day) is it|is it (raining|snowing|cold|hot|sunny|warm)|(hi|hey|hello|you) there)\b/.test(t)) return none;

  // "Is there a..." doesn't point anywhere; "is there coffee there" does.
  const pointing = t.replace(/\b(is|are|was|were|isnt|arent) there\b/g, ' ');
  const points =
    /\b(it|its|there|they|theyre|them|their|(that|this|the|same) (place|building|one|restaurant|hall|dorm|club|event))\b/.test(pointing) ||
    /\b(that|this|these|those)$/.test(pointing);

  let nth: number | undefined;
  if (/\b(one|place|option)\b/.test(t) || words(t).length <= 2) nth = NTH.find(([re]) => re.test(t))?.[1];

  // Asked of the world, not of something mentioned: "what's open?", "where should I go?".
  const general =
    /\b(whats|what is|what else is|anything|something|places|somewhere|who|whos|where)( else)?( is| are)?( still)? open\b/.test(t) ||
    /\bwhere\b.*\b(i|we|go)\b/.test(t);
  const bare = !general && words(t).every((w) => STOP.has(w) || ASKING.has(w) || /^\d+(am|pm)?$/.test(w));

  const aspect: Aspect | undefined =
    /\b(take me|bring me|walk me|guide me|lead me|navigate|directions?|route|(get|go|walk|head) (there|to (it|them))|(the )?way there|show me the way)\b/.test(
      t,
    )
      ? 'go'
      : /\b(how far|far|how long|distance)\b/.test(t)
        ? 'far'
        : !general && /\b(where|wheres|whereabouts|located|location|address|what building|which building)\b/.test(t)
          ? 'where'
          : /\b(tell me (more|about)|more (about|info|information|details)|info|information|details|describe)\b/.test(t) ||
              /^(what is|whats|what are|who are) (it|that|this|they|there|that place|this place)$/.test(t)
            ? 'about'
            : undefined;

  return { points, bare, again: /^(and|what about|how about|what of|and what about)\b/.test(t), nth, aspect };
}
