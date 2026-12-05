// A symmetric-delete index for fixing typos (the idea behind SymSpell).
//
// Ahead of time, every vocabulary word is stored under each string you can get
// by deleting up to d letters from it: "tyler" under "tyler", "yler", "tler",
// "tyer", "tylr", "tyle". A typo is looked up the same way: "tyelr" deletes to
// "tyer", which leads straight to "tyler". Two words within d edits always
// share such a key, so a lookup is a handful of hash-map reads, O(L^d) for a
// word of length L, instead of comparing against all V words.
//
// (A BK-tree was tried first: with a ~600-word vocabulary and a typo radius of
// 2–3 it still compared about half the words and ran slower than checking them
// all, so it was replaced by this.)
import { typoBudget, typoDistance } from './text';

/** Every string made by deleting up to `d` letters from w (w included). */
function deletes(w: string, d: number, out = new Set<string>()): Set<string> {
  out.add(w);
  if (d === 0 || w.length <= 1) return out;
  for (let i = 0; i < w.length; i++) {
    const shorter = w.slice(0, i) + w.slice(i + 1);
    if (!out.has(shorter)) deletes(shorter, d - 1, out);
  }
  return out;
}

export class TypoIndex {
  private keys = new Map<string, string[]>();
  private words = new Set<string>();
  /** Words compared during the last lookup (for the Performance page). */
  compared = 0;

  get size() {
    return this.words.size;
  }
  get keyCount() {
    return this.keys.size;
  }

  /** Adds a word under all its deletes. O(L^d). */
  add(word: string) {
    if (this.words.has(word)) return;
    this.words.add(word);
    for (const k of deletes(word, typoBudget(word.length))) {
      const list = this.keys.get(k);
      if (list) list.push(word);
      else this.keys.set(k, [word]);
    }
  }

  /**
   * The word a typo most likely meant, or undefined. Candidates share a
   * delete-key with the typo; each is then checked with the real distance (a
   * swap of two letters is one typo).
   */
  correct(q: string): string | undefined {
    this.compared = 0;
    const budget = typoBudget(q.length);
    if (!budget) return undefined;
    const seen = new Set<string>();
    let best: { word: string; d: number } | undefined;
    for (const k of deletes(q, budget)) {
      for (const w of this.keys.get(k) ?? []) {
        if (seen.has(w)) continue;
        seen.add(w);
        this.compared++;
        const d = typoDistance(q, w, Math.max(budget, typoBudget(w.length)));
        if (
          d <= Math.min(budget, Math.max(1, typoBudget(w.length))) &&
          (!best || d < best.d || (d === best.d && w.length > best.word.length))
        )
          best = { word: w, d };
      }
    }
    return best?.word;
  }

  /** Words within a wider distance, closest first, for "did you mean…?". */
  near(q: string, max: number): { word: string; d: number }[] {
    const out: { word: string; d: number }[] = [];
    const seen = new Set<string>();
    for (const k of deletes(q, Math.min(2, max))) {
      for (const w of this.keys.get(k) ?? []) {
        if (seen.has(w)) continue;
        seen.add(w);
        const d = typoDistance(q, w, max);
        if (d <= max) out.push({ word: w, d });
      }
    }
    return out.sort((a, b) => a.d - b.d);
  }
}
