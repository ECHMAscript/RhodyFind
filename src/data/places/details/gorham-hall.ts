import type { PlaceDetails } from '../types';

// From the hall's URI Housing page, read Dec 6, 2026.
const details: PlaceDetails = {
  about:
    'Gorham Hall is a URI residence hall for first-year students. Instead of hallway bathrooms, each pair of joined rooms shares its own.',
  address: 'Complex Road, Kingston, RI 02881',
  accessibility: 'Elevator: no; wheelchair accessible: no (URI Housing)',
  facts: [
    { label: 'Hall type', value: 'Semi-suite' },
    { label: 'Rooms', value: 'Doubles and triples, 11.5′ × 13′' },
    { label: 'Air conditioning', value: 'No' },
    { label: 'Laundry', value: 'Lower level' },
  ],
  sources: [
    { label: 'URI Housing: Gorham Hall', url: 'https://web.uri.edu/housing/gorham-hall/' },
    { label: 'OpenStreetMap (street)', url: 'https://www.openstreetmap.org/' },
  ],
};

export default details;
