import type { PlaceDetails } from '../types';
import { CLASSROOM_DIRECTORY, OSM } from '../sources';

const details: PlaceDetails = {
  about:
    'The Chafee Social Science Center is an eight-story concrete tower, the only high-rise on campus. It was dedicated ' +
    'in 1972 and named for John Chafee, governor when it was planned. About 175 faculty and staff work here, and ' +
    'thousands of students have classes here each day.',
  address: '142 Flagg Road, Kingston, RI 02881',
  built: 'Dedicated 1972',
  floors: '8',
  classrooms: '2nd floor (rooms 219–277), 28 to 500 seats',
  highlights: ['Room 271 is a 500-seat lecture hall, one of the biggest on campus'],
  sources: [{ label: 'URI News: Chafee building', url: 'https://www.uri.edu/news/?p=70672' }, CLASSROOM_DIRECTORY, OSM],
};

export default details;
