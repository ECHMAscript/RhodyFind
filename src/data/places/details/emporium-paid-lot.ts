import type { PlaceDetails } from '../types';
import { URI_EMPORIUM_PARKING } from '../sources';

const details: PlaceDetails = {
  about:
    'A paid lot run by PMC (Parking Management Company) right beside the Kingston Emporium, on the north side of the ' +
    'plaza. Anyone can park here, shopping or not: you pay by the hour from your phone, and your license plate is your ' +
    'ticket.',
  address: '99 Fortin Road (Kingston Emporium), Kingston, RI 02881',
  hours: 'Open 24 hours (PMC)',
  website: 'https://parkingmgt.com/lot/99-fortin-rd-kingston/',
  parking: {
    access: 'Anyone, paid by the hour',
    operator: 'PMC (Parking Management Company)',
    spaces: 156,
    // PMC's rate table for this lot (fixed-time options in cents, a service
    // charge of the greater of $2.75 or 10%, and 7% RI sales tax on both),
    // read from its checkout on Nov 23, 2026. Totals match its 2-hour quote.
    rates: [
      { label: '1 hour', price: 9, total: 12.57 },
      { label: '2 hours', price: 12, total: 15.78 },
      { label: '3 hours', price: 15, total: 18.99 },
      { label: '4 hours', price: 17, total: 21.13 },
      { label: '8 hours', price: 20, total: 24.34 },
    ],
    rateNotes: [
      'PMC adds a $2.75 service fee (or 10% if that\u2019s more) and 7% Rhode Island sales tax; \u201cwith fees\u201d is what you actually pay.',
      'PMC lists these rates for Monday to Friday and showed no weekend rate, so check the sign on weekends. Its system can change prices, so check the total at checkout.',
    ],
    payment: [
      'Park, then find a PMC sign in the lot.',
      'Scan the sign\u2019s QR code, or text the number on the sign. No app to download.',
      'Enter your license plate carefully: it\u2019s your pass, so there\u2019s nothing to print or put on the dashboard.',
      'Choose how long, then pay with a credit card, Apple Pay or Google Pay.',
      'PMC texts you before your time runs out, with a link to add more, and texts a receipt when you\u2019re done.',
    ],
    payUrl: 'https://go.parkingmgt.com/dH4DES',
    rules: [
      'Pay as soon as you park. PMC\u2019s page for this lot warns that cars that don\u2019t pay, or enter the wrong plate, may be towed.',
      'URI parking permits aren\u2019t valid here.',
      'Towed? URI says to call Express Towing at 401-732-1000.',
      'Monthly permits are also sold on PMC\u2019s site.',
    ],
    checked: 'Rates from PMC\u2019s checkout, Nov 23, 2026',
  },
  photo: require('../../../../assets/places/high-1-seating.webp'),
  photoCredit: 'Photo: RhodyFind team (Nov 2026) · the plaza, with the lots beyond',
  sources: [
    { label: 'PMC: 99 Fortin Rd parking (hours, PMC Pay, monthly permits)', url: 'https://parkingmgt.com/lot/99-fortin-rd-kingston/' },
    { label: 'PMC checkout for this lot (rates, fees, 156 spaces), checked Nov 23, 2026', url: 'https://go.parkingmgt.com/dH4DES' },
    URI_EMPORIUM_PARKING,
    { label: 'OpenStreetMap: lot outline (paid)', url: 'https://www.openstreetmap.org/way/1571791126' },
  ],
};

export default details;
