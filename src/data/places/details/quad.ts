import type { PlaceDetails } from '../types';
import { HISTORIC_DISTRICT } from '../sources';

// ---------------------------------------------------------------- Landmarks
const details: PlaceDetails = {
  about:
    'The Quad is the historic heart of the Kingston campus: a grassy, tree-lined lawn framed by the university’s oldest ' +
    'buildings, most of them built of granite quarried on campus. Its layout follows plans drawn in the mid-1890s by the ' +
    'landscape architects Olmsted, Olmsted & Eliot. In 2018 the National Park Service listed about 29 acres around it as ' +
    'the University of Rhode Island Historic District.',
  address: 'Between Upper and Lower College Roads, Kingston, RI 02881',
  built: 'Laid out in the 1890s',
  highlights: [
    'Listed on the National Register of Historic Places (2018)',
    'Surrounded by granite buildings such as Lippitt Hall (1897), Washburn Hall (1921) and Green Hall (1937)',
    'The district’s oldest building is the Oliver Watson Farmhouse, from about 1796',
  ],
  sources: [
    HISTORIC_DISTRICT,
    {
      label: 'PBN: URI’s central campus added to National Register',
      url: 'https://pbn.com/uris-central-campus-added-national-register-historic-places/',
    },
    { label: 'Wikipedia: University of Rhode Island', url: 'https://en.wikipedia.org/wiki/University_of_Rhode_Island' },
  ],
};

export default details;
