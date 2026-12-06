// Every place's photos, in one place. The main photo of each place is always
// available (thumbnails in lists and on the map need it right away); a page's
// gallery adds the photos in its details file.
import type { ImageSourcePropType } from 'react-native';
import { LOCATION_BY_ID } from '../locations';
import { PHOTOS, type Photo } from '../photos';
import { COMMONS_PHOTOS } from './commonsPhotos';
import type { PlaceDetails, PlacePhoto } from './types';

const fromPhoto = (p: Photo, caption?: string): PlacePhoto => ({ source: p.source, credit: p.credit, url: p.url, caption });

// Free-license photos of buildings already in the app (credits in data/photos.ts).
const BUILDING_PHOTOS: Record<string, PlacePhoto> = {
  quad: fromPhoto(PHOTOS.quad),
  'green-hall': fromPhoto(PHOTOS.greenHall),
  carothers: fromPhoto(PHOTOS.carothers),
  'memorial-union': fromPhoto(PHOTOS.memorialUnion),
  washburn: fromPhoto(PHOTOS.washburn, 'Washburn Hall (right) and East Hall'),
  'east-hall': fromPhoto(PHOTOS.washburn, 'East Hall (left) and Washburn Hall'),
  'engineering-quad': fromPhoto(PHOTOS.engineering),
  edwards: fromPhoto(PHOTOS.edwards1928, 'Edwards Hall in 1928'),
};

// The front of each business the RhodyFind team photographed (galleries are in their details).
const OWN_PHOTOS: Record<string, ImageSourcePropType> = {
  'taste-of-korea': require('../../../assets/places/taste-of-korea-front.webp'),
  'high-1': require('../../../assets/places/high-1-front.webp'),
  'albies-place': require('../../../assets/places/albies-front.jpg'),
  'masjid-al-huda': require('../../../assets/places/masjid-al-huda-entrance.webp'),
  emporium: require('../../../assets/places/high-1-seating.webp'),
};

/** A place's main photo, without loading its details: its own, or for a restroom or printer, its building's. */
export function heroPhoto(id: string): PlacePhoto | undefined {
  const own = BUILDING_PHOTOS[id] ?? COMMONS_PHOTOS[id]?.[0] ?? (OWN_PHOTOS[id] && { source: OWN_PHOTOS[id] });
  if (own) return own;
  const building = LOCATION_BY_ID[id]?.building;
  return building ? heroPhoto(building) : undefined;
}

/** For lists and thumbnails. */
export const placePhoto = (id: string): ImageSourcePropType | undefined => heroPhoto(id)?.source;

/** Every photo for a place's page: the details' own gallery first, then building and Commons photos. */
export function placePhotos(id: string, details?: PlaceDetails): PlacePhoto[] {
  const out: PlacePhoto[] = [];
  const seen = new Set<unknown>();
  const add = (p: PlacePhoto) => {
    if (seen.has(p.source)) return;
    seen.add(p.source);
    out.push(p);
  };
  if (details?.gallery?.length) {
    for (const g of details.gallery)
      add({ source: g.source, caption: g.caption, credit: details.photoCredit, url: details.photoCreditUrl });
  } else if (details?.photo) {
    add({ source: details.photo, credit: details.photoCredit, url: details.photoCreditUrl });
  }
  if (BUILDING_PHOTOS[id]) add(BUILDING_PHOTOS[id]);
  for (const p of COMMONS_PHOTOS[id] ?? []) add(p);
  if (!out.length && OWN_PHOTOS[id]) add({ source: OWN_PHOTOS[id] });
  return out;
}
