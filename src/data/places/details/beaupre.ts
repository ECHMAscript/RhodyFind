import type { PlaceDetails } from '../types';
import { CLASSROOM_DIRECTORY } from '../sources';

const details: PlaceDetails = {
  about:
    'The Richard E. Beaupre Center for Chemical and Forensic Sciences opened in September 2016 as the new home of the ' +
    'Chemistry department, replacing Pastore Hall. It cost about $68 million, mostly from a bond voters approved in 2010, ' +
    'and has about three times Pastore’s teaching lab space.',
  address: '140 Flagg Road, Kingston, RI 02881',
  built: '2016',
  floors: '4',
  classrooms: '1st floor (100, 105) and 2nd floor (215), 32 to 243 seats',
  highlights: ['About 134,600 square feet', 'Room 100 seats 243'],
  sources: [
    { label: 'URI Chemistry: Beaupre Center', url: 'https://web.uri.edu/chemistry/beaupre-center/' },
    {
      label: 'Agostini: URI opens new $68-million chemistry building',
      url: 'https://agostiniconstruction.com/about-agostini/recent-news/2016/11/21/uri-opens-new-68-million-chemistry-building',
    },
    CLASSROOM_DIRECTORY,
  ],
};

export default details;
