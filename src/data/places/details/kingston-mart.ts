import type { PlaceDetails } from '../types';
import { OSM } from '../sources';

const details: PlaceDetails = {
  about: 'Kingston Mart is a small convenience store near campus.',
  address: '100 Fortin Road, Kingston, RI 02881',
  sources: [
    { label: 'NAICS List: Kingston Mart, Inc.', url: 'https://naicslist.com/company-profile/kingston-mart-inc-kingston-ri-02881' },
    OSM,
  ],
};

export default details;
