import type { PlaceDetails } from '../types';
import { CLASSROOM_DIRECTORY, CRITIQUE_ACCESS } from '../sources';

const details: PlaceDetails = {
  about:
    'Quinn Hall was built in 1936–37 of Westerly granite, one of three campus buildings put up by the federal Public ' +
    'Works Administration. It began as the home economics building, is named for Governor Robert E. Quinn, and is now ' +
    'home to the College of Health Sciences.',
  address: '55 Lower College Road, Kingston, RI 02881',
  built: '1936–1937',
  floors: '3',
  classrooms: 'Auditorium (168 seats), 1st floor (103, 104), 2nd floor (209–219) and 3rd floor (314)',
  bathrooms: 'Accessible restrooms with push-button doors on the 1st floor (Critique Access review)',
  accessibility: 'Two push-button exterior doors; an elevator connects all three floors (Critique Access review)',
  sources: [
    { label: 'The Good 5¢ Cigar: Building on History: Quinn Hall', url: 'https://rhodycigar.com/?p=35286' },
    { label: 'Living New Deal: Quinn Hall', url: 'https://livingnewdeal.org/?p=37065' },
    CLASSROOM_DIRECTORY,
    CRITIQUE_ACCESS,
  ],
};

export default details;
