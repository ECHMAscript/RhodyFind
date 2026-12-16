// Six ways Emily could fix a typo, run side by side on her own vocabulary,
// then on bigger vocabularies (her words plus made-up ones) to show how each
// grows. Emily uses the symmetric-delete index. A "typo" here is the plain
// edit distance (letters added, removed or changed) within her budget: 1 for
// 4–6 letter words, 2 for 7 or more. Every method must find the same closest
// distance as checking every word.
import { levenshtein, typoBudget } from '@/features/emily/text';
import { breathe, seeded, timeOnceMs, timeUs, type AlgoResult, type SeriesPoint } from './common';

type Fix = { word?: string; d: number; work: number };
interface Fixer {
  correct(q: string): Fix;
}

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz';

/** Picks the better of two candidates: fewer edits, then the longer word, then alphabetical. */
function better(w: string, d: number, best: { word?: string; d: number }) {
  return (
    d < best.d ||
    (d === best.d && best.word !== undefined && (w.length > best.word.length || (w.length === best.word.length && w < best.word)))
  );
}

/** 1. Brute force: the edit distance to every word. Query O(V · L²). */
class BruteForce implements Fixer {
  constructor(private words: string[]) {}
  correct(q: string): Fix {
    const k = typoBudget(q.length);
    const best: { word?: string; d: number } = { d: k + 1 };
    for (const w of this.words) {
      const d = levenshtein(q, w, k);
      if (d <= k && better(w, d, best)) Object.assign(best, { word: w, d });
    }
    return { ...best, work: this.words.length };
  }
}

/**
 * 2. Generate every edit (Peter Norvig's spelling corrector): make every string
 * one edit away (and two away for long words) and look each up in a hash set.
 * Query O((Σ·L)^k) lookups, Σ = 26 letters: independent of V, but huge for k = 2.
 */
class EditsGenerator implements Fixer {
  private set: Set<string>;
  constructor(words: string[]) {
    this.set = new Set(words);
  }
  private edits1(w: string, out: Set<string>) {
    for (let i = 0; i <= w.length; i++) {
      const a = w.slice(0, i);
      const b = w.slice(i);
      if (b) out.add(a + b.slice(1));
      for (const c of ALPHABET) {
        out.add(a + c + b);
        if (b) out.add(a + c + b.slice(1));
      }
    }
  }
  correct(q: string): Fix {
    const k = typoBudget(q.length);
    const best: { word?: string; d: number } = { d: k + 1 };
    let work = 0;
    if (this.set.has(q)) return { word: q, d: 0, work: 1 };
    const one = new Set<string>();
    this.edits1(q, one);
    for (const e of one) {
      work++;
      if (this.set.has(e) && better(e, 1, best)) Object.assign(best, { word: e, d: 1 });
    }
    if (k >= 2 && best.word === undefined) {
      const seen = new Set<string>();
      for (const e of one) {
        const two = new Set<string>();
        this.edits1(e, two);
        for (const f of two) {
          if (seen.has(f)) continue;
          seen.add(f);
          work++;
          if (this.set.has(f) && !one.has(f) && better(f, 2, best)) Object.assign(best, { word: f, d: 2 });
        }
      }
    }
    return { ...best, work };
  }
}

/**
 * 3. BK-tree: each word's children are filed by their distance to it. The
 * triangle rule means only children within d ± k of the query's distance can
 * match, so whole branches are skipped. Build O(V log V) distance checks,
 * query often a sizeable share of V for small vocabularies.
 */
