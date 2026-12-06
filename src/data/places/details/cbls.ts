import type { PlaceDetails } from '../types';
import { CLASSROOM_DIRECTORY } from '../sources';

const details: PlaceDetails = {
  about:
    'The Center for Biotechnology and Life Sciences opened on January 26, 2009, at the time the largest classroom and ' +
    'research building project in URI’s history. It holds teaching and research labs for the life sciences and some of ' +
    'the biggest lecture halls on campus.',
  address: '120 Flagg Road, Kingston, RI 02881',
  built: '2009',
  classrooms: 'Lower level (010), 1st floor (100, 152) and 2nd floor (252), 32 to 319 seats',
  highlights: ['About 140,000 square feet', 'Room 100 seats 319'],
  sources: [
    {
      label: 'NEREJ: Ribbon cutting for URI’s 140,000 s/f CBLS',
      url: 'https://nerej.com/gilbane-and-payette-celebrate-ribbon-cutting-for-uri-s-140-000-s-f-cbls-building',
    },
    { label: 'URI Quadangles: CBLS grand opening', url: 'https://web.uri.edu/quadangles/?p=1115' },
    CLASSROOM_DIRECTORY,
  ],
};

export default details;
