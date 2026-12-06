import type { PlaceDetails } from '../types';
import { CLASSROOM_DIRECTORY } from '../sources';

const details: PlaceDetails = {
  about: 'Tyler Hall is the home of URI’s Department of Computer Science and Statistics and its data science program.',
  address: '9 Greenhouse Road, Kingston, RI 02881',
  floors: 'At least 2: classrooms on the 1st floor, department offices on the 2nd',
  classrooms: '1st floor (rooms 106 and 108), 30 to 32 seats',
  highlights: ['Department office: room 264'],
  sources: [{ label: 'URI Computer Science and Statistics: Contact', url: 'https://web.uri.edu/cs/contact/' }, CLASSROOM_DIRECTORY],
};

export default details;
