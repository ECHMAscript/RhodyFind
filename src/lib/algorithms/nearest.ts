// Five ways to answer "which place is closest to me?", run side by side in
// JavaScript on the same random points (planar meters, an area the size of
// campus). The map uses the k-d tree (compiled from C++); here every method is
// JavaScript, so the comparison is between algorithms, not languages.
import { breathe, seeded, timeOnceMs, timeUs, type AlgoResult, type SeriesPoint } from './common';

type P = { x: number; y: number; id: number };

interface Nearest {
  /** The closest point's id, and how many points it looked at. */
  nearest(x: number, y: number): { id: number; checked: number };
}

const d2 = (p: P, x: number, y: number) => (p.x - x) ** 2 + (p.y - y) ** 2;

/** The bounding box of the points (a loop: spreading 100,000 numbers into Math.min overflows). */
function bounds(pts: P[]) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of pts) {
    if (p.x < x0) x0 = p.x;
    if (p.x > x1) x1 = p.x;
    if (p.y < y0) y0 = p.y;
    if (p.y > y1) y1 = p.y;
  }
  return { x0, y0, x1, y1 };
}

/** 1. Brute force: look at every point. Build O(1), query O(n). */
class BruteForce implements Nearest {
  constructor(private pts: P[]) {}
  nearest(x: number, y: number) {
    let best = -1;
    let bd = Infinity;
    for (const p of this.pts) {
      const d = d2(p, x, y);
      if (d < bd) {
        bd = d;
        best = p.id;
      }
    }
    return { id: best, checked: this.pts.length };
  }
}

/**
 * 2. Sorted sweep: points sorted by x; start at the query's x (binary search)
 * and walk outward both ways, stopping once the x gap alone is farther than
 * the best so far. Build O(n log n), query about O(√n) for spread-out points.
 */
class SortedSweep implements Nearest {
  private pts: P[];
  constructor(pts: P[]) {
    this.pts = [...pts].sort((a, b) => a.x - b.x);
  }
  nearest(x: number, y: number) {
    const a = this.pts;
    let lo = 0;
    let hi = a.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (a[mid].x < x) lo = mid + 1;
      else hi = mid;
    }
    let best = -1;
    let bd = Infinity;
    let checked = 0;
    let l = lo - 1;
    let r = lo;
    while (l >= 0 || r < a.length) {
      const dl = l >= 0 ? (x - a[l].x) ** 2 : Infinity;
      const dr = r < a.length ? (a[r].x - x) ** 2 : Infinity;
      if (Math.min(dl, dr) > bd) break;
      const p = dl <= dr ? a[l--] : a[r++];
      checked++;
      const d = d2(p, x, y);
      if (d < bd) {
        bd = d;
        best = p.id;
      }
    }
    return { id: best, checked };
  }
}

/**
 * 3. Uniform grid (spatial hashing): the area is cut into equal squares, each
 * listing its points (about 2 per square). Search the query's square, then
 * rings of squares around it, until a ring is farther than the best so far.
 * Build O(n), query about O(1) for spread-out points (worst O(n) if bunched).
 */
