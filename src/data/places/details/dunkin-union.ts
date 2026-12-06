import type { PlaceDetails } from '../types';
import { MU_DINE_AND_SHOP } from '../sources';

const details: PlaceDetails = {
  about: 'A Dunkin’ café and deli in the Memorial Union, next to the Ram’s Den.',
  address: 'Memorial Union, 50 Lower College Road, Kingston, RI 02881',
  accessibility: 'Reachable by an outside ramp (student review)',
  sources: [MU_DINE_AND_SHOP, { label: 'The Good 5¢ Cigar: How’s the coffee?', url: 'https://rhodycigar.com/?p=9926' }],
};

export default details;
