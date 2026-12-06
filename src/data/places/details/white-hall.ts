import type { PlaceDetails } from '../types';
import { CLASSROOM_DIRECTORY } from '../sources';

const details: PlaceDetails = {
  about:
    'White Hall has been the home of the College of Nursing since 1976. It is a three-story masonry building, and its ' +
    'first major renovation added the White Hall Nursing Commons.',
  address: '39 Butterfield Road, Kingston, RI 02881',
  built: 'About 1976–1977',
  floors: '3',
  classrooms: '1st floor (113) and 2nd floor (202–220), 20 to 154 seats',
  highlights: ['About 49,000 square feet'],
  sources: [
    { label: 'URI News: White Hall renovation', url: 'https://www.uri.edu/news/?p=67542' },
    {
      label: 'ConstructConnect: White Hall project listing',
      url: 'https://projects.constructconnect.com/details/6973836-academic-mep-urimep-university-of-rhode-island&find_loc=rhode-island-02881',
    },
    CLASSROOM_DIRECTORY,
  ],
};

export default details;
