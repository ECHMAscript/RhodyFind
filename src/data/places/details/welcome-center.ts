import type { PlaceDetails } from '../types';
import { CRITIQUE_ACCESS } from '../sources';

const details: PlaceDetails = {
  about:
    'The Robert J. Higgins Welcome Center is the starting point for campus tours and visits by prospective students. ' +
    'It opened in August 2018, replacing a building about a twelfth of its size, and is built for about 50,000 visitors ' +
    'a year. It is named for alumnus Robert J. Higgins ’67; his widow Mary’s $2 million gift funded the building.',
  address: '45 Upper College Road, Kingston, RI 02881',
  built: '2018',
  bathrooms: 'Accessible restrooms throughout (Critique Access review)',
  accessibility: 'Push-button accessible front door; 10 accessible parking spaces out front (Critique Access review)',
  highlights: ['11,000 square feet', 'Rhody the Ram statue out front'],
  sources: [
    { label: 'URI News: Welcome Center announcement (2018)', url: 'https://www.uri.edu/news/?p=74088' },
    {
      label: 'PBN: URI begins construction of new Welcome Center',
      url: 'https://pbn.com/uri-begins-construction-new-facility-razing-welcome-center/',
    },
    { label: 'URI Visit: Higgins Welcome Center', url: 'https://web.uri.edu/visit/higgins-welcome-center' },
    CRITIQUE_ACCESS,
  ],
};

export default details;
