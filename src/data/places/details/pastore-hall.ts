import type { PlaceDetails } from '../types';
import { CLASSROOM_DIRECTORY } from '../sources';

const details: PlaceDetails = {
  about:
    'Pastore Hall (the Pastore Chemical Laboratory and Annex) opened in 1953 as URI’s chemistry building, built for ' +
    '800 students. Chemistry has since moved to the Beaupre Center. Pastore still holds classrooms, including a ' +
    '198-seat lecture hall, and in 2022 it was renovated to give the art program space while the Fine Arts Center ' +
    'is rebuilt.',
  address: '51 Lower College Road, Kingston, RI 02881',
  built: '1953',
  floors: 'At least 3: classrooms on the 1st, 2nd and 3rd floors. Basement not confirmed.',
  classrooms: '1st floor (rooms 122–124), 2nd floor (201–259) and 3rd floor (305–350), 30 to 198 seats',
  highlights: [
    'Room 124 is a 198-seat lecture hall',
    'Temporary home of URI’s art program during the Fine Arts Center renovation (2022)',
    'Pastore Annex is the building next door',
  ],
  photoLink: { label: 'See a photo of Pastore Hall on URI Events', url: 'https://events.uri.edu/pastore_hall' },
  sources: [
    CLASSROOM_DIRECTORY,
    { label: 'URI Events: Pastore Hall', url: 'https://events.uri.edu/pastore_hall' },
    {
      label: 'The Independent: URI details plans for Fine Arts Center (2022)',
      url: 'https://www.independentri.com/news/article_48a73d38-81de-11ed-8e73-170e7bb1ae48.html',
    },
    { label: 'URI News: chemistry center replaces Pastore Hall', url: 'https://www.uri.edu/news/?p=59591' },
  ],
};

export default details;
