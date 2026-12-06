import type { PlaceDetails } from '../types';
import { CLASSROOM_DIRECTORY, HISTORIC_DISTRICT } from '../sources';

const details: PlaceDetails = {
  about:
    'Edwards Hall opened in 1928 and is named for Howard Edwards, president of Rhode Island State College from 1906 to ' +
    '1930. Its auditorium is the biggest on campus and hosts concerts, lectures and performances. A later renovation ' +
    'restored the lobby and auditorium toward their original look.',
  address: '64 Upper College Road, Kingston, RI 02881',
  built: '1928',
  classrooms: 'Edwards Auditorium seats 920',
  highlights: ['Built of the same granite as the older Quad buildings', 'Opened with 1,000 seats, replaced in 1988'],
  sources: [
    { label: 'The Good 5¢ Cigar: Building on History: Edwards Hall', url: 'https://rhodycigar.com/?p=38724' },
    CLASSROOM_DIRECTORY,
    HISTORIC_DISTRICT,
  ],
};

export default details;
