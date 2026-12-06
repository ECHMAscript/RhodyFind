import type { PlaceDetails } from '../types';
import { OSM } from '../sources';

// ------------------------------------------------------------------- Stores
const details: PlaceDetails = {
  about:
    'A convenience store near campus. We couldn’t find public information about it online yet, so its name and details ' +
    'still need to be checked in person.',
  address: 'Kingston, RI 02881 (exact address not confirmed)',
  sources: [OSM],
};

export default details;
