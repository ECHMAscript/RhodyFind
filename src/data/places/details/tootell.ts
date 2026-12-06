import type { PlaceDetails } from '../types';
import { OSM } from '../sources';

const details: PlaceDetails = {
  about:
    'The Tootell Aquatic Center holds URI’s pool. It is part of the Tootell Physical Education Center, which the Ryan ' +
    'Center adjoins at one corner, next to Keaney Gymnasium and Mackal Field House.',
  address: '105 Keaney Road, Kingston, RI 02881',
  sources: [
    { label: 'Wikipedia: Ryan Center', url: 'https://en.wikipedia.org/wiki/Ryan_Center' },
    { label: 'URI Campus Rec', url: 'https://web.uri.edu/campusrec/' },
    OSM,
  ],
};

export default details;
