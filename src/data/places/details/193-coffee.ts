import type { PlaceDetails } from '../types';
import { MU_DINE_AND_SHOP } from '../sources';

const details: PlaceDetails = {
  about:
    'The 193 Coffeehouse is a student-run cooperative café that has served low-priced coffee in the Memorial Union since ' +
    'the mid-1990s. It also hosts free open mics, band nights and other student events.',
  address: 'Memorial Union, room 200 (2nd floor), 50 Lower College Road',
  highlights: ['Events posted on Instagram: @193coffeehouse', 'Was cash-only and open weekdays 8 a.m.–8 p.m. as of 2021'],
  sources: [
    { label: 'The Good 5¢ Cigar: 193 Student Coffeehouse', url: 'https://rhodycigar.com/?p=21444' },
    { label: 'The Good 5¢ Cigar: Fresh pot of events at 193 Coffeehouse', url: 'https://rhodycigar.com/?p=38357' },
    MU_DINE_AND_SHOP,
  ],
};

export default details;
