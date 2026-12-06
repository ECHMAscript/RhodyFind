import type { PlaceDetails } from '../types';
import { CLASSROOM_SOURCE } from '../classrooms';

const details: PlaceDetails = {
  about:
    'Kirk Center for Advanced Technology is one of the buildings where URI holds classes. Its general-purpose classrooms, from the university’s Classroom Directory, are listed below.',
  address: 'Upper College Road, Kingston, RI 02881',
  sources: [CLASSROOM_SOURCE, { label: 'OpenStreetMap (street)', url: 'https://www.openstreetmap.org/' }],
};

export default details;
