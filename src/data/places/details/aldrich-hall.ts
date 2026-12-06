import type { PlaceDetails } from '../types';

// From the hall's URI Housing page, read Dec 6, 2026.
const details: PlaceDetails = {
  about:
    'Aldrich Hall is a URI residence hall for returning students. It is built as three towers, with semi-private communities on each of its four floors.',
  address: 'Butterfield Road, Kingston, RI 02881',
  accessibility: 'Elevator: no; wheelchair accessible: no (URI Housing)',
  facts: [
    { label: 'Hall type', value: 'Cluster' },
    { label: 'Rooms', value: 'Singles 9′ × 11′, doubles 15′ × 14′' },
    { label: 'Air conditioning', value: 'No' },
    { label: 'Laundry', value: 'First floor' },
  ],
  highlights: ['Residents clean their own bathrooms'],
  sources: [
    { label: 'URI Housing: Aldrich Hall', url: 'https://web.uri.edu/housing/aldrich-hall/' },
    { label: 'OpenStreetMap (street)', url: 'https://www.openstreetmap.org/' },
  ],
};

export default details;
