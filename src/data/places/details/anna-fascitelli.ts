import type { PlaceDetails } from '../types';

// --------------------------------------------------------------- Recreation
const details: PlaceDetails = {
  about:
    'The Anna Fascitelli Fitness and Wellness Center is URI’s main student gym. The $11 million center opened in 2013 ' +
    'in the renovated 1969 Roger Williams Dining Hall, plus a new entrance wing, and is named for the late mother of ' +
    'alumnus Michael Fascitelli.',
  address: '18 Butterfield Road, Kingston, RI 02881',
  built: '2013',
  floors: '2',
  bathrooms: 'Men’s and women’s locker rooms and an all-gender shower room',
  accessibility: 'Fully accessible, with wheelchair access to both levels',
  highlights: [
    'About 33,000 square feet, LEED Gold',
    'Cardio, strength, circuit and functional training areas',
    'Spin, group exercise and yoga/Pilates studios',
  ],
  sources: [
    {
      label: 'URI Campus Rec: Anna Fascitelli Fitness & Wellness Center',
      url: 'https://web.uri.edu/campusrec/facilities/anna-fascitelli-fitness-wellness-center/',
    },
    { label: 'URI News: dedication (2013)', url: 'https://www.uri.edu/news/?p=61463' },
    { label: 'Kite Architects: Wellness & Fitness Center', url: 'https://kitearchitects.com/portfolio/wellness-fitness-center' },
  ],
};

export default details;
