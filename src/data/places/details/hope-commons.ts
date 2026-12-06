import type { PlaceDetails } from '../types';
import { HOPE_COMMONS_NEWS } from '../sources';

// ------------------------------------------------------------------- Dining
const details: PlaceDetails = {
  about:
    'Hope Commons is a two-story dining building in the heart of the residence halls, opened in 2007. It replaced the ' +
    'old Hope and Roger Williams dining halls, and holds the Mainfare dining hall and the Rhody Market café.',
  address: '19 Butterfield Road, Kingston, RI 02881',
  built: '2007',
  floors: '2',
  highlights: ['About 47,000 square feet', 'Mainfare: about 600 seats', 'Rhody Market late-night café upstairs'],
  sources: [HOPE_COMMONS_NEWS, { label: 'URI Dining', url: 'https://www.uri.edu/campus-life/dining/' }],
};

export default details;
