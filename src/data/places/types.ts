import type { ImageSourcePropType } from 'react-native';
import type { ParkingInfo } from '../parking';

export type Source = { label: string; url?: string };

/**
 * What the "Learn more" page shows for a place. Every fact here comes from a
 * listed source; anything not confirmed is left out (undefined) and the page
 * shows it as "Not confirmed yet" rather than guessing.
 */
export type PlaceDetails = {
  /** A few sentences about the building. */
  about: string;
  address: string;
  /** e.g. "1961" */
  built?: string;
  /** Total number of floors. */
  floors?: string;
  /** Where the classrooms are, e.g. "2nd and 3rd floors". */
  classrooms?: string;
  bathrooms?: string;
  /** Elevators, accessible entrances. */
  accessibility?: string;
  /** Other things worth knowing (auditorium, lobby features). */
  highlights?: string[];
  /** A photo of the building: require('@/assets/places/<id>.jpg'). */
  photo?: ImageSourcePropType;
  photoCredit?: string;
  /** Where the photo's author and license are listed. */
  photoCreditUrl?: string;
  /** Where to see a photo when the app can't show one (no license to copy it). */
  photoLink?: { label: string; url: string };
  /** More photos, shown as a strip under the main one (inside the place, the menu, ...). */
  gallery?: { source: ImageSourcePropType; caption: string }[];
  /** For businesses and services. */
  hours?: string;
  phone?: string;
  website?: string;
  /** A dedicated guide page for the place (e.g. Health Services). */
  guide?: { label: string; href: '/health' };
  /** For a parking lot: who can park, rates and how to pay. */
  parking?: ParkingInfo;
  /** More at-a-glance facts, shown as tiles (residents, room sizes, air conditioning...). */
  facts?: { label: string; value: string }[];
  /** Where each fact came from; `url` is left out for things checked in person. */
  sources: Source[];
};

/** One photo of a place, with what's needed to show it well before it loads. */
export type PlacePhoto = {
  source: ImageSourcePropType;
  /** A smaller copy for thumbnails and phones, when there is one. */
  small?: ImageSourcePropType;
  /** Width / height, so the page saves the right space before the photo arrives. */
  aspect?: number;
  /** The photo's average color, shown while it loads. */
  color?: string;
  caption?: string;
  /** "Kenneth C. Zirkel, CC BY-SA 4.0" */
  credit?: string;
  /** Where the photo's author and license are listed. */
  url?: string;
};
