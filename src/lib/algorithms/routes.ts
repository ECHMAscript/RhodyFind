// Five ways to find the shortest walk between two points, all run on the real
// campus path network (the one the map routes on), for the same start and end
// points. The map uses A*. Here every method finds the shortest walk by
// distance, so their answers can be checked against each other exactly.
import { campusGraph, FOOT, type Graph } from '@/lib/routing/graph';
import { MinHeap } from '@/lib/routing/MinHeap';
import { breathe, seeded, timeUs, type AlgoResult } from './common';

type Answer = { meters: number; work: number };

const walkable = (g: Graph, e: number) => (g.edgeFlags[e] & FOOT) !== 0;

/** 1. Bellman–Ford: relax every path segment, over and over, until nothing improves. O(V·E). */
function bellmanFord(g: Graph, s: number, t: number): Answer {
  const dist = new Float64Array(g.nodeCount).fill(Infinity);
  dist[s] = 0;
  let work = 0;
  for (let round = 0; round < g.nodeCount - 1; round++) {
    let changed = false;
    for (let e = 0; e < g.edgeCount; e++) {
      if (!walkable(g, e)) continue;
      const a = g.edgeA[e];
      const b = g.edgeB[e];
      const w = g.edgeLength[e];
      work += 2;
      if (dist[a] + w < dist[b]) {
        dist[b] = dist[a] + w;
        changed = true;
      }
      if (dist[b] + w < dist[a]) {
        dist[a] = dist[b] + w;
        changed = true;
      }
    }
    if (!changed) break;
  }
  return { meters: dist[t], work };
}

/** 2. Dijkstra with a plain list: find the closest unfinished point by scanning them all. O(V²). */
function dijkstraArray(g: Graph, s: number, t: number): Answer {
  const n = g.nodeCount;
  const dist = new Float64Array(n).fill(Infinity);
  const done = new Uint8Array(n);
  dist[s] = 0;
  let work = 0;
  for (;;) {
    let u = -1;
    let best = Infinity;
    for (let i = 0; i < n; i++) {
      if (!done[i] && dist[i] < best) {
        best = dist[i];
        u = i;
      }
    }
    if (u < 0 || u === t) break;
    done[u] = 1;
    work++;
    for (let k = g.adjStart[u]; k < g.adjStart[u + 1]; k++) {
      const e = g.adjEdge[k];
      if (!walkable(g, e)) continue;
      const v = g.adjTarget[k];
      if (dist[u] + g.edgeLength[e] < dist[v]) dist[v] = dist[u] + g.edgeLength[e];
    }
  }
  return { meters: dist[t], work };
}

/** 3. Dijkstra with a min-heap: the closest unfinished point comes off the heap. O((V + E) log V). */
function dijkstraHeap(g: Graph, s: number, t: number, h?: (n: number) => number): Answer {
  const n = g.nodeCount;
  const dist = new Float64Array(n).fill(Infinity);
  const done = new Uint8Array(n);
  const heap = new MinHeap();
  dist[s] = 0;
  heap.push(s, h ? h(s) : 0);
  let work = 0;
  while (heap.size) {
    const u = heap.pop();
    if (done[u]) continue;
    done[u] = 1;
    work++;
    if (u === t) break;
    for (let k = g.adjStart[u]; k < g.adjStart[u + 1]; k++) {
      const e = g.adjEdge[k];
      if (!walkable(g, e)) continue;
      const v = g.adjTarget[k];
      const d = dist[u] + g.edgeLength[e];
      if (d < dist[v]) {
        dist[v] = d;
        heap.push(v, h ? d + h(v) : d);
      }
    }
  }
  return { meters: dist[t], work };
}

/** 4. Bidirectional Dijkstra: search from both ends at once and stop where they meet. Same Big O, about half the work. */
function bidirectional(g: Graph, s: number, t: number): Answer {
  const n = g.nodeCount;
  const dist = [new Float64Array(n).fill(Infinity), new Float64Array(n).fill(Infinity)];
  const done = [new Uint8Array(n), new Uint8Array(n)];
  const heaps = [new MinHeap(), new MinHeap()];
  const top = [0, 0];
  dist[0][s] = 0;
  dist[1][t] = 0;
  heaps[0].push(s, 0);
  heaps[1].push(t, 0);
  let best = s === t ? 0 : Infinity;
  let work = 0;
  while (heaps[0].size && heaps[1].size) {
    // Stop once nothing left can beat the best meeting point found.
    if (top[0] + top[1] >= best) break;
    const side = heaps[0].size <= heaps[1].size ? 0 : 1;
    const u = heaps[side].pop();
    if (done[side][u]) continue;
    done[side][u] = 1;
    top[side] = dist[side][u];
    work++;
    for (let k = g.adjStart[u]; k < g.adjStart[u + 1]; k++) {
      const e = g.adjEdge[k];
      if (!walkable(g, e)) continue;
      const v = g.adjTarget[k];
      const d = dist[side][u] + g.edgeLength[e];
      if (d < dist[side][v]) {
        dist[side][v] = d;
        heaps[side].push(v, d);
      }
      // A path through this edge joins the two searches.
      const through = d + dist[1 - side][v];
      if (through < best) best = through;
    }
  }
  return { meters: best, work };
}

