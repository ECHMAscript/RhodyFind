import type { PlaceDetails } from '../types';
import { HISTORIC_DISTRICT } from '../sources';

// ----------------------------------------------------------------- Academic
const details: PlaceDetails = {
  about:
    'Green Hall is a three-story granite building finished in 1937 and named for Governor Theodore Francis Green. It was ' +
    'built as the library and administration building of Rhode Island State College, and a 1965 renovation turned it ' +
    'into the home of Undergraduate Admissions. It is part of the campus historic district.',
  address: '6 Rhody Ram Way (35 Campus Avenue), Kingston, RI 02881',
  built: '1937',
  floors: '3',
  highlights: ['36,000 square feet', 'Enrollment Services main office (URI directory)', 'On the National Register of Historic Places'],
  sources: [
    { label: 'The Good 5¢ Cigar: Building on History: Green Hall', url: 'https://rhodycigar.com/?p=33386' },
    { label: 'URI Magazine: What’s the story (2024)', url: 'https://www.uri.edu/magazine/issues/fall-2024/whats-the-story/' },
    { label: 'Living New Deal: Green Hall', url: 'https://livingnewdeal.org/?p=37067' },
    { label: 'URI directory', url: 'https://directory.uri.edu/index.php?letter=E' },
    HISTORIC_DISTRICT,
  ],
};

export default details;
