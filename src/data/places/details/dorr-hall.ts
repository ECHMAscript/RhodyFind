import type { PlaceDetails } from '../types';

// From the hall's URI Housing page, read Dec 6, 2026.
const details: PlaceDetails = {
  about:
    'Dorr Hall is a URI residence hall for returning students. It is known for its programs and events, and its main lounge is the place to meet up.',
  address: 'Complex Road, Kingston, RI 02881',
  accessibility: 'Elevator: no; wheelchair accessible: no (URI Housing)',
  facts: [
    { label: 'Hall type', value: 'Cluster' },
    { label: 'Rooms', value: 'Singles 9′ × 11′, doubles 15′ × 14′' },
    { label: 'Air conditioning', value: 'No' },
    { label: 'Laundry', value: 'First floor' },
  ],
  highlights: ['Residents clean their own bathrooms'],
  sources: [
    { label: 'URI Housing: Dorr Hall', url: 'https://web.uri.edu/housing/dorr-hall/' },
    { label: 'OpenStreetMap (street)', url: 'https://www.openstreetmap.org/' },
  ],
};

export default details;
