import { ALSO_CLASSES, EMPORIUM_IDS } from './campusBuildings';
import { PLACES, type CampusLocation, type IconName } from './locations';

/**
 * What the map shows. Campus has well over a hundred places, too many pins at
 * once, so the map shows a few highlights and a filter picks a kind.
 */
export type MapLayer = 'highlights' | 'classes' | 'dorms' | 'offices' | 'other' | 'parking' | 'all';

const OTHER = new Set(['dining', 'store', 'recreation', 'worship', 'health', 'landmark', 'library']);

export const MAP_LAYERS: { id: MapLayer; label: string; hint: string; icon: IconName; shows: (p: CampusLocation) => boolean }[] = [
  {
    id: 'highlights',
    label: 'Highlights',
    hint: 'Main spots, the Emporium and the mosque',
    icon: 'star',
    shows: (p) =>
      !!p.major || EMPORIUM_IDS.has(p.id) || p.id === 'masjid-al-huda' || p.id === 'health-services' || p.category === 'library',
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
