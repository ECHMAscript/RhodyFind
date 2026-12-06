import type { PlaceDetails } from '../types';
import { CLASSROOM_DIRECTORY } from '../sources';

const details: PlaceDetails = {
  about:
    'The Coastal Institute building opened in 2001 for URI’s environmental and coastal research. It includes an ' +
    'auditorium, labs, offices and a Policy Simulation Laboratory for studying the effects of environmental and ' +
    'economic policies.',
  address: '1 Greenhouse Road, Kingston, RI 02881',
  built: '2001',
  floors: '3',
  classrooms: 'Auditorium, 125 seats',
  highlights: ['About 50,000 square feet (URI)'],
  sources: [{ label: 'URI: Coastal Institute building opening', url: 'https://www.uri.edu/?p=12428' }, CLASSROOM_DIRECTORY],
};

export default details;
