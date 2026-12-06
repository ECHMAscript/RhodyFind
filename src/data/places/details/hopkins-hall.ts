import type { PlaceDetails } from '../types';

// From the hall's URI Housing page, read Dec 6, 2026.
const details: PlaceDetails = {
  about:
    'Hopkins Hall is a URI residence hall for returning students, home to about 150 students. Each suite of four rooms shares two bathrooms.',
  address: 'Butterfield Road, Kingston, RI 02881',
  accessibility: 'Elevator: no; wheelchair accessible: no (URI Housing)',
  facts: [
    { label: 'Residents', value: 'About 150' },
    { label: 'Hall type', value: 'Suites in three towers' },
    { label: 'Rooms', value: 'Suites of four rooms; singles 9′ × 11′, doubles 15′ × 14′' },
    { label: 'Air conditioning', value: 'No' },
    { label: 'Laundry', value: 'First floor' },
  ],
  sources: [
    { label: 'URI Housing: Hopkins Hall', url: 'https://web.uri.edu/housing/hopkins-hall/' },
    { label: 'OpenStreetMap (street)', url: 'https://www.openstreetmap.org/' },
  ],
};

export default details;
