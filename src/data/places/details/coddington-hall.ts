import type { PlaceDetails } from '../types';

// From the hall's URI Housing page, read Dec 6, 2026.
const details: PlaceDetails = {
  about:
    'Coddington Hall is a URI residence hall for returning students. It is built as five towers, with semi-private communities on each of its four floors.',
  address: 'Complex Road, Kingston, RI 02881',
  accessibility: 'Elevator: no; wheelchair accessible: no (URI Housing)',
  facts: [
    { label: 'Hall type', value: 'Towers with semi-private communities' },
    { label: 'Rooms', value: 'Singles 9′ × 11′, doubles 15′ × 14′' },
    { label: 'Air conditioning', value: 'No' },
    { label: 'Laundry', value: 'Lower level' },
  ],
  highlights: ['Residents clean their own bathrooms'],
  sources: [
    { label: 'URI Housing: Coddington Hall', url: 'https://web.uri.edu/housing/coddington-hall/' },
    { label: 'OpenStreetMap (street)', url: 'https://www.openstreetmap.org/' },
  ],
};

export default details;
