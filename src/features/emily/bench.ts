// Measures each step of Emily's pipeline against the naive way of doing it:
// time per call and how much data each one reads. Shown on the Performance
// page and printed by scripts/check-emily.ts.
import { searchTerms } from './bm25';
import { reply } from './brain';
import { knowledge } from './knowledge';
import { findRoute } from '@/lib/routing/router';
import { tokens, typoDistance, typoBudget } from './text';

export type BenchStep = {
  step: string;
  structure: string;
  complexity: string;
  naive: string;
  naiveComplexity: string;
  /** Microseconds per call. */
  fastUs: number;
  naiveUs: number;
  /** Items read per call (words compared, phrases checked, postings, edges). */
  fastWork: number;
  naiveWork: number;
  unit: string;
};

const TYPOS = ['carrothers', 'libary', 'dirrections', 'ballentin', 'avedisan', 'resturant', 'elevater', 'shutle', 'fascitteli', 'tyelr'];
const MESSAGES = [
  'is there coffee near swan hall',
  'how do i get from the memorial union to the fascitelli center for advanced engineering',
  'does the robert l carothers library have a printer',
  'whats happening in the union this week',
  'cheapest pizza at high 1 open after 11',
];
const SEARCHES = [
  'how do i book an appointment',
  'what is the pharmacy copay',
  'does the shuttle run on weekends',
  'where can i get bibimbap',
  'vaccines given here',
];
export const QUESTIONS = [
  'How do I get to Swan Hall?',
  'does swan hall have a bathroom',
  'is there coffee near swan hall',
  'pizza open after 11',
  'cheapest pizza',
  'whats happening in the union this week',
  'how far is hope commons from swan hall',
  'how do i book an appointment',
  'dirrections to carrothers libary',
  'headache, where to go?',
];

const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Average microseconds per run of fn over the inputs, repeated until ~20 ms have passed. */
function time<T>(inputs: T[], fn: (x: T) => unknown): number {
  let runs = 0;
  const t0 = clock();
  let t = t0;
  do {
    for (const x of inputs) fn(x);
    runs += inputs.length;
    t = clock();
  } while (t - t0 < 20);
  return ((t - t0) * 1000) / runs;
}

