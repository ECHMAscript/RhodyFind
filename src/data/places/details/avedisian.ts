import type { PlaceDetails } from '../types';
import { CLASSROOM_DIRECTORY, CRITIQUE_ACCESS } from '../sources';

const details: PlaceDetails = {
  about:
    'Avedisian Hall is the home of the College of Pharmacy and the largest academic building on the Kingston campus. ' +
    'The $75 million building opened in 2012 and was named in 2017 for alumnus Paramaz Avedisian ’54.',
  address: '7 Greenhouse Road, Kingston, RI 02881',
  built: '2012',
  floors: '5 (URI; an accessibility review counts 4 floors served by the elevator)',
  classrooms: '1st floor (105, 170) and 2nd floor (240), 30 to 161 seats',
  accessibility: 'Push-button doors at the entrance and on labs and lecture rooms; elevator to every floor (Critique Access review)',
  highlights: ['About 144,000 square feet'],
  sources: [
    { label: 'URI Pharmacy: Avedisian Hall', url: 'https://web.uri.edu/pharmacy/facilities/building/' },
    {
      label: 'The Day: URI’s new pharmacy building to formally open (2012)',
      url: 'https://www.theday.com/local-news/20120830/uris-new-pharmacy-building-to-formally-open/',
    },
    CLASSROOM_DIRECTORY,
    CRITIQUE_ACCESS,
  ],
};

export default details;
