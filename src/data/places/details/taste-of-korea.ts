import type { PlaceDetails } from '../types';
import { IN_PERSON_VISIT } from '../sources';

// ------------------------------------------- Fortin Road (checked in person)
const details: PlaceDetails = {
  about:
    'Taste of Korea is a casual Korean restaurant in the Emporium plaza on Fortin Road, steps from campus. It ' +
    'serves Korean comfort food (rice bowls like bulgogi, bibimbap and chicken mayo, japchae and ramyun noodles, ' +
    'kimchi stew and dumplings) plus bubble tea, for eating in, pickup or delivery.',
  address: '99 Fortin Road, Suite 104, Kingston, RI 02881',
  hours: 'Mon–Fri 11 a.m.–9 p.m.; Sat–Sun 1–9 p.m. (Yelp and Apple Maps, Nov 2026)',
  phone: '401-363-9777',
  website: 'https://www.doordash.com/store/taste-of-korea-kingston-36482961/',
  highlights: [
    'Bubble tea: milk teas and juice teas, with boba or jelly toppings',
    'Chicken Mayo is the most-liked dish on DoorDash, where the shop is rated 4.9 from 500+ ratings',
    'Order online through DoorDash for pickup or delivery',
    'The same phone number and suite were previously listed for Krazy Fusion Cafe, which older maps still show here',
  ],
  photo: require('../../../../assets/places/taste-of-korea-front.webp'),
  photoCredit: 'Photo: RhodyFind team (Nov 2026)',
  gallery: [
    { source: require('../../../../assets/places/taste-of-korea-front.webp'), caption: 'Storefront on Fortin Road' },
    { source: require('../../../../assets/places/taste-of-korea-entrance.webp'), caption: 'Entrance (Suite 104)' },
  ],
  sources: [
    IN_PERSON_VISIT,
    {
      label: 'Visit Rhode Island: Krazy Fusion Cafe (same address and phone)',
      url: 'https://www.visitrhodeisland.com/listing/krazy-fusion-cafe/3601/',
    },
    { label: 'Caviar: Korean food in Kingston', url: 'https://www.trycaviar.com/en/food-delivery/kingston-ri-restaurants/korean' },
    {
      label: 'DoorDash: Taste of Korea (Kingston), menu and prices (read Nov 25, 2026)',
      url: 'https://www.doordash.com/store/taste-of-korea-kingston-36482961/',
    },
    { label: 'Yelp: Taste of Korea, hours (Mon–Fri 11–9, Sat–Sun 1–9)', url: 'https://www.yelp.com/biz/taste-of-korea-kingstown' },
    {
      label: 'Apple Maps: Taste of Korea, hours (11 a.m.–9 p.m. on weekdays)',
      url: 'https://maps.apple.com/place?place-id=I8503AC3E8DE60879',
    },
  ],
};

export default details;
