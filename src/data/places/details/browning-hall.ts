import type { PlaceDetails } from '../types';

// From the hall's URI Housing page, read Dec 6, 2026.
const details: PlaceDetails = {
  about: 'Browning Hall is a URI residence hall for first-year students, home to about 300 students.',
  address: 'Butterfield Road, Kingston, RI 02881',
  accessibility: 'Elevator: yes; wheelchair accessible: yes (URI Housing)',
  facts: [
    { label: 'Residents', value: 'About 300' },
    { label: 'Hall type', value: 'Traditional (corridor style)' },
    { label: 'Rooms', value: 'Doubles and triples, 15.5′ × 14′' },
    { label: 'Air conditioning', value: 'No' },
    { label: 'Laundry', value: 'Lower level' },
  ],
  sources: [
    { label: 'URI Housing: Browning Hall', url: 'https://web.uri.edu/housing/browning-hall/' },
    { label: 'OpenStreetMap (street)', url: 'https://www.openstreetmap.org/' },
  ],
};

export default details;
