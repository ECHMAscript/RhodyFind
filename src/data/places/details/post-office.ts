import type { PlaceDetails } from '../types';
import { OSM } from '../sources';

const details: PlaceDetails = {
  about: 'The Kingston branch of the U.S. Postal Service, close to campus.',
  address: '101 Briar Lane, Kingston, RI 02881',
  highlights: ['Check usps.com for hours'],
  sources: [{ label: 'USPS: Find locations', url: 'https://tools.usps.com/locations/' }, OSM],
};

export default details;