class Grid implements Nearest {
  private cells: P[][];
  private size: number;
  private cols: number;
  private rows: number;
  private x0: number;
  private y0: number;
  constructor(pts: P[]) {
    const b = bounds(pts);
    this.x0 = b.x0;
    this.y0 = b.y0;
    const w = b.x1 - b.x0 || 1;
    const h = b.y1 - b.y0 || 1;
    this.size = Math.sqrt((w * h * 2) / pts.length) || 1;
    this.cols = Math.max(1, Math.ceil(w / this.size) + 1);
    this.rows = Math.max(1, Math.ceil(h / this.size) + 1);
    this.cells = Array.from({ length: this.cols * this.rows }, () => []);
    for (const p of pts) this.cells[this.cell(p.x, p.y)].push(p);
  }
  private cx(x: number) {
    return Math.min(this.cols - 1, Math.max(0, Math.floor((x - this.x0) / this.size)));
  }
  private cy(y: number) {
    return Math.min(this.rows - 1, Math.max(0, Math.floor((y - this.y0) / this.size)));
  }
  private cell(x: number, y: number) {
    return this.cy(y) * this.cols + this.cx(x);
  }
  nearest(x: number, y: number) {
    const qx = this.cx(x);
    const qy = this.cy(y);
    let best = -1;
    let bd = Infinity;
    let checked = 0;
    const maxRing = Math.max(this.cols, this.rows);
    for (let ring = 0; ring <= maxRing; ring++) {
      // Any point in this ring is at least (ring - 1) cells away.
      if (best >= 0 && ((ring - 1) * this.size) ** 2 > bd) break;
      for (let gy = qy - ring; gy <= qy + ring; gy++) {
        if (gy < 0 || gy >= this.rows) continue;
        for (let gx = qx - ring; gx <= qx + ring; gx++) {
          if (gx < 0 || gx >= this.cols) continue;
          if (Math.max(Math.abs(gx - qx), Math.abs(gy - qy)) !== ring) continue;
          for (const p of this.cells[gy * this.cols + gx]) {
            checked++;
            const d = d2(p, x, y);
            if (d < bd) {
              bd = d;
              best = p.id;
            }
          }
        }
      }
    }
    return { id: best, checked };
  }
}

/**
 * 4. Quadtree: each square holds up to 8 points; when it fills it splits into
 * four. Search the nearer quarters first and skip any square farther than the
 * best so far. Build O(n log n), query about O(log n).
 */
type QNode = { x0: number; y0: number; x1: number; y1: number; pts: P[] | null; kids: QNode[] | null };
class QuadTree implements Nearest {
  private root: QNode;
  constructor(pts: P[]) {
    const b = bounds(pts);
    this.root = { x0: b.x0, y0: b.y0, x1: b.x1 + 1e-9, y1: b.y1 + 1e-9, pts: [], kids: null };
    for (const p of pts) this.insert(this.root, p, 0);
  }
  private insert(n: QNode, p: P, depth: number) {
    while (n.kids) n = n.kids[this.quarter(n, p)];
    n.pts!.push(p);
    if (n.pts!.length > 8 && depth < 24) {
      const mx = (n.x0 + n.x1) / 2;
      const my = (n.y0 + n.y1) / 2;
      n.kids = [
        { x0: n.x0, y0: n.y0, x1: mx, y1: my, pts: [], kids: null },
        { x0: mx, y0: n.y0, x1: n.x1, y1: my, pts: [], kids: null },
        { x0: n.x0, y0: my, x1: mx, y1: n.y1, pts: [], kids: null },
        { x0: mx, y0: my, x1: n.x1, y1: n.y1, pts: [], kids: null },
      ];
      const old = n.pts!;
      n.pts = null;
      for (const q of old) this.insert(n, q, depth + 1);
    }
  }
  private quarter(n: QNode, p: { x: number; y: number }) {
    const mx = (n.x0 + n.x1) / 2;
    const my = (n.y0 + n.y1) / 2;
    return (p.x >= mx ? 1 : 0) + (p.y >= my ? 2 : 0);
  }
  private best = -1;
  private bd = Infinity;
  private checked = 0;
  private qx = 0;
  private qy = 0;
  private visit(n: QNode) {
    const x = this.qx;
    const y = this.qy;
    const dx = x < n.x0 ? n.x0 - x : x > n.x1 ? x - n.x1 : 0;
    const dy = y < n.y0 ? n.y0 - y : y > n.y1 ? y - n.y1 : 0;
    if (dx * dx + dy * dy > this.bd) return;
    if (n.pts) {
      for (const p of n.pts) {
        this.checked++;
        const d = (p.x - x) ** 2 + (p.y - y) ** 2;
        if (d < this.bd) {
          this.bd = d;
          this.best = p.id;
        }
      }
      return;
    }
    // The quarter holding the query first: it most likely has the answer.
    const first = (x >= (n.x0 + n.x1) / 2 ? 1 : 0) + (y >= (n.y0 + n.y1) / 2 ? 2 : 0);
    const kids = n.kids!;
    this.visit(kids[first]);
    for (let i = 0; i < 4; i++) if (i !== first) this.visit(kids[i]);
  }
  nearest(x: number, y: number) {
    this.best = -1;
    this.bd = Infinity;
    this.checked = 0;
    this.qx = x;
    this.qy = y;
    this.visit(this.root);
    return { id: this.best, checked: this.checked };
  }
}

