import type { PlaceDetails } from '../types';
import { OSM } from '../sources';

const details: PlaceDetails = {
  about:
    'The Carlotti Administration Building was built in 1958–59 on the site of the old South Hall, and holds many of the ' +
    'university’s administrative offices.',
  address: '75 Lower College Road, Kingston, RI 02881',
  built: '1958–1959',
  sources: [{ label: 'URI Digital Commons: Carlotti Administration Building', url: 'https://digitalcommons.uri.edu/photographs/28' }, OSM],
};

export default details;
