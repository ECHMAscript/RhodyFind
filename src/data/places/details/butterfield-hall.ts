import type { PlaceDetails } from '../types';

// From the hall's URI Housing page, read Dec 6, 2026.
const details: PlaceDetails = {
  about: 'Butterfield Hall is a URI residence hall for first-year students, home to about 250 students.',
  address: 'Butterfield Road, Kingston, RI 02881',
  accessibility: 'Elevator: yes; wheelchair accessible: yes (URI Housing)',
  facts: [
    { label: 'Residents', value: 'About 250' },
    { label: 'Hall type', value: 'Traditional (corridor style)' },
    { label: 'Rooms', value: 'Doubles and triples, 15.5′ × 14′' },
    { label: 'Air conditioning', value: 'No' },
    { label: 'Laundry', value: 'Lower level' },
  ],
  highlights: ['An upper-level lounge opens onto an outdoor roof deck', 'LEED Silver certified'],
  sources: [
    { label: 'URI Housing: Butterfield Hall', url: 'https://web.uri.edu/housing/butterfield-hall/' },
    { label: 'OpenStreetMap (street)', url: 'https://www.openstreetmap.org/' },
  ],
};

export default details;