export function runEmilyBench(): {
  steps: BenchStep[];
  answerUs: number;
  answerWorstUs: number;
  routeUs: number;
  sizes: Record<string, number>;
} {
  const k = knowledge();
  const vocab = [...k.vocab].filter((w) => w.length >= 3);

  // 1. Typo fixing: symmetric-delete index vs comparing with every word.
  const fastTypo = time(TYPOS, (w) => k.typos.correct(w));
  const typoWork = TYPOS.reduce((n, w) => (k.typos.correct(w), n + k.typos.compared), 0) / TYPOS.length;
  const naiveTypo = time(TYPOS, (w) => {
    const b = typoBudget(w.length);
    let best = '';
    let bestD = b + 1;
    for (const v of vocab) {
      const d = typoDistance(w, v, b);
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  });

  // 2. Finding names: Aho–Corasick vs checking every phrase at every position.
  const msgWords = MESSAGES.map(tokens);
  const fastNames = time(msgWords, (ws) => k.matcher.matchLongest(ws));
  const acWork = msgWords.reduce((n, ws) => (k.matcher.match(ws), n + k.matcher.steps), 0) / msgWords.length;
  let naiveChecks = 0;
  const naiveFind = (ws: string[]) => {
    const found: number[] = [];
    k.matcher.list.forEach((p, pi) => {
      for (let i = 0; i + p.length <= ws.length; i++) {
        naiveChecks++;
        let ok = true;
        for (let j = 0; j < p.length && ok; j++) ok = ws[i + j] === p[j];
        if (ok) found.push(pi);
      }
    });
    return found;
  };
  const naiveNames = time(msgWords, naiveFind);
  naiveChecks = 0;
  msgWords.forEach(naiveFind);
  const naiveNameWork = naiveChecks / msgWords.length;

  // 3. Search: inverted index (read only the asked words' postings) vs reading every passage.
  const queries = SEARCHES.map(searchTerms);
  const fastSearch = time(queries, (q) => k.index.search(q, 3));
  const postings = queries.reduce((n, q) => (k.index.search(q, 3), n + k.index.scanned), 0) / queries.length;
  const allWords = k.index.words.reduce((n, w) => n + w.length, 0);
  const naiveSearch = time(queries, (q) => {
    const want = new Set(q);
    const scores: number[] = [];
    for (const ws of k.index.words) {
      let s = 0;
      for (const w of ws) if (want.has(w)) s++;
      scores.push(s);
    }
    return scores.sort((a, b) => b - a).slice(0, 3);
  });

  // 4. Facts: graph edges vs scanning every place for what it serves.
  const foods = ['coffee', 'pizza', 'boba', 'burgers', 'korean'];
  const g = k.graph;
  const fastGraph = time(foods, (f) => g.into(`food:${f}`, 'serves'));
  g.touched = 0;
  foods.forEach((f) => g.into(`food:${f}`, 'serves'));
  const graphWork = g.touched / foods.length;
  const placeIds = [...k.placeById.keys()];
  const naiveGraph = time(foods, (f) => placeIds.filter((p) => g.has(`place:${p}`, 'serves', `food:${f}`)));
  g.touched = 0;
  placeIds.forEach((p) => g.out(`place:${p}`, 'serves'));
  const naiveGraphWork = g.touched + placeIds.length;

  // Whole answers.
  const now = Date.parse('2026-12-01T20:00:00Z');
  for (const q of QUESTIONS) reply(q, { now }); // warm up (and remember the one route)
  const perQ = QUESTIONS.map((q) => time([q], (m) => reply(m, { now })));
  // One walking route between two buildings (A* on the campus paths), the part answers remember.
  const hope = k.placeById.get('hope-commons')!;
  const swan = k.placeById.get('swan-hall')!;
  const routeUs = time([0], () => findRoute(swan, hope, 'walk'));
  const answerUs = perQ.reduce((a, b) => a + b, 0) / perQ.length;

  return {
    steps: [
      {
        step: 'Fix typos',
        structure: 'Symmetric-delete index',
        complexity: 'O(L^d) hash lookups',
        naive: 'Compare with every word',
        naiveComplexity: 'O(V)',
        fastUs: fastTypo,
        naiveUs: naiveTypo,
        fastWork: typoWork,
        naiveWork: vocab.length,
        unit: 'words compared',
      },
      {
        step: 'Find names',
        structure: 'Aho–Corasick',
        complexity: 'O(n + matches)',
        naive: 'Check every name at every word',
        naiveComplexity: 'O(P · n)',
        fastUs: fastNames,
        naiveUs: naiveNames,
        fastWork: acWork,
        naiveWork: naiveNameWork,
        unit: 'steps',
      },
      {
        step: 'Search the site',
        structure: 'Inverted index + BM25',
        complexity: 'O(R log k)',
        naive: 'Read every passage',
        naiveComplexity: 'O(total words)',
        fastUs: fastSearch,
        naiveUs: naiveSearch,
        fastWork: postings,
        naiveWork: allWords,
        unit: 'entries read',
      },
      {
        step: 'Look up facts',
        structure: 'Knowledge graph',
        complexity: 'O(d) edges',
        naive: 'Check every place',
        naiveComplexity: 'O(places + edges)',
        fastUs: fastGraph,
        naiveUs: naiveGraph,
        fastWork: graphWork,
        naiveWork: naiveGraphWork,
        unit: 'edges read',
      },
    ],
    answerUs,
    answerWorstUs: Math.max(...perQ),
    routeUs,
    sizes: {
      words: vocab.length,
      phrases: k.matcher.phrases,
      passages: k.index.size,
      nodes: g.size.nodes,
      edges: g.size.edges,
      buildMs: Math.round(k.buildMs * 10) / 10,
    },
  };
}
