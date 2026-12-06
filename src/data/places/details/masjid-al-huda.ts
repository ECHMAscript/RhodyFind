import type { PlaceDetails } from '../types';
import { IN_PERSON_VISIT } from '../sources';

const details: PlaceDetails = {
  about:
    'Masjid Al-Huda (also written Al-Hoda) is the mosque serving Rhode Island’s Muslim community and the URI ' +
    'community. It holds daily congregational prayers and Friday Jumu’ah, study circles and lectures, a weekly ' +
    'social gathering with a free lunch, Sunday school for children and holiday celebrations, and works with the ' +
    'URI Muslim Student Association.',
  address: '60 Fortin Road, Kingston, RI 02881',
  hours: 'Friday (Jumu’ah): service 1:00 p.m., prayer 1:30 p.m.; in winter 12:30 and 1:00 p.m.',
  phone: '(401) 400-9943',
  website: 'https://masjidalhoda.org',
  highlights: [
    'Daily congregational prayers',
    'Sunday school for children, 10 a.m.–2 p.m.',
    'Community picnic on the second Saturday of each month',
    'URI’s Muslim chaplain can be reached through URI Chaplains',
  ],
  photo: require('../../../../assets/places/masjid-al-huda-entrance.webp'),
  photoCredit: 'Photo: RhodyFind team (Nov 2026)',
  gallery: [
    { source: require('../../../../assets/places/masjid-al-huda-entrance.webp'), caption: 'Entrance' },
    { source: require('../../../../assets/places/masjid-al-huda-prayer-hall.webp'), caption: 'Prayer hall' },
  ],
  sources: [
    IN_PERSON_VISIT,
    { label: 'URI Chaplains: Muslim Center (Masjid Al-Hoda)', url: 'https://web.uri.edu/chaplains/muslim-center/' },
    { label: 'Rhode Island College: Places of Worship (phone)', url: 'https://w3.ric.edu/interfaithservices/Pages/Places-of-Worship.aspx' },
  ],
};

export default details;