/**
 * 5. k-d tree (what the map uses, here in JavaScript): split at the median,
 * alternating x and y; skip a half when its splitting line is farther than the
 * best so far. Build O(n log n), query about O(log n).
 */
class KDTree implements Nearest {
  private pts: P[];
  private axis: Uint8Array;
  constructor(pts: P[]) {
    this.pts = [...pts];
    this.axis = new Uint8Array(pts.length);
    this.build(0, pts.length, 0);
  }
  private build(lo: number, hi: number, depth: number) {
    if (hi - lo <= 0) return;
    const mid = (lo + hi) >> 1;
    const ax = depth % 2;
    this.select(lo, hi - 1, mid, ax);
    this.axis[mid] = ax;
    this.build(lo, mid, depth + 1);
    this.build(mid + 1, hi, depth + 1);
  }
  /** Quickselect: puts the median (by one axis) at k, smaller before, larger after. Average O(n), like C++'s nth_element. */
  private select(lo: number, hi: number, k: number, ax: number) {
    const a = this.pts;
    const key = (p: P) => (ax ? p.y : p.x);
    while (lo < hi) {
      const pivot = key(a[(lo + hi) >> 1]);
      let i = lo;
      let j = hi;
      while (i <= j) {
        while (key(a[i]) < pivot) i++;
        while (key(a[j]) > pivot) j--;
        if (i <= j) {
          [a[i], a[j]] = [a[j], a[i]];
          i++;
          j--;
        }
      }
      if (k <= j) hi = j;
      else if (k >= i) lo = i;
      else return;
    }
  }
  private best = -1;
  private bd = Infinity;
  private checked = 0;
  private qx = 0;
  private qy = 0;
  /** Searches the subtree stored in pts[lo, hi): no arrays or closures made per step. */
  private search(lo: number, hi: number) {
    if (hi <= lo) return;
    const mid = (lo + hi) >> 1;
    const p = this.pts[mid];
    this.checked++;
    const d = (p.x - this.qx) ** 2 + (p.y - this.qy) ** 2;
    if (d < this.bd) {
      this.bd = d;
      this.best = p.id;
    }
    const diff = this.axis[mid] ? this.qy - p.y : this.qx - p.x;
    if (diff < 0) {
      this.search(lo, mid);
      if (diff * diff < this.bd) this.search(mid + 1, hi);
    } else {
      this.search(mid + 1, hi);
      if (diff * diff < this.bd) this.search(lo, mid);
    }
  }
  nearest(x: number, y: number) {
    this.best = -1;
    this.bd = Infinity;
    this.checked = 0;
    this.qx = x;
    this.qy = y;
    this.search(0, this.pts.length);
    return { id: this.best, checked: this.checked };
  }
}