type BKNode = { word: string; kids: Map<number, BKNode> };
class BKTree implements Fixer {
  private root?: BKNode;
  constructor(words: string[]) {
    for (const w of words) this.add(w);
  }
  private add(w: string) {
    if (!this.root) {
      this.root = { word: w, kids: new Map() };
      return;
    }
    let n = this.root;
    for (;;) {
      const d = levenshtein(w, n.word);
      if (d === 0) return;
      const next = n.kids.get(d);
      if (!next) {
        n.kids.set(d, { word: w, kids: new Map() });
        return;
      }
      n = next;
    }
  }
  correct(q: string): Fix {
    const k = typoBudget(q.length);
    const best: { word?: string; d: number } = { d: k + 1 };
    let work = 0;
    const stack = this.root ? [this.root] : [];
    while (stack.length) {
      const n = stack.pop()!;
      work++;
      const d = levenshtein(q, n.word);
      if (d <= k && better(n.word, d, best)) Object.assign(best, { word: n.word, d });
      for (const [kd, child] of n.kids) if (kd >= d - k && kd <= d + k) stack.push(child);
    }
    return { ...best, work };
  }
}

/**
 * 4. Trie with a running edit-distance row: walk the tree of letters, carrying
 * one row of the distance table per letter; stop down any branch whose row is
 * already over the budget. Build O(V · L), query O(nodes visited · L).
 */
type TrieNode = { kids: Map<string, TrieNode>; word?: string };
class TrieWalk implements Fixer {
  private root: TrieNode = { kids: new Map() };
  constructor(words: string[]) {
    for (const w of words) {
      let n = this.root;
      for (const c of w) {
        let next = n.kids.get(c);
        if (!next) n.kids.set(c, (next = { kids: new Map() }));
        n = next;
      }
      n.word = w;
    }
  }
  correct(q: string): Fix {
    const k = typoBudget(q.length);
    const best: { word?: string; d: number } = { d: k + 1 };
    let work = 0;
    const first = Array.from({ length: q.length + 1 }, (_, j) => j);
    const walk = (n: TrieNode, c: string, prev: number[]) => {
      work++;
      const row = [prev[0] + 1];
      let min = row[0];
      for (let j = 1; j <= q.length; j++) {
        const v = Math.min(row[j - 1] + 1, prev[j] + 1, prev[j - 1] + (q[j - 1] === c ? 0 : 1));
        row.push(v);
        if (v < min) min = v;
      }
      const d = row[q.length];
      if (n.word && d <= k && better(n.word, d, best)) Object.assign(best, { word: n.word, d });
      if (min <= k) for (const [ch, kid] of n.kids) walk(kid, ch, row);
    };
    for (const [ch, kid] of this.root.kids) walk(kid, ch, first);
    return { ...best, work };
  }
}

/**
 * 5. Letter-pair (bigram) index: each word is filed under its pairs of letters.
 * Each typo can break at most two pairs, so a match must share most of its
 * pairs with the query: count shared pairs, then check only words with enough.
 * Build O(V · L), query O(postings read + candidates · L²).
 */
class BigramIndex implements Fixer {
  private postings = new Map<string, number[]>();
  private counts: Int32Array;
  constructor(private words: string[]) {
    this.counts = new Int32Array(words.length);
    words.forEach((w, i) => {
      for (const g of BigramIndex.grams(w)) {
        const list = this.postings.get(g);
        if (list) list.push(i);
        else this.postings.set(g, [i]);
      }
    });
  }
  /** Letter pairs with start/end markers; a repeated pair is numbered so it counts twice. */
  static grams(w: string) {
    const s = `^${w}$`;
    const seen = new Map<string, number>();
    const out: string[] = [];
    for (let i = 0; i + 1 < s.length; i++) {
      const g = s.slice(i, i + 2);
      const n = seen.get(g) ?? 0;
      seen.set(g, n + 1);
      out.push(n ? g + n : g);
    }
    return out;
  }
  correct(q: string): Fix {
    const k = typoBudget(q.length);
    const best: { word?: string; d: number } = { d: k + 1 };
    let work = 0;
    const touched: number[] = [];
    for (const g of BigramIndex.grams(q)) {
      for (const i of this.postings.get(g) ?? []) {
        work++;
        if (this.counts[i]++ === 0) touched.push(i);
      }
    }
    for (const i of touched) {
      const w = this.words[i];
      // Pairs in the longer word, less two per typo (the q-gram rule).
      const need = Math.max(q.length, w.length) + 1 - 2 * k;
      if (this.counts[i] >= need && Math.abs(w.length - q.length) <= k) {
        const d = levenshtein(q, w, k);
        if (d <= k && better(w, d, best)) Object.assign(best, { word: w, d });
      }
      this.counts[i] = 0;
    }
    return { ...best, work };
  }
}

