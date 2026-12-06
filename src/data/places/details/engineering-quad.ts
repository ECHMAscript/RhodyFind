import type { PlaceDetails } from '../types';
import { CLASSROOM_DIRECTORY } from '../sources';

const details: PlaceDetails = {
  about:
    'The Engineering Quadrangle is the outdoor courtyard of URI’s engineering complex, with a patio and seating areas. ' +
    'It is bordered by the Fascitelli Center for Advanced Engineering, which replaced five older engineering buildings, ' +
    'and by historic Bliss Hall (1928), which received a $25 million renovation and a four-story addition.',
  address: 'Off East Alumni Avenue and Lippitt Road, Kingston, RI 02881',
  highlights: [
    'Bliss Hall classrooms: 1st floor (110, 190) and 2nd floor (210–290), 48–60 seats',
    'Kirk Center for Advanced Technology nearby has a 155-seat auditorium',
  ],
  sources: [
    {
      label: 'URI Engineering: Collaborative Student Spaces',
      url: 'https://web.uri.edu/engineering/student-resources/collaborative-student-spaces/',
    },
    {
      label: 'Construction Equipment Guide: URI engineering complex',
      url: 'https://www.constructionequipmentguide.com/uri-engineering-complex-to-be-a-commanding-presence/43834',
    },
    CLASSROOM_DIRECTORY,
  ],
};

export default details;
