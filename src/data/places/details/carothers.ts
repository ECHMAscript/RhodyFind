import type { PlaceDetails } from '../types';
import { CLASSROOM_DIRECTORY, CRITIQUE_ACCESS } from '../sources';

// ---------------------------------------------------------------- Libraries
const details: PlaceDetails = {
  about:
    'The Robert L. Carothers Library and Learning Commons is URI’s main library, with study spaces, collections and ' +
    'research help. A 24-hour study room is open every night of the academic year.',
  address: '15 Lippitt Road, Kingston, RI 02881',
  floors: 'Lower level plus several floors above; study carrels on the 2nd and 3rd floors',
  classrooms: 'Room 166, 54 seats',
  bathrooms: 'Accessible restrooms throughout (Critique Access review)',
  accessibility: 'Push-button accessible doors; elevators connect all floors (Critique Access review)',
  highlights: ['24-hour study room: enter through the after-hours door on the 1st floor with your student ID'],
  sources: [
    { label: 'URI Libraries: 24-hour study room', url: 'https://uri.libguides.com/circulation/24hourroom' },
    { label: 'URI Libraries: floor directory', url: 'https://uri.libguides.com/start/floordirectory' },
    CLASSROOM_DIRECTORY,
    CRITIQUE_ACCESS,
  ],
};

export default details;
