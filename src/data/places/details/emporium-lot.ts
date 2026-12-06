import type { PlaceDetails } from '../types';
import { URI_EMPORIUM_PARKING, IN_PERSON_VISIT } from '../sources';

const details: PlaceDetails = {
  about:
    'The parking lot in the middle of the Kingston Emporium plaza, in front of its restaurants and shops (Albie\u2019s, ' +
    'High 1, Taste of Korea, CVS and the rest). It\u2019s for Emporium customers while they shop or eat. If you\u2019re ' +
    'parking to go to class or an event, use the paid lot next door or a URI lot instead.',
  address: '99 Fortin Road (Kingston Emporium), Kingston, RI 02881',
  parking: {
    access: 'Emporium customers only, while at the plaza',
    rules: [
      'The sign in the lot says it\u2019s for Kingston Emporium customers only; other cars may be towed.',
      'URI parking permits don\u2019t cover this lot. URI says cars without an Emporium permit risk being ticketed or towed.',
      'Towed? URI says to call Express Towing at 401-732-1000.',
    ],
  },
  photo: require('../../../../assets/places/high-1-seating.webp'),
  photoCredit: 'Photo: RhodyFind team (Nov 2026)',
  sources: [
    { ...IN_PERSON_VISIT, label: 'Visited by the RhodyFind team (Nov 2026): the customers-only sign in the lot' },
    URI_EMPORIUM_PARKING,
    { label: 'OpenStreetMap: lot outline (customers only)', url: 'https://www.openstreetmap.org/way/28789452' },
  ],
};

export default details;
