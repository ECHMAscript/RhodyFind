import type { PlaceDetails } from '../types';
import { HISTORIC_DISTRICT } from '../sources';

const details: PlaceDetails = {
  about:
    'Lippitt Hall, from 1897, is among the oldest buildings on campus and the third granite building on the Quad. It is ' +
    'named for Governor Charles W. Lippitt and is known for the Tudor-style dormers on its north and south sides. It ' +
    'reopened after a historic restoration.',
  address: '5 Lippitt Road, Kingston, RI 02881',
  built: '1897',
  highlights: ['On the National Register of Historic Places, as part of the campus historic district'],
  sources: [{ label: 'URI Quadangles: Historic Lippitt Hall reopens', url: 'https://web.uri.edu/quadangles/?p=12660' }, HISTORIC_DISTRICT],
};

export default details;
