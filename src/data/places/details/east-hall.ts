import type { PlaceDetails } from '../types';
import { OSM } from '../sources';

const details: PlaceDetails = {
  about:
    'East Hall stands on the Quad at 2 Lippitt Road. It was finished in 1909 as a men’s dormitory and named for its place ' +
    'on the Quadrangle; the Physics Department later moved in, and it is still the department’s home.',
  address: '2 Lippitt Road, Kingston, RI 02881',
  built: '1909',
  highlights: ['Home of URI’s Department of Physics', 'Built as a men’s dormitory, on the historic Quad'],
  sources: [
    { label: 'URI QuadAngles: East Hall Turns 100', url: 'https://web.uri.edu/quadangles/?p=4131' },
    {
      label: 'URI Facilities: building list (2 Lippitt Rd)',
      url: 'https://web.uri.edu/facilities/wp-content/uploads/sites/2245/Building_List_by_Superintendent.pdf',
    },
    OSM,
  ],
};

export default details;
