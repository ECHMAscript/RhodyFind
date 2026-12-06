import type { PlaceDetails } from '../types';
import { OSM } from '../sources';

const details: PlaceDetails = {
  about:
    'Dr. Pauline B. Wood Health Services is URI’s student health center, in the Potter Building next to the residence ' +
    'halls. It offers medical visits, specialty clinics, allergy and travel shots, psychiatric services, and its own ' +
    'pharmacy, lab and X-ray. It is accredited by The Joint Commission.',
  address: '6 Butterfield Road (Potter Building), Kingston, RI 02881',
  hours:
    'Academic year: weekdays 8 a.m.–8 p.m., weekends 10 a.m.–4 p.m. (urgent care only) (Clinic Hours page, Dec 2026). ' +
    'Shorter hours over breaks; see the Health Services guide.',
  phone: '401-874-2246',
  website: 'https://web.uri.edu/healthservices/',
  guide: { label: 'Health Services guide', href: '/health' },
  highlights: [
    'Book online in the Patient Portal (uri.medicatconnect.com) or call 401-874-2246',
    'About 80% of patients are seen the same day',
    'Emergency? Call 911: URI EMS responds around the clock',
  ],
  sources: [
    { label: 'URI Health Services: About Us and Contact', url: 'https://web.uri.edu/healthservices/about/' },
    { label: 'URI Health Services: Clinic Hours', url: 'https://web.uri.edu/healthservices/about/hours/' },
    OSM,
  ],
};

export default details;
