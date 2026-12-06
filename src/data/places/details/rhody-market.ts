import type { PlaceDetails } from '../types';
import { HOPE_COMMONS_NEWS } from '../sources';

const details: PlaceDetails = {
  about:
    'Rhody Market is a small late-night café and bistro on the upper level of Hope Commons, with coffee, pizza, ' +
    'smoothies and frozen treats. It is one of URI’s award-winning retail dining spots.',
  address: 'Hope Commons, 19 Butterfield Road, Kingston, RI 02881',
  highlights: ['Grab-and-go meals', 'Check URI Dining for this semester’s hours'],
  sources: [HOPE_COMMONS_NEWS, { label: 'URI Dining', url: 'https://www.uri.edu/campus-life/dining/' }],
};

export default details;
