import type { PlaceDetails } from '../types';

// From the hall's URI Housing page, read Dec 6, 2026.
const details: PlaceDetails = {
  about:
    'Hillside Hall is a URI residence hall for first-year students, home to about 600 students. It has a five-story wing and a four-story wing.',
  address: 'Campus Avenue, Kingston, RI 02881',
  accessibility: 'Elevator: yes; wheelchair accessible: yes (URI Housing)',
  facts: [
    { label: 'Residents', value: 'About 600' },
    { label: 'Hall type', value: 'Traditional (corridor style)' },
    { label: 'Rooms', value: 'Doubles and triples, 11.5′ × 13′' },
    { label: 'Air conditioning', value: 'No (27 study lounges are air-conditioned)' },
    { label: 'Laundry', value: 'Lower level' },
  ],
  highlights: ['27 air-conditioned study lounges', 'LEED certified'],
  sources: [
    { label: 'URI Housing: Hillside Hall', url: 'https://web.uri.edu/housing/hillside/' },
    { label: 'OpenStreetMap (street)', url: 'https://www.openstreetmap.org/' },
  ],
};

export default details;
