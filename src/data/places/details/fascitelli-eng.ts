import type { PlaceDetails } from '../types';
import { CLASSROOM_DIRECTORY } from '../sources';

const details: PlaceDetails = {
  about:
    'The Fascitelli Center for Advanced Engineering opened in 2019 as the largest construction project in URI’s history. ' +
    'Its lower floors hold active-learning labs and classrooms and its upper floors are interdisciplinary research labs. ' +
    'It replaced five older engineering buildings totaling 98,000 square feet.',
  address: '2 East Alumni Avenue, Kingston, RI 02881',
  built: '2019',
  floors: '6 (URI; one source says 5)',
  classrooms: 'Lower level (010C–045) and 2nd floor (264), 25 to 72 seats',
  highlights: ['About 190,000 square feet', 'Overlooks the Engineering Quadrangle'],
  sources: [
    {
      label: 'URI: Fascitelli Center for Advanced Engineering',
      url: 'https://www.uri.edu/features/fascitelli-center-for-advanced-engineering/',
    },
    { label: 'URInformed, Fall 2019', url: 'https://web.uri.edu/wp-content/uploads/sites/158/URInformed-Fall-2019.pdf' },
    CLASSROOM_DIRECTORY,
  ],
};

export default details;
