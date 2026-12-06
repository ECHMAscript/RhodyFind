import type { PlaceDetails } from '../types';

// From the hall's URI Housing page, read Dec 6, 2026.
const details: PlaceDetails = {
  about: 'Eddy Hall is a URI residence hall for returning students.',
  address: 'Complex Road, Kingston, RI 02881',
  accessibility: 'Elevator: yes; wheelchair accessible: yes (URI Housing)',
  facts: [
    { label: 'Hall type', value: 'Suites' },
    { label: 'Rooms', value: 'Singles 11.5′ × 13′, doubles 20′ × 13′, in suites' },
    { label: 'Air conditioning', value: 'Yes' },
    { label: 'Laundry', value: 'Lower level' },
  ],
  highlights: ['Residents clean their own bathrooms'],
  sources: [
    { label: 'URI Housing: Eddy Hall', url: 'https://web.uri.edu/housing/eddy-hall/' },
    { label: 'OpenStreetMap (street)', url: 'https://www.openstreetmap.org/' },
  ],
};

export default details;
