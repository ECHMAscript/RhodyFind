import type { PlaceDetails } from '../types';
import { CRITIQUE_ACCESS, MU_DINE_AND_SHOP, MU_HISTORY, OSM } from '../sources';

const details: PlaceDetails = {
  about:
    'The Memorial Union is URI’s student union. It was dedicated on November 13, 1954, in memory of the 187 alumni, ' +
    'students and faculty who died in World War II and the Korean War. Additions and renovations followed in 1964 and ' +
    '1992, adding meeting space, a bigger campus store, accessibility improvements and better dining in the Ram’s Den.',
  address: '50 Lower College Road, Kingston, RI 02881',
  built: '1954 (additions 1964 and 1992)',
  bathrooms: 'Accessible restrooms throughout (Critique Access review)',
  accessibility: 'Elevators connect all floors (Critique Access review)',
  highlights: [
    'Ram’s Den food court and Dunkin’ on the main floor',
    'URI Campus Store on the first floor',
    'Campus ID & Dining Office across from the info desk',
    '193 Coffeehouse, the student-run café, in room 200 on the 2nd floor',
  ],
  sources: [MU_HISTORY, MU_DINE_AND_SHOP, CRITIQUE_ACCESS, OSM],
};

export default details;
