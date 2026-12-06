import type { PlaceDetails } from '../types';

// From the hall's URI Housing page, read Dec 6, 2026.
const details: PlaceDetails = {
  about:
    'Weldin Hall is a URI residence hall for first-year students, home to about 330 students. Its floor plan is designed to bring first-year residents together.',
  address: 'Campus Avenue, Kingston, RI 02881',
  accessibility: 'Elevator: yes; wheelchair accessible: yes (URI Housing)',
  facts: [
    { label: 'Residents', value: 'About 330' },
    { label: 'Hall type', value: 'Traditional (corridor style)' },
    { label: 'Rooms', value: 'Doubles and triples, 15.5′ × 14′' },
    { label: 'Air conditioning', value: 'Yes' },
    { label: 'Laundry', value: 'On every floor' },
  ],
  sources: [
    { label: 'URI Housing: Weldin Hall', url: 'https://web.uri.edu/housing/weldin-hall/' },
    { label: 'OpenStreetMap (street)', url: 'https://www.openstreetmap.org/' },
  ],
};

export default details;
