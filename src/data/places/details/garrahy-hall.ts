import type { PlaceDetails } from '../types';

// From the hall's URI Housing page, read Dec 6, 2026.
const details: PlaceDetails = {
  about:
    'Garrahy Hall is a URI residence hall for returning students. It is one of the three halls of North Woods, a quieter corner of campus.',
  address: 'Flagg Road, Kingston, RI 02881',
  accessibility: 'Elevator: yes; wheelchair accessible: yes (URI Housing)',
  facts: [
    { label: 'Hall type', value: 'Apartments' },
    { label: 'Rooms', value: 'Single bedrooms, 11.5′ × 13′, with full XL beds' },
    { label: 'Air conditioning', value: 'Yes' },
    { label: 'Laundry', value: 'Lower level' },
  ],
  highlights: ['Kitchens with appliances and living rooms'],
  sources: [
    { label: 'URI Housing: Garrahy Hall', url: 'https://web.uri.edu/housing/garrahy-hall/' },
    { label: 'OpenStreetMap (street)', url: 'https://www.openstreetmap.org/' },
  ],
};

export default details;
