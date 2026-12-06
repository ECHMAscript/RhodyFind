import type { PlaceDetails } from '../types';

// From the hall's URI Housing page, read Dec 6, 2026.
const details: PlaceDetails = {
  about:
    'Peck Hall is a URI residence hall for both first-year and returning students, home to about 130 students. It is one of four halls around Hope Commons.',
  address: 'Butterfield Road, Kingston, RI 02881',
  accessibility: 'Elevator: yes; wheelchair accessible: yes (URI Housing)',
  facts: [
    { label: 'Residents', value: 'About 130' },
    { label: 'Hall type', value: 'Traditional (corridor style)' },
    { label: 'Rooms', value: 'Singles 8′ × 15′, doubles 12′ × 15′' },
    { label: 'Air conditioning', value: 'No' },
    { label: 'Laundry', value: 'Lower level' },
  ],
  sources: [
    { label: 'URI Housing: Peck Hall', url: 'https://web.uri.edu/housing/peck-hall/' },
    { label: 'OpenStreetMap (street)', url: 'https://www.openstreetmap.org/' },
  ],
};

export default details;
