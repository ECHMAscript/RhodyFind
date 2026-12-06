import type { PlaceDetails } from '../types';
import { CLASSROOM_DIRECTORY, CRITIQUE_ACCESS } from '../sources';

const details: PlaceDetails = {
  about:
    'Ballentine Hall is home to the College of Business, the state’s oldest business college. It reopened in 2003 after ' +
    'a $10.9 million renovation and expansion, and a privately funded renovation and expansion is now planned, with ' +
    'a business analytics and AI center, a student success center and a prototyping lab.',
  address: '7 Lippitt Road, Kingston, RI 02881',
  built: 'Renovated and expanded 2003',
  floors: '3 (Critique Access review)',
  classrooms: '1st floor (rooms 101–115), 44 to 67 seats',
  accessibility: 'Push-button front and rear doors; one elevator serves all three floors (Critique Access review)',
  sources: [
    { label: 'URI News: Ballentine Hall reopens (2003)', url: 'https://www.uri.edu/news/?p=70953' },
    { label: 'URI News: Steenecks’ gift to the College of Business', url: 'https://www.uri.edu/news/?p=76491' },
    CLASSROOM_DIRECTORY,
    CRITIQUE_ACCESS,
  ],
};

export default details;
