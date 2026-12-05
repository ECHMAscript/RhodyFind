// Text helpers shared by Emily's data structures.

/** Lowercase words only: "Ram’s Den!" -> "rams den". */
export const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/'s\b/g, 's')
    .replace(/'/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export const tokens = (s: string) => {
  const n = norm(s);
  return n ? n.split(' ') : [];
};

/**
 * Levenshtein distance (insert, delete, change), stopping once it must exceed
 * `max`. A true metric, which the BK-tree needs. O(|a|·|b|).
 */
export function levenshtein(a: string, b: string, max = Infinity): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** Like levenshtein, but swapping two neighbouring letters ("tyelr") counts as one typo. */
export function typoDistance(a: string, b: string, max = Infinity): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = [];
  for (let i = 0; i <= a.length; i++) d.push([i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2][j - 2] + 1);
      d[i][j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length][b.length];
}

/** How many typos a word of this length may have and still be recognised. */
export const typoBudget = (len: number) => (len >= 7 ? 2 : len >= 4 ? 1 : 0);

/** Light stemming for search: "buses" and "bus", "restrooms" and "restroom" meet. */
export function stem(w: string): string {
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && /(ses|xes|ches|shes)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us')) return w.slice(0, -1);
  return w;
}

/** Words too common to search on. */
export const STOP = new Set(
  (
    'a an the and or but if of to in on at by for with from into about as is are was were be been being am do does did ' +
    'i im me my we our you your it its this that these those there here what whats which who whom how when where why ' +
    'can could should would will shall may might must have has had get got go going want need like please tell show ' +
    'find any some anything something somewhere anywhere much many more most so very just also not no yes than then ' +
    'up down out over under again let lets know emily hi hey thanks thank'
  ).split(' '),
);