export const NEAREST_ALGOS: {
  id: string;
  name: string;
  build: string;
  query: string;
  make: (pts: P[]) => Nearest;
  inUse?: boolean;
  how: string;
  effect: string;
}[] = [
  {
    id: 'brute',
    name: 'Brute force',
    build: 'O(1)',
    query: 'O(n)',
    make: (p) => new BruteForce(p),
    how: 'Measures the distance to every place and keeps the smallest.',
    effect: 'Simplest, and fine for a few hundred places, but every search gets slower in step with the number of places.',
  },
  {
    id: 'sweep',
    name: 'Sorted sweep',
    build: 'O(n log n)',
    query: '≈ O(√n)',
    make: (p) => new SortedSweep(p),
    how: 'Keeps places sorted east to west, jumps to your position by binary search, then checks outward until the east-west gap alone is too far.',
    effect: 'Easy to build and much faster than brute force, but slows down on a long east-west campus and as places grow.',
  },
  {
    id: 'grid',
    name: 'Uniform grid (spatial hash)',
    build: 'O(n)',
    query: '≈ O(1), worst O(n)',
    make: (p) => new Grid(p),
    how: 'Cuts campus into equal squares, each listing its places. Checks your square, then the squares around it, ring by ring.',
    effect:
      'The fastest here, because these test places are spread evenly. Real places bunch up (the Memorial Union, the Emporium), and a crowded square slows it down; the square size also has to be tuned.',
  },
  {
    id: 'quad',
    name: 'Quadtree',
    build: 'O(n log n)',
    query: '≈ O(log n)',
    make: (p) => new QuadTree(p),
    how: 'Cuts campus into four quarters, and any busy quarter into four again, and so on. Skips any quarter farther away than the best place found so far.',
    effect: 'Handles bunched-up places well and adapts to where things are; a little more memory and bookkeeping than the k-d tree.',
  },
  {
    id: 'kd',
    name: 'k-d tree',
    build: 'O(n log n)',
    query: '≈ O(log n)',
    make: (p) => new KDTree(p),
    inUse: true,
    how: 'Splits the places in half at the middle one, alternating east-west and north-south, and skips any half whose dividing line is farther than the best so far.',
    effect: 'What the map uses (in C++, compiled to WebAssembly). Fast for any layout, and stored in one compact array.',
  },
];

export const NEAREST_SIZES = [100, 1000, 10_000, 100_000];

/** Builds each method on n random points and times a search. Checks every method finds the same place as brute force. */
export async function runNearestBench(
  onRow?: (n: number) => void,
): Promise<{ results: AlgoResult[]; series: Record<string, SeriesPoint[]> }> {
  const series: Record<string, SeriesPoint[]> = {};
  let atLargest: AlgoResult[] = [];
  for (const n of NEAREST_SIZES) {
    const rnd = seeded(n);
    // An area about the size of campus and the village: 2.4 km by 1.8 km.
    const pts: P[] = Array.from({ length: n }, (_, id) => ({ x: rnd() * 2400, y: rnd() * 1800, id }));
    const queries = Array.from({ length: 200 }, () => ({ x: rnd() * 2400, y: rnd() * 1800 }));
    const truth = new BruteForce(pts);
    const answers = queries.map((q) => truth.nearest(q.x, q.y).id);
    const row: AlgoResult[] = [];
    for (const a of NEAREST_ALGOS) {
      let index!: Nearest;
      const buildMs = timeOnceMs(() => (index = a.make(pts)));
      const queryUs = timeUs(queries, (q) => index.nearest(q.x, q.y), 30);
      let checked = 0;
      let matches = true;
      queries.forEach((q, i) => {
        const r = index.nearest(q.x, q.y);
        checked += r.checked;
        // Ties (two points exactly as close) are vanishingly rare with random points.
        if (r.id !== answers[i] && d2(pts[r.id], q.x, q.y) !== d2(pts[answers[i]], q.x, q.y)) matches = false;
      });
      (series[a.id] ??= []).push({ n, us: queryUs });
      row.push({
        id: a.id,
        name: a.name,
        build: a.build,
        query: a.query,
        queryUs,
        buildMs,
        work: checked / queries.length,
        workUnit: 'places checked',
        matches,
        inUse: a.inUse,
        how: a.how,
        effect: a.effect,
      });
      await breathe();
    }
    atLargest = row;
    onRow?.(n);
  }
  return { results: atLargest, series };
}
