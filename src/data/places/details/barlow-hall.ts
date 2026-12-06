import type { PlaceDetails } from '../types';

// From the hall's URI Housing page, read Dec 6, 2026.
const details: PlaceDetails = {
  about: 'Barlow Hall is a URI residence hall for first-year students, home to over 300 students.',
  address: 'Campus Avenue, Kingston, RI 02881',
  accessibility: 'Elevator: yes; wheelchair accessible: yes (URI Housing)',
  facts: [
    { label: 'Residents', value: 'Over 300' },
    { label: 'Hall type', value: 'Traditional (corridor style)' },
    { label: 'Rooms', value: 'Doubles and triples, 15.5′ × 14′' },
    { label: 'Air conditioning', value: 'Yes' },
    { label: 'Laundry', value: 'On every floor' },
  ],
  sources: [
    { label: 'URI Housing: Barlow Hall', url: 'https://web.uri.edu/housing/barlow-hall/' },
    { label: 'OpenStreetMap (street)', url: 'https://www.openstreetmap.org/' },
  ],
};

export default details;
