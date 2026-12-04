// Outlines of the buildings that have a pin on the map, from OpenStreetMap,
// into src/data/buildingFootprints.json. The Shuttle page uses them to tell
// when you're inside one of those buildings.
//
//   npm run build:footprints

import { PLACES } from '../src/data/locations';

type Pt = { lat: number; lon: number };
const OUT = new URL('../src/data/buildingFootprints.json', import.meta.url);
// Campus and the Emporium, with room to spare.
const BBOX = [41.474, -71.548, 41.498, -71.512];
// A pin this close to a building's edge, outside it, still belongs to it (pins sit on entrances or roofs' centers).
const NEAR_M = 20;

const query = `[out:json][timeout:60];(way["building"](${BBOX.join(',')});relation["building"](${BBOX.join(',')}););out geom;`;

const M_LAT = 110540;
const kx = 111320 * Math.cos((41.4865 * Math.PI) / 180);

function inside(p: { lat: number; lng: number }, ring: Pt[]) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (a.lat > p.lat !== b.lat > p.lat && p.lng < ((b.lon - a.lon) * (p.lat - a.lat)) / (b.lat - a.lat) + a.lon) hit = !hit;
  }
  return hit;
}

function edgeMeters(p: { lat: number; lng: number }, ring: Pt[]) {
  let best = Infinity;
  for (let i = 1; i < ring.length; i++) {
    const ax = (ring[i - 1].lon - p.lng) * kx;
    const ay = (ring[i - 1].lat - p.lat) * M_LAT;
    const bx = (ring[i].lon - p.lng) * kx;
    const by = (ring[i].lat - p.lat) * M_LAT;
    const dx = bx - ax;
    const dy = by - ay;
    const l = dx * dx + dy * dy;
    const k = l ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l)) : 0;
    best = Math.min(best, Math.hypot(ax + dx * k, ay + dy * k));
  }
  return best;
}

(async () => {
  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'User-Agent': 'RhodyFind footprint builder', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `data=${encodeURIComponent(query)}`,
  });
  if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
  const { elements } = (await res.json()) as {
    elements: { type: string; geometry?: Pt[]; members?: { role: string; geometry?: Pt[] }[] }[];
  };
  // Every outer ring of every building.
  const rings: Pt[][] = [];
  for (const e of elements) {
    if (e.type === 'way' && e.geometry && e.geometry.length >= 4) rings.push(e.geometry);
    if (e.type === 'relation')
      for (const m of e.members ?? []) if (m.role === 'outer' && m.geometry && m.geometry.length >= 4) rings.push(m.geometry);
  }

  const out: Record<string, [number, number][]> = {};
  const missing: string[] = [];
  for (const place of PLACES) {
    // Outdoor places (lots, fields, the Quad) aren't buildings.
    if (['parking', 'landmark'].includes(place.category) && !/hall|center|union|building/i.test(place.name)) continue;
    let ring = rings.find((r) => inside(place, r));
    if (!ring) {
      let best = NEAR_M;
      for (const r of rings) {
        const d = edgeMeters(place, r);
        if (d < best) [best, ring] = [d, r];
      }
    }
    if (!ring) {
      missing.push(place.name);
      continue;
    }
    out[place.id] = ring.map((p) => [+p.lat.toFixed(6), +p.lon.toFixed(6)]);
  }

  // (Imported by name at run time: the app's type setup has no Node types.)
  const fs: { writeFileSync: (path: URL, data: string) => void } = await import('node:fs' as string);
  fs.writeFileSync(OUT, `${JSON.stringify(out)}\n`);
  console.log(`${Object.keys(out).length} buildings outlined, ${rings.length} buildings in the area.`);
  if (missing.length) console.log(`No outline for: ${missing.join(', ')}`);
})();