/**
 * 6. Symmetric delete (what Emily uses): every word is stored under each
 * string made by deleting up to 2 letters; a typo deletes the same way and
 * looks those keys up. Build O(V · L²) keys, query O(L^k) lookups.
 */
class SymmetricDelete implements Fixer {
  private keys = new Map<string, string[]>();
  constructor(words: string[]) {
    for (const w of words)
      for (const key of SymmetricDelete.deletes(w, 2)) {
        const list = this.keys.get(key);
        if (list) list.push(w);
        else this.keys.set(key, [w]);
      }
  }
  static deletes(w: string, d: number, out = new Set<string>()): Set<string> {
    out.add(w);
    if (d === 0 || w.length <= 1) return out;
    for (let i = 0; i < w.length; i++) {
      const s = w.slice(0, i) + w.slice(i + 1);
      if (!out.has(s)) SymmetricDelete.deletes(s, d - 1, out);
    }
    return out;
  }
  correct(q: string): Fix {
    const k = typoBudget(q.length);
    const best: { word?: string; d: number } = { d: k + 1 };
    let work = 0;
    const seen = new Set<string>();
    for (const key of SymmetricDelete.deletes(q, k)) {
      for (const w of this.keys.get(key) ?? []) {
        if (seen.has(w)) continue;
        seen.add(w);
        work++;
        const d = levenshtein(q, w, k);
        if (d <= k && better(w, d, best)) Object.assign(best, { word: w, d });
      }
    }
    return { ...best, work };
  }
}

export const TYPO_ALGOS: {
  id: string;
  name: string;
  build: string;
  query: string;
  make: (words: string[]) => Fixer;
  inUse?: boolean;
  unit: string;
  how: string;
  effect: string;
}[] = [
  {
    id: 'brute',
    name: 'Check every word',
    build: 'O(1)',
    query: 'O(V · L²)',
    make: (w) => new BruteForce(w),
    unit: 'words compared',
    how: 'Works out how many letters differ between your word and every word Emily knows, and keeps the closest.',
    effect: 'Always right and needs no setup, but every new word Emily learns makes every message slower.',
  },
  {
    id: 'edits',
    name: 'Generate every edit',
    build: 'O(V)',
    query: 'O((26·L)^k)',
    make: (w) => new EditsGenerator(w),
    unit: 'strings tried',
    how: 'Makes every possible one-letter change to your word (and two-letter changes for long words), then checks each against a hash set of known words.',
    effect: 'Its speed doesn’t depend on how many words Emily knows, but two-letter typos mean trying hundreds of thousands of strings.',
  },
  {
    id: 'bk',
    name: 'BK-tree',
    build: 'O(V log V)',
    query: '≈ O(V^0.7) in practice',
    make: (w) => new BKTree(w),
    unit: 'words compared',
    how: 'A tree where each word’s children are filed by how different they are. A rule about distances lets it skip branches that can’t be close enough.',
    effect: 'The textbook answer, and what Emily used first. With 2-letter typos it still compares a large share of the words.',
  },
  {
    id: 'trie',
    name: 'Trie walk',
    build: 'O(V · L)',
    query: 'O(nodes visited · L)',
    make: (w) => new TrieWalk(w),
    unit: 'letters walked',
    how: 'Puts every word in a tree of letters and walks it, working out the difference as it goes and giving up on a branch once it’s too different.',
    effect: 'Shares work between words that start the same, so it scales well, but each step does a row of arithmetic.',
  },
  {
    id: 'bigram',
    name: 'Letter-pair index',
    build: 'O(V · L)',
    query: 'O(postings + candidates · L²)',
    make: (w) => new BigramIndex(w),
    unit: 'list entries read',
    how: 'Files every word under its pairs of letters ("li", "ib", "br"…). A close word must share most pairs, so only those are checked in full.',
    effect:
      'As fast as symmetric delete at Emily’s size, and quicker to set up, but common pairs like "er" have long lists that every lookup reads, so it falls behind as the vocabulary grows (see the chart).',
  },
  {
    id: 'symdel',
    name: 'Symmetric delete',
    build: 'O(V · L²)',
    query: 'O(L^k) lookups',
    make: (w) => new SymmetricDelete(w),
    inUse: true,
    unit: 'words compared',
    how: 'Stores every word under each version with one or two letters removed. Your typo has letters removed the same way, and each version is looked up in a hash table.',
    effect: 'What Emily uses. Lookups barely grow with the vocabulary; it uses more memory and takes longer to set up.',
  },
];

