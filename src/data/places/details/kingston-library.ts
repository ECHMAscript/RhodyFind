import type { PlaceDetails } from '../types';

const details: PlaceDetails = {
  about:
    'The Kingston Free Library is a public library in a building put up in 1775–76 as the Kings County Courthouse. It ' +
    'was one of the five places where Rhode Island’s General Assembly met until 1791, and served as a courthouse until ' +
    'the 1890s before becoming a library.',
  address: '2605 Kingstown Road, Kingston, RI 02881',
  built: '1775–1776 (interior renovated 1994)',
  floors: '2: library on the 1st floor, meeting hall in the former 2nd-floor courtroom',
  highlights: ['On the National Register of Historic Places (1974)', 'Part of the South Kingstown Public Library'],
  sources: [
    { label: 'South Kingstown Public Library: The Court House Years', url: 'https://www.skpl.org/1410/The-Court-House-Years-1800-1891' },
    {
      label: 'TurnTo10: Kingston Free Library celebrates 250 years',
      url: 'https://turnto10.com/news/local/kingstown-free-library-celebrates-250-years',
    },
  ],
};

export default details;
