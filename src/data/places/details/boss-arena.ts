import type { PlaceDetails } from '../types';

const details: PlaceDetails = {
  about:
    'The Bradford R. Boss Arena opened on September 15, 2002, and is home to URI’s club ice hockey teams. It also hosts ' +
    'high school and youth hockey, figure skating and public skating, and is open year-round. It is named for Brad ' +
    'Boss, the alumnus who founded URI’s first men’s hockey club.',
  address: '1 Keaney Road, Kingston, RI 02881',
  built: '2002',
  highlights: ['Seats 2,500', 'NHL-size rink: 200 by 85 feet', 'Built for about $12 million'],
  sources: [
    { label: 'Wikipedia: Bradford R. Boss Arena', url: 'https://en.wikipedia.org/wiki/Bradford_R._Boss_Arena' },
    {
      label: 'URI News: construction bid (2001)',
      url: 'https://www.uri.edu/news/2001/05/uri-awards-construction-bid-for-12-million-ice-rink-facility/',
    },
  ],
};

export default details;
