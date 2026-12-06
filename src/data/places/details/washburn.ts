import type { PlaceDetails } from '../types';
import { CLASSROOM_DIRECTORY, HISTORIC_DISTRICT } from '../sources';

const details: PlaceDetails = {
  about:
    'Washburn Hall is one of the granite buildings framing the Quad, built in 1921. It houses the History and Political ' +
    'Science departments and is part of the campus historic district.',
  address: '80 Upper College Road, Kingston, RI 02881',
  built: '1921',
  floors: 'At least 3: classrooms on the 1st, 2nd and 3rd floors',
  classrooms: '1st floor (111–133), 2nd floor (208–220) and 3rd floor (308–316), 35 to 48 seats',
  sources: [HISTORIC_DISTRICT, { label: 'URI News: historic district', url: 'https://www.uri.edu/news/?p=72690' }, CLASSROOM_DIRECTORY],
};

export default details;