/** The typos timed: real misspellings of words Emily knows. */
export const TYPO_SAMPLES = [
  'carrothers',
  'libary',
  'dirrections',
  'ballentin',
  'avedisan',
  'resturant',
  'elevater',
  'shutle',
  'fascitteli',
  'tyelr',
];

/** Made-up, pronounceable words, to grow the vocabulary past Emily's real one. */
function madeUpWords(n: number, rnd: () => number, avoid: Set<string>) {
  const C = 'bcdfghjklmnprstvwz';
  const V = 'aeiouy';
  const out: string[] = [];
  while (out.length < n) {
    const syl = 2 + Math.floor(rnd() * 3);
    let w = '';
    for (let i = 0; i < syl; i++)
      w += C[Math.floor(rnd() * C.length)] + V[Math.floor(rnd() * V.length)] + (rnd() < 0.3 ? C[Math.floor(rnd() * C.length)] : '');
    if (!avoid.has(w)) {
      avoid.add(w);
      out.push(w);
    }
  }
  return out;
}

export type TypoBench = { results: AlgoResult[]; series: Record<string, SeriesPoint[]>; realSize: number; sizes: number[] };

/** Times each method on Emily's own words, then on larger made-up vocabularies. */
export async function runTypoBench(vocab: string[], onSize?: (n: number) => void): Promise<TypoBench> {
  const real = [...new Set(vocab.filter((w) => w.length >= 3 && /^[a-z]+$/.test(w)))];
  const sizes = [real.length, 2_500, 10_000, 40_000].filter((n, i) => i === 0 || n > real.length);
  const series: Record<string, SeriesPoint[]> = {};
  let atReal: AlgoResult[] = [];
  const rnd = seeded(7);
  const all = new Set(real);
  const extra = madeUpWords(sizes[sizes.length - 1] - real.length, rnd, all);
  for (const n of sizes) {
    const words = [...real, ...extra.slice(0, n - real.length)];
    const truth = new BruteForce(words);
    const answers = TYPO_SAMPLES.map((q) => truth.correct(q).d);
    const row: AlgoResult[] = [];
    for (const a of TYPO_ALGOS) {
      let fixer!: Fixer;
      const buildMs = timeOnceMs(() => (fixer = a.make(words)));
      const queryUs = timeUs(TYPO_SAMPLES, (q) => fixer.correct(q), 25);
      let work = 0;
      let matches = true;
      TYPO_SAMPLES.forEach((q, i) => {
        const r = fixer.correct(q);
        work += r.work;
        if (r.d !== answers[i]) matches = false;
      });
      (series[a.id] ??= []).push({ n, us: queryUs });
      row.push({
        id: a.id,
        name: a.name,
        build: a.build,
        query: a.query,
        queryUs,
        buildMs,
        work: work / TYPO_SAMPLES.length,
        workUnit: a.unit,
        matches,
        inUse: a.inUse,
        how: a.how,
        effect: a.effect,
      });
      await breathe();
    }
    if (n === real.length) atReal = row;
    onSize?.(n);
  }
  return { results: atReal, series, realSize: real.length, sizes };
}
