import type { PlaceDetails } from '../types';
import { URI_EMPORIUM_PARKING, IN_PERSON_VISIT } from '../sources';

const details: PlaceDetails = {
  about:
    'The Emporium (the Kingston Emporium, or Emporium Plaza) is the shopping plaza on Fortin Road right next to ' +
    'campus, and a go-to spot for food. Its restaurants and shops include Taste of Korea, High 1, Albie\u2019s Place, ' +
    'Providence Bagel, Subway, Simply Thai and Caliente Mexican Grill, plus a CVS Pharmacy and the iCopy print shop.',
  address: '99 Fortin Road, Kingston, RI 02881',
  highlights: [
    'Two lots: a customer lot in the plaza (Emporium customers only) and a paid lot just north of it, $9 for the first hour',
    'URI parking permits aren\u2019t valid in either lot; cars parked without paying or shopping can be ticketed or towed',
    'A short walk from the Memorial Union and the Quad',
  ],
  photo: require('../../../../assets/places/high-1-seating.webp'),
  photoCredit: 'Photo: RhodyFind team (Nov 2026)',
  gallery: [
    { source: require('../../../../assets/places/high-1-seating.webp'), caption: 'The plaza and its lot, seen from High 1' },
    { source: require('../../../../assets/places/high-1-front.webp'), caption: 'High 1, with Albie\u2019s next door' },
    { source: require('../../../../assets/places/taste-of-korea-front.webp'), caption: 'Taste of Korea' },
  ],
  sources: [
    { ...IN_PERSON_VISIT, label: 'Visited by the RhodyFind team (Nov 2026): photos and the plaza parking sign' },
    { label: 'CIMLS: 99 Fortin Road, \u201cinside the Emporium Plaza\u201d', url: 'https://www.cimls.com/sale-listing/957236' },
    {
      label: 'LoopNet: 100 Fortin Rd, \u201cacross from the URI Emporium\u201d',
      url: 'https://www.loopnet.com/Listing/100-Fortin-Rd-Kingston-RI/38507550',
    },
    { label: 'OpenStreetMap (shops and restaurants in the plaza)', url: 'https://www.openstreetmap.org/' },
    URI_EMPORIUM_PARKING,
  ],
};

export default details;
