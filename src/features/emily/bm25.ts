// An inverted index with BM25 ranking: the search behind Emily's answers to
// open questions ("how do I book an appointment?", "where can I get bibimbap?").
//
// Each word maps to the passages that contain it (its postings). A search only
// reads the postings of the words asked about, R entries in all, and keeps the
// best k in a small heap: O(R log k), instead of reading all P passages.
import { STOP, stem, tokens } from './text';

export const searchTerms = (text: string) =>
  tokens(text)
    .filter((w) => !STOP.has(w))
    .map(stem);

type Posting = { doc: number; tf: number };

export class InvertedIndex<D> {
  private docs: D[] = [];
  private lengths: number[] = [];
  /** Each passage's words, kept so the Performance page can compare against reading them all. */
  readonly words: string[][] = [];
  private postings = new Map<string, Posting[]>();
  private totalLength = 0;
  /** Postings read during the last search (for the Performance page). */
  scanned = 0;

  get size() {
    return this.docs.length;
  }
  get terms() {
    return this.postings.size;
  }
  get postingCount() {
    let n = 0;
    for (const p of this.postings.values()) n += p.length;
    return n;
  }

  /** Adds a passage. Words in `title` count twice. O(length). */
  add(doc: D, text: string, title = '') {
    const id = this.docs.length;
    this.docs.push(doc);
    const words = [...searchTerms(title), ...searchTerms(title), ...searchTerms(text)];
    this.lengths.push(words.length);
    this.words.push(words);
    this.totalLength += words.length;
    const tf = new Map<string, number>();
    for (const w of words) tf.set(w, (tf.get(w) ?? 0) + 1);
    for (const [w, n] of tf) {
      let list = this.postings.get(w);
      if (!list) this.postings.set(w, (list = []));
      list.push({ doc: id, tf: n });
    }
  }

  /** Whether any passage has this word (already a search term). */
  has(term: string) {
    return this.postings.has(term);
  }

  /** How rare a word is: rarer words count for more. */
  idf(term: string) {
    const n = this.postings.get(term)?.length ?? 0;
    return Math.log(1 + (this.docs.length - n + 0.5) / (n + 0.5));
  }

  /** The best k passages for some words (already search terms), best first. */
  search(terms: string[], k = 3, keep?: (doc: D) => boolean): { doc: D; score: number; matched: number }[] {
    this.scanned = 0;
    const K1 = 1.2;
    const B = 0.75;
    const avg = this.totalLength / Math.max(1, this.docs.length);
    const score = new Map<number, number>();
    const matched = new Map<number, number>();
    for (const term of new Set(terms)) {
      const list = this.postings.get(term);
      if (!list) continue;
      const idf = this.idf(term);
      for (const { doc, tf } of list) {
        this.scanned++;
        const len = this.lengths[doc];
        score.set(doc, (score.get(doc) ?? 0) + (idf * tf * (K1 + 1)) / (tf + K1 * (1 - B + (B * len) / avg)));
        matched.set(doc, (matched.get(doc) ?? 0) + 1);
      }
    }
    // Keep the best k with a min-heap: O(R log k).
    const heap: [number, number][] = [];
    const up = (i: number) => {
      while (i) {
        const p = (i - 1) >> 1;
        if (heap[p][0] <= heap[i][0]) break;
        [heap[p], heap[i]] = [heap[i], heap[p]];
        i = p;
      }
    };
    const down = (i: number) => {
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) return;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    };
    for (const [doc, s] of score) {
      if (keep && !keep(this.docs[doc])) continue;
      if (heap.length < k) {
        heap.push([s, doc]);
        up(heap.length - 1);
      } else if (s > heap[0][0]) {
        heap[0] = [s, doc];
        down(0);
      }
    }
    return heap.sort((a, b) => b[0] - a[0]).map(([s, doc]) => ({ doc: this.docs[doc], score: s, matched: matched.get(doc) ?? 0 }));
  }
}
