// Aho–Corasick over words: finds every known phrase ("swan hall", "free food",
// "memorial union", "bubble tea", a club's name...) in a message in one pass.
//
// The phrases form a trie; each state also gets a failure link to the longest
// suffix that is itself a trie path, so the scan never backs up. Matching is
// O(n + m) for n words and m matches, however many phrases there are, where
// checking each phrase on its own costs O(P · n).

export type PhraseMatch<T> = { start: number; end: number; values: T[] };

export class PhraseMatcher<T> {
  private next: Map<string, number>[] = [new Map()];
  private fail: number[] = [0];
  /** Phrases ending at each state: their length in words and values. */
  private own: { len: number; values: T[] }[][] = [[]];
  /** The same plus those of the state's failure chain (filled in by build). */
  private out: { len: number; values: T[] }[][] = [[]];
  private built = false;
  /** Phrases added. */
  phrases = 0;
  /** Every phrase, kept so the Performance page can compare against checking each one. */
  readonly list: string[][] = [];
  /** Transitions followed during the last match (for the Performance page). */
  steps = 0;

  get states() {
    return this.next.length;
  }

  add(words: string[], value: T) {
    if (!words.length) return;
    let s = 0;
    for (const w of words) {
      let t = this.next[s].get(w);
      if (t === undefined) {
        t = this.next.length;
        this.next[s].set(w, t);
        this.next.push(new Map());
        this.fail.push(0);
        this.own.push([]);
      }
      s = t;
    }
    const here = this.own[s].find((o) => o.len === words.length);
    if (here) {
      if (!here.values.includes(value)) here.values.push(value);
    } else {
      this.own[s].push({ len: words.length, values: [value] });
      this.phrases++;
      this.list.push(words);
    }
    this.built = false;
  }

  /** Failure links, breadth first. O(total phrase length). */
  private build() {
    const queue: number[] = [];
    this.out = this.own.map((o) => [...o]);
    for (const t of this.next[0].values()) {
      this.fail[t] = 0;
      queue.push(t);
    }
    for (let h = 0; h < queue.length; h++) {
      const s = queue[h];
      for (const [w, t] of this.next[s]) {
        let f = this.fail[s];
        while (f && !this.next[f].has(w)) f = this.fail[f];
        const g = this.next[f].get(w);
        this.fail[t] = g !== undefined && g !== t ? g : 0;
        // A state also ends every phrase its failure state ends.
        this.out[t] = [...this.out[t], ...this.out[this.fail[t]]];
        queue.push(t);
      }
    }
    this.built = true;
  }

  /** Every phrase in the words, as [start, end) word ranges. */
  match(words: string[]): PhraseMatch<T>[] {
    if (!this.built) this.build();
    this.steps = 0;
    const found: PhraseMatch<T>[] = [];
    let s = 0;
    words.forEach((w, i) => {
      while (s && !this.next[s].has(w)) {
        s = this.fail[s];
        this.steps++;
      }
      s = this.next[s].get(w) ?? 0;
      this.steps++;
      for (const o of this.out[s]) found.push({ start: i + 1 - o.len, end: i + 1, values: o.values });
    });
    return found;
  }

  /** The longest phrases that don't overlap, left to right. */
  matchLongest(words: string[]): PhraseMatch<T>[] {
    const all = this.match(words).sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
    const taken = new Array<boolean>(words.length).fill(false);
    const kept: PhraseMatch<T>[] = [];
    for (const m of all) {
      let free = true;
      for (let i = m.start; i < m.end; i++) if (taken[i]) free = false;
      if (!free) continue;
      for (let i = m.start; i < m.end; i++) taken[i] = true;
      kept.push(m);
    }
    return kept.sort((a, b) => a.start - b.start);
  }
}
