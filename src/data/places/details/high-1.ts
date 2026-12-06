import type { PlaceDetails } from '../types';
import { IN_PERSON_VISIT } from '../sources';

const details: PlaceDetails = {
  about:
    'High 1 ("love at first slice") is a family-owned pizzeria in the Kingston Emporium plaza, next door to Albie’s. ' +
    'Besides pizza by the pie or slice it makes calzones, pastas, homemade gelato, açaí and fruit bowls, Nutella ' +
    'desserts and Nordic waffles. Order at the counter or a self-serve kiosk and eat at the long window counter.',
  address: 'Kingston Emporium plaza, Fortin Road, Kingston, RI 02881',
  hours: 'Sun–Thu 11 a.m.–midnight; Fri–Sat 11 a.m.–2 a.m. (menu board, Nov 2026)',
  phone: '(401) 284-3050',
  website: 'https://www.high1uri.com',
  highlights: [
    'Pizza by the slice, plus a slice-and-soda deal',
    'Homemade gelato, açaí bowls and Nutella treats',
    'Order online at high1uri.com',
    'The plaza lot is for Kingston Emporium customers only (sign outside)',
  ],
  photo: require('../../../../assets/places/high-1-front.webp'),
  photoCredit: 'Photo: RhodyFind team (Nov 2026)',
  gallery: [
    { source: require('../../../../assets/places/high-1-front.webp'), caption: 'Storefront' },
    { source: require('../../../../assets/places/high-1-counter.webp'), caption: 'Order counter and gelato case' },
    { source: require('../../../../assets/places/high-1-menu.webp'), caption: 'Menu board' },
    { source: require('../../../../assets/places/high-1-seating.webp'), caption: 'Window counter seating' },
  ],
  sources: [
    { ...IN_PERSON_VISIT, label: 'Visited by the RhodyFind team (Nov 2026): photos, menu board, hours and phone' },
    { label: 'DoorDash: High 1', url: 'https://page-service.doordash.com/en-GB/store/high-1-24693498' },
    { label: 'High 1 website', url: 'https://www.high1uri.com' },
    {
      label: 'DoorDash: High 1, full menu and prices (read Nov 25, 2026)',
      url: 'https://www.doordash.com/store/high-1-south-kingstown-24693498/',
    },
  ],
};

export default details;