/** 5. A*: Dijkstra that also adds the straight-line distance left, so it heads toward the goal. */
function aStar(g: Graph, s: number, t: number): Answer {
  // Straight-line distance on a flat map (accurate to well under 0.1% across campus), shaved by 0.5% so it never
  // overestimates a path segment's real length, which would let A* miss the shortest route.
  const KY = 110_540 * 0.995;
  const KX = 111_320 * Math.cos((g.lat[t] * Math.PI) / 180) * 0.995;
  const gl = g.lat[t];
  const gn = g.lng[t];
  return dijkstraHeap(g, s, t, (n) => Math.hypot((g.lat[n] - gl) * KY, (g.lng[n] - gn) * KX));
}

export const ROUTE_ALGOS: {
  id: string;
  name: string;
  build: string;
  query: string;
  run: (g: Graph, s: number, t: number) => Answer;
  inUse?: boolean;
  how: string;
  effect: string;
}[] = [
  {
    id: 'bellman',
    name: 'Bellman–Ford',
    build: 'none',
    query: 'O(V · E)',
    run: bellmanFord,
    how: 'Goes over every path segment on campus, again and again, shortening distances until a full pass changes nothing.',
    effect:
      'Correct, and it can handle "negative" costs the map never has, but it does the whole campus many times over for every route: far too slow.',
  },
  {
    id: 'dijkstra-list',
    name: 'Dijkstra (plain list)',
    build: 'none',
    query: 'O(V²)',
    run: dijkstraArray,
    how: 'Grows outward from the start, always finishing the closest point next, found by scanning every point.',
    effect: 'Always right, but finding "the closest point next" by scanning all 5,500 every step makes it slow.',
  },
  {
    id: 'dijkstra-heap',
    name: 'Dijkstra (min-heap)',
    build: 'none',
    query: 'O((V + E) log V)',
    run: dijkstraHeap,
    how: 'The same idea, but a min-heap hands over the closest point instantly.',
    effect: 'Much faster. Still searches in every direction equally, including away from where you’re going.',
  },
  {
    id: 'bidirectional',
    name: 'Bidirectional Dijkstra',
    build: 'none',
    query: 'O((V + E) log V)',
    run: bidirectional,
    how: 'Searches from the start and the destination at the same time, and stops where the two searches meet.',
    effect:
      'Same Big O, and two small circles cover far less than one big one: about half the points. Running two searches at once adds bookkeeping, so it isn’t always faster in practice.',
  },
  {
    id: 'astar',
    name: 'A*',
    build: 'none',
    query: 'O((V + E) log V), far less in practice',
    run: aStar,
    inUse: true,
    how: 'Dijkstra with a compass: each point’s priority adds the straight-line distance still to go, so the search leans toward the destination.',
    effect: 'What the map uses. The same worst case on paper, but it explores a narrow band toward the goal instead of a whole circle.',
  },
];

/** Times each method on the same start/end pairs across campus, and checks they all find the same distance. */
/** How many random walks each method times (enough to even out short and long routes). */
export const ROUTES = 24;

export async function runRouteBench(): Promise<{ results: AlgoResult[]; nodes: number; edges: number }> {
  const g = campusGraph();
  // Points connected to the main walking network (the largest piece).
  const comp = new Int32Array(g.nodeCount).fill(-1);
  let biggest = -1;
  let biggestSize = 0;
  for (let s = 0, c = 0; s < g.nodeCount; s++) {
    if (comp[s] >= 0) continue;
    const stack = [s];
    comp[s] = c;
    let size = 0;
    while (stack.length) {
      const u = stack.pop()!;
      size++;
      for (let k = g.adjStart[u]; k < g.adjStart[u + 1]; k++) {
        if (!walkable(g, g.adjEdge[k])) continue;
        const v = g.adjTarget[k];
        if (comp[v] < 0) {
          comp[v] = c;
          stack.push(v);
        }
      }
    }
    if (size > biggestSize) {
      biggestSize = size;
      biggest = c;
    }
    c++;
  }
  const main: number[] = [];
  for (let i = 0; i < g.nodeCount; i++) if (comp[i] === biggest) main.push(i);
  const rnd = seeded(42);
  const pairs = Array.from(
    { length: ROUTES },
    () => [main[Math.floor(rnd() * main.length)], main[Math.floor(rnd() * main.length)]] as const,
  );
  const truth = pairs.map(([s, t]) => dijkstraHeap(g, s, t).meters);

  const results: AlgoResult[] = [];
  for (const a of ROUTE_ALGOS) {
    const queryUs = timeUs(pairs, ([s, t]) => a.run(g, s, t), 20);
    let work = 0;
    let matches = true;
    pairs.forEach(([s, t], i) => {
      const r = a.run(g, s, t);
      work += r.work;
      if (Math.abs(r.meters - truth[i]) > 1e-6) matches = false;
    });
    results.push({
      id: a.id,
      name: a.name,
      build: a.build,
      query: a.query,
      queryUs,
      work: work / pairs.length,
      workUnit: a.id === 'bellman' ? 'segment checks' : 'points finished',
      matches,
      inUse: a.inUse,
      how: a.how,
      effect: a.effect,
    });
    await breathe();
  }
  const walkEdges = Array.from({ length: g.edgeCount }, (_, e) => e).filter((e) => walkable(g, e)).length;
  return { results, nodes: main.length, edges: walkEdges };
}
