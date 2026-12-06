import type { PlaceDetails } from '../types';
import { HOPE_COMMONS_NEWS } from '../sources';

const details: PlaceDetails = {
  about:
    'Mainfare is URI’s all-you-care-to-eat dining hall inside Hope Commons, with about 600 seats. When it opened it had ' +
    'two salad bars, cook-to-order Asian and pasta stations, and deli, burger and home-style stations.',
  address: 'Hope Commons, 19 Butterfield Road, Kingston, RI 02881',
  built: '2007',
  highlights: ['Meal plans accepted', 'Check URI Dining for this semester’s hours'],
  sources: [HOPE_COMMONS_NEWS, { label: 'URI Dining', url: 'https://www.uri.edu/campus-life/dining/' }],
};

export default details;
