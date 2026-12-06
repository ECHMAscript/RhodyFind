import type { PlaceDetails } from '../types';

// From the hall's URI Housing page, read Dec 6, 2026.
const details: PlaceDetails = {
  about:
    'Heathman Hall is a URI residence hall for first-year students. It is one of the three halls of North Woods, a quieter corner of campus, with private bathrooms.',
  address: 'Butterfield Road, Kingston, RI 02881',
  accessibility: 'Elevator: no; wheelchair accessible: no (URI Housing)',
  facts: [
    { label: 'Hall type', value: 'Semi-suite' },
    { label: 'Air conditioning', value: 'No' },
    { label: 'Laundry', value: 'Lower level' },
  ],
  sources: [
    { label: 'URI Housing: Heathman Hall', url: 'https://web.uri.edu/housing/heathman-hall/' },
    { label: 'OpenStreetMap (street)', url: 'https://www.openstreetmap.org/' },
  ],
};

export default details;
