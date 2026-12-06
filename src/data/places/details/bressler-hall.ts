import type { PlaceDetails } from '../types';

// From the hall's URI Housing page, read Dec 6, 2026.
const details: PlaceDetails = {
  about: 'Bressler Hall is a URI residence hall for first-year students, home to about 270 students.',
  address: 'Campus Avenue, Kingston, RI 02881',
  accessibility: 'Elevator: no; wheelchair accessible: no (URI Housing)',
  facts: [
    { label: 'Residents', value: 'About 270' },
    { label: 'Hall type', value: 'Traditional (corridor style)' },
    { label: 'Rooms', value: 'Doubles and triples, 15.5′ × 14′' },
    { label: 'Air conditioning', value: 'No' },
    { label: 'Laundry', value: 'Lower level' },
  ],
  highlights: ['Two large study lounges'],
  sources: [
    { label: 'URI Housing: Bressler Hall', url: 'https://web.uri.edu/housing/bressler-hall/' },
    { label: 'OpenStreetMap (street)', url: 'https://www.openstreetmap.org/' },
  ],
};

export default details;
