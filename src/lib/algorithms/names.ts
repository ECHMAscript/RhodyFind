// Five ways Emily could spot the names in a message ("swan hall", "memorial
// union", "bubble tea"...), run on her real list of phrases. Emily uses
// Aho–Corasick. Every method must find the same phrases at the same places.
import { breathe, timeOnceMs, timeUs, type AlgoResult } from './common';

type Found = { hits: string[]; work: number };
interface Finder {
  find(words: string[]): Found;
}

const key = (start: number, len: number) => `${start}:${len}`;
const sortHits = (h: string[]) => h.sort();

/** 1. Check every phrase at every position. O(P · n · m). */
class EveryPhrase implements Finder {
  constructor(private phrases: string[][]) {}
  find(ws: string[]): Found {
    const hits: string[] = [];
    let work = 0;
    for (const p of this.phrases) {
      for (let i = 0; i + p.length <= ws.length; i++) {
        work++;
        let ok = true;
        for (let j = 0; j < p.length && ok; j++) ok = ws[i + j] === p[j];
        if (ok) hits.push(key(i, p.length));
      }
    }
    return { hits: sortHits([...new Set(hits)]), work };
  }
}

/** 2. One big regular expression of every phrase, run by the browser's regex engine. Typically O(n · P) to try alternatives. */
class BigRegex implements Finder {
  private res: { len: number; re: RegExp }[];
  constructor(phrases: string[][]) {
    // One pattern per phrase length, so overlapping names of different lengths are all found, like the others.
    const byLen = new Map<number, string[]>();
    for (const p of phrases) {
      const list = byLen.get(p.length) ?? [];
      list.push(p.join(' ').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      byLen.set(p.length, list);
    }
    this.res = [...byLen].map(([len, alts]) => ({ len, re: new RegExp(`(?<=^| )(?:${alts.join('|')})(?= |$)`, 'g') }));
  }
  find(ws: string[]): Found {
    const text = ws.join(' ');
    // Word index of each character offset.
    const at: number[] = [];
    ws.forEach((w, i) => {
      for (let c = 0; c <= w.length; c++) at.push(i);
    });
    const hits = new Set<string>();
    let work = 0;
    for (const { len, re } of this.res) {
      // Overlapping matches: restart just after each match's start.
      re.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = re.exec(text))) {
        work++;
        hits.add(key(at[m.index], len));
        re.lastIndex = m.index + 1;
      }
      work += ws.length;
    }
    return { hits: sortHits([...hits]), work };
  }
}

/** 3. Hash every run of words: look up each run of 1 to m words in a hash set. O(n · m). */
class WindowHash implements Finder {
  private set = new Set<string>();
  private longest = 0;
  constructor(phrases: string[][]) {
    for (const p of phrases) {
      this.set.add(p.join(' '));
      this.longest = Math.max(this.longest, p.length);
    }
  }
  find(ws: string[]): Found {
    const hits: string[] = [];
    let work = 0;
    for (let i = 0; i < ws.length; i++) {
      let s = '';
      for (let len = 1; len <= this.longest && i + len <= ws.length; len++) {
        s = len === 1 ? ws[i] : `${s} ${ws[i + len - 1]}`;
        work++;
        if (this.set.has(s)) hits.push(key(i, len));
      }
    }
    return { hits: sortHits(hits), work };
  }
}

/** 4. A trie walked from each word: follow the tree of phrases as far as the words allow. O(n · m), stops early. */
type TNode = { kids: Map<string, TNode>; end: boolean };
class TrieEachStart implements Finder {
  private root: TNode = { kids: new Map(), end: false };
  constructor(phrases: string[][]) {
    for (const p of phrases) {
      let n = this.root;
      for (const w of p) {
        let next = n.kids.get(w);
        if (!next) n.kids.set(w, (next = { kids: new Map(), end: false }));
        n = next;
      }
      n.end = true;
    }
  }
  find(ws: string[]): Found {
    const hits: string[] = [];
    let work = 0;
    for (let i = 0; i < ws.length; i++) {
      let n: TNode | undefined = this.root;
      for (let j = i; j < ws.length; j++) {
        work++;
        n = n.kids.get(ws[j]);
        if (!n) break;
        if (n.end) hits.push(key(i, j - i + 1));
      }
    }
    return { hits: sortHits(hits), work };
  }
}

