import { ALSO_CLASSES, EMPORIUM_IDS } from './campusBuildings';
import { haversineMeters } from '@/lib/geo';
import { PLACES, type CampusLocation, type IconName } from './locations';

/**
 * What the map shows. Campus has well over a hundred places, too many pins at
 * once, so the map shows a spread-out mix and a filter picks a kind.
 */
export type MapLayer = 'campus' | 'classes' | 'dorms' | 'offices' | 'other' | 'parking' | 'all';

const OTHER = new Set(['dining', 'store', 'recreation', 'worship', 'health', 'landmark', 'library']);

// The default view: a mix of places spread across campus, so the map is full
// without pins piling up. Always in: the main spots, the Emporium, the mosque
// and Health Services. Then, taking turns, buildings that hold classes, places
// to eat and offices, in a fixed shuffled order (the same every visit), each
// kept only if no pin already chosen is closer than MIN_GAP_M. Gyms and shops
// fill in last.
const MIN_GAP_M = 55;
const isClasses = (p: CampusLocation) => p.category === 'academic' || p.category === 'library';
const isOffice = (p: CampusLocation) => p.category === 'office' && p.icon !== 'account-group';

function shuffled<T>(xs: T[], seed: number): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    seed = (seed * 16807) % 2147483647;
    const j = seed % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function campusMix(): Set<string> {
  const chosen: CampusLocation[] = PLACES.filter(
    (p) => p.major || EMPORIUM_IDS.has(p.id) || p.id === 'masjid-al-huda' || p.id === 'health-services',
  );
  const room = (p: CampusLocation) => chosen.every((c) => haversineMeters(c, p) >= MIN_GAP_M);
  const rest = PLACES.filter((p) => !chosen.includes(p));
  // Dining halls go first among the food, ahead of the cafés beside them.
  const halls = (p: CampusLocation) => (/dining hall/i.test(p.subtitle) ? 0 : 1);
  const turns = [rest.filter(isClasses), rest.filter((p) => p.category === 'dining'), rest.filter(isOffice)]
    .map((l, i) => shuffled(l, 7 + i))
    .map((l, i) => (i === 1 ? [...l].sort((a, b) => halls(a) - halls(b)) : l));
  for (let i = 0; turns.some((t) => i < t.length); i++) for (const t of turns) if (t[i] && room(t[i])) chosen.push(t[i]);
  for (const p of shuffled(
    rest.filter((p) => p.category === 'recreation' || p.category === 'store'),
    3,
  ))
    if (room(p)) chosen.push(p);
  return new Set(chosen.map((p) => p.id));
}

const CAMPUS_MIX = campusMix();

export const MAP_LAYERS: { id: MapLayer; label: string; hint: string; icon: IconName; shows: (p: CampusLocation) => boolean }[] = [
  {
    id: 'campus',
    label: 'Campus places',
    hint: 'A mix of classes, food and offices',
    icon: 'map-marker-multiple',
    shows: (p) => CAMPUS_MIX.has(p.id),
  },
  {
    id: 'classes',
    label: 'Classes',
    hint: 'Buildings that hold classes',
    icon: 'school',
    shows: (p) => p.category === 'academic' || ALSO_CLASSES.has(p.id),
  },
  { id: 'dorms', label: 'Dorms', hint: 'Residence halls', icon: 'bed', shows: (p) => p.category === 'residence' },
  {
    id: 'offices',
    label: 'Offices & clubs',
    hint: 'Administration, student life, Greek houses',
    icon: 'office-building',
    shows: (p) => p.category === 'office' || p.id === 'memorial-union',
  },
  {
    id: 'other',
    label: 'Other places',
    hint: 'Food, shops, gyms, health, worship',
    icon: 'silverware-fork-knife',
    shows: (p) => OTHER.has(p.category),
  },
  { id: 'parking', label: 'Parking', hint: 'Every lot, colored by who can park', icon: 'parking', shows: (p) => p.category === 'parking' },
  { id: 'all', label: 'Everything', hint: 'Every place at once', icon: 'map-marker-multiple', shows: () => true },
];

export const LAYER_BY_ID = Object.fromEntries(MAP_LAYERS.map((l) => [l.id, l])) as Record<MapLayer, (typeof MAP_LAYERS)[number]>;

/** The places a layer shows, worked out once each. */
const cache = new Map<MapLayer, CampusLocation[]>();
export function layerPlaces(layer: MapLayer): CampusLocation[] {
  let list = cache.get(layer);
  if (!list) cache.set(layer, (list = PLACES.filter(LAYER_BY_ID[layer].shows)));
  return list;
}
