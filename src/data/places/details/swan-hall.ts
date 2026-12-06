import type { PlaceDetails } from '../types';
import { CLASSROOM_DIRECTORY, IN_PERSON } from '../sources';

const details: PlaceDetails = {
  about:
    'Swan Hall is home to the humanities: English, Modern and Classical Languages and Literatures, and Film Media ' +
    'are based here, and many history, language and social science classes meet here. It opened in 1961 as ' +
    'Independence Hall and was renamed in 2008 for M. Beverly Swan, a URI alumna who became a linguistics professor ' +
    'and later provost. A $9 million renovation, finished in 2006, gutted the 56,000 sq ft building to its frame and ' +
    'rebuilt it with new classrooms, offices, a lecture hall and an enclosed lobby.',
  address: '60 Upper College Road, Kingston, RI 02881',
  built: '1961 (rebuilt inside 2004–2006)',
  floors: '3 (checked in person, Nov 2026)',
  classrooms: '18 in all. The general classrooms are on the 2nd floor (rooms 201–215) and 3rd floor (305–313), 24 to 48 seats each',
  bathrooms: '3, one on each floor (checked in person, Nov 2026)',
  accessibility: 'Elevator: yes (checked in person, Nov 2026)',
  highlights: [
    'Swan Auditorium seats 231',
    'Language Center in room 301, plus a language lab and a film screening room',
    'A metal swan in the lobby honors M. Beverly Swan',
    'Right behind Edwards Auditorium',
  ],
  photoLink: { label: 'See a photo of Swan Hall on URI Events', url: 'https://events.uri.edu/swan_hall' },
  sources: [
    IN_PERSON,
    { label: 'The Good 5¢ Cigar: Building on History: Swan Hall', url: 'https://rhodycigar.com/?p=37520' },
    {
      label: 'URI News: URI dedicates Swan building (2008)',
      url: 'https://www.uri.edu/news/2008/05/uri-dedicates-swan-building-to-honor-long-serving-provost/',
    },
    { label: 'E. Turgeon Construction: Swan Hall renovation', url: 'https://www.eturgeon.com/uri-swan-independence-hall' },
    { label: 'URI Events: Swan Hall', url: 'https://events.uri.edu/swan_hall' },
    CLASSROOM_DIRECTORY,
    {
      label: 'R.I. Gen. Laws § 22-7.4-106 (naming)',
      url: 'https://law.justia.com/codes/rhode-island/2022/title-22/chapter-22-7-4/section-22-7-4-106/',
    },
  ],
};

export default details;