/** 5. Aho–Corasick (what Emily uses): the same trie plus failure links, so one left-to-right pass finds everything. O(n + matches). */
class AhoCorasick implements Finder {
  private next: Map<string, number>[] = [new Map()];
  private fail: number[] = [0];
  private out: number[][] = [[]];
  constructor(phrases: string[][]) {
    for (const p of phrases) {
      let s = 0;
      for (const w of p) {
        let t = this.next[s].get(w);
        if (t === undefined) {
          t = this.next.length;
          this.next[s].set(w, t);
          this.next.push(new Map());
          this.fail.push(0);
          this.out.push([]);
        }
        s = t;
      }
      if (!this.out[s].includes(p.length)) this.out[s].push(p.length);
    }
    // Breadth-first: each state's failure link is the longest suffix that is also a trie path.
    const queue = [...this.next[0].values()];
    for (let qi = 0; qi < queue.length; qi++) {
      const s = queue[qi];
      for (const [w, t] of this.next[s]) {
        let f = this.fail[s];
        while (f && !this.next[f].has(w)) f = this.fail[f];
        const g = this.next[f].get(w);
        this.fail[t] = g !== undefined && g !== t ? g : 0;
        this.out[t] = [...new Set([...this.out[t], ...this.out[this.fail[t]]])];
        queue.push(t);
      }
    }
  }
  find(ws: string[]): Found {
    const hits: string[] = [];
    let work = 0;
    let s = 0;
    ws.forEach((w, i) => {
      work++;
      while (s && !this.next[s].has(w)) {
        s = this.fail[s];
        work++;
      }
      s = this.next[s].get(w) ?? 0;
      for (const len of this.out[s]) hits.push(key(i - len + 1, len));
    });
    return { hits: sortHits(hits), work };
  }
}

export const NAME_ALGOS: {
  id: string;
  name: string;
  build: string;
  query: string;
  make: (phrases: string[][]) => Finder;
  inUse?: boolean;
  unit: string;
  how: string;
  effect: string;
}[] = [
  {
    id: 'every',
    name: 'Check every name',
    build: 'O(1)',
    query: 'O(P · n · m)',
    make: (p) => new EveryPhrase(p),
    unit: 'comparisons',
    how: 'Takes each name Emily knows and checks for it at every position in your message.',
    effect: 'Needs no setup, but every name added to the site makes every message slower.',
  },
  {
    id: 'regex',
    name: 'One big regex',
    build: 'O(total name length)',
    query: '≈ O(n · P)',
    make: (p) => new BigRegex(p),
    unit: 'matches + passes',
    how: 'Joins every name into one search pattern ("swan hall|memorial union|…") and lets the browser’s pattern engine scan the message.',
    effect: 'Short to write, but the engine tries the names one after another at each spot, so it still slows as names grow.',
  },
  {
    id: 'window',
    name: 'Hash every word run',
    build: 'O(total name length)',
    query: 'O(n · m)',
    make: (p) => new WindowHash(p),
    unit: 'hash lookups',
    how: 'Puts every name in a hash set, then looks up every run of 1, 2, 3… words in your message.',
    effect: 'Fast and simple. The number of names doesn’t matter, but it builds many little strings for long messages.',
  },
  {
    id: 'trie',
    name: 'Trie from each word',
    build: 'O(total name length)',
    query: 'O(n · m), stops early',
    make: (p) => new TrieEachStart(p),
    unit: 'steps',
    how: 'Puts every name in a tree of words. From each word in your message, follows the tree as far as the words allow.',
    effect:
      'Just as fast on everyday messages, since names are only a few words long, but it can re-read the same words from different starts, so its worst case is slower.',
  },
  {
    id: 'aho',
    name: 'Aho–Corasick',
    build: 'O(total name length)',
    query: 'O(n + matches)',
    make: (p) => new AhoCorasick(p),
    inUse: true,
    unit: 'steps',
    how: 'The same tree, plus “failure links” saying where to jump when a name stops matching, so one pass from left to right finds every name.',
    effect: 'What Emily uses. Reads each word once, however many names there are or how they overlap.',
  },
];

export const NAME_MESSAGES = [
  'is there coffee near swan hall',
  'how do i get from the memorial union to the fascitelli center for advanced engineering',
  'does the robert l carothers library have a printer',
  'whats happening in the union this week',
  'cheapest pizza at high 1 open after 11',
  'where can i get bubble tea or free food near hope commons tonight',
];

/** Times each method on Emily's real phrase list. */
export async function runNameBench(phrases: string[][], messages: string[][]): Promise<{ results: AlgoResult[]; phrases: number }> {
  const truth = new EveryPhrase(phrases);
  const answers = messages.map((m) => truth.find(m).hits.join(','));
  const results: AlgoResult[] = [];
  for (const a of NAME_ALGOS) {
    let f!: Finder;
    const buildMs = timeOnceMs(() => (f = a.make(phrases)));
    const queryUs = timeUs(messages, (m) => f.find(m), 25);
    let work = 0;
    let matches = true;
    messages.forEach((m, i) => {
      const r = f.find(m);
      work += r.work;
      if (r.hits.join(',') !== answers[i]) matches = false;
    });
    results.push({
      id: a.id,
      name: a.name,
      build: a.build,
      query: a.query,
      queryUs,
      buildMs,
      work: work / messages.length,
      workUnit: a.unit,
      matches,
      inUse: a.inUse,
      how: a.how,
      effect: a.effect,
    });
    await breathe();
  }
  return { results, phrases: phrases.length };
}
