// Shared helpers for the Performance page's algorithm comparisons. Nothing in
// src/lib/algorithms is used by the map or Emily: these are other ways the app
// *could* do its work, kept only to measure them side by side.

const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Average microseconds per call of fn over the inputs, repeated until about `ms` has passed. */
export function timeUs<T>(inputs: T[], fn: (x: T) => unknown, ms = 25): number {
  // One warm-up pass first, so the engine has compiled the code before it's timed.
  for (const x of inputs) fn(x);
  let runs = 0;
  const t0 = clock();
  let t = t0;
  do {
    for (const x of inputs) fn(x);
    runs += inputs.length;
    t = clock();
  } while (t - t0 < ms);
  return ((t - t0) * 1000) / runs;
}

/** Milliseconds for one run of fn. */
export function timeOnceMs(fn: () => unknown): number {
  const t0 = clock();
  fn();
  return clock() - t0;
}

/** A small deterministic random generator, so every run measures the same data. */
export function seeded(seed: number) {
  let s = seed % 2147483647 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Lets the page repaint between long measurements. */
export const breathe = () => new Promise((r) => setTimeout(r, 0));

/** One measured algorithm, for a table row. */
export type AlgoResult = {
  id: string;
  name: string;
  /** Big O to build or prepare, and to answer one question. */
  build: string;
  query: string;
  /** Measured: microseconds per question (and per build, where it applies). */
  queryUs: number;
  buildMs?: number;
  /** How much data one question touched (points checked, nodes settled, words compared...). */
  work?: number;
  workUnit?: string;
  /** Whether it gave the same answers as the one the app uses. */
  matches: boolean;
  /** The one the app uses today. */
  inUse?: boolean;
  /** In plain words: how it works, and what using it would change. */
  how: string;
  effect: string;
};

/** One series point for a chart: size of the data, microseconds per question. */
export type SeriesPoint = { n: number; us: number };
