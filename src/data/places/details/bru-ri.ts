import type { PlaceDetails } from '../types';
import { OSM } from '../sources';

const details: PlaceDetails = {
  about: 'Bru Coffee Bar is a coffee shop in Kingston near campus, known for its breakfast sandwiches.',
  address: '56 Fortin Road, Kingston, RI 02881',
  highlights: ['Listed hours: 8 a.m.–4 p.m. (call ahead to check)'],
  sources: [{ label: 'Wanderlog: Bru Coffee Bar', url: 'https://wanderlog.com/place/details/10645478/bru-coffee-bar' }, OSM],
};

export default details;
