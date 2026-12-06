import type { PlaceDetails } from '../types';

// From the hall's URI Housing page, read Dec 6, 2026.
const details: PlaceDetails = {
  about:
    'Brookside Hall is a URI residence hall for returning students, home to about 500 students. It stands beside White Horn Brook, a 203,000-square-foot building of apartment suites.',
  address: 'Kingston campus, Kingston, RI 02881',
  accessibility: 'Elevator: yes; wheelchair accessible: yes (URI Housing)',
  facts: [
    { label: 'Residents', value: 'About 500' },
    { label: 'Hall type', value: 'Apartment suites' },
    { label: 'Rooms', value: 'Suites of four or six single bedrooms' },
    { label: 'Air conditioning', value: 'Yes' },
    { label: 'Laundry', value: 'First floor' },
  ],
  highlights: ['A full kitchen in every suite', 'Brookside Bistro, a 40-seat café, is in the building'],
  sources: [{ label: 'URI Housing: Brookside Hall', url: 'https://web.uri.edu/housing/brookside/' }],
};

export default details;
