import type { PlaceDetails } from '../types';
import { CRITIQUE_ACCESS, MU_DINE_AND_SHOP } from '../sources';

const details: PlaceDetails = {
  about:
    'The Ram’s Den is the food court on the main floor of the Memorial Union, serving meals and snacks. It takes Ram ' +
    'Account, meal plans, Dining Dollars, cash and credit cards.',
  address: 'Memorial Union, 50 Lower College Road, Kingston, RI 02881',
  accessibility: 'Elevators connect all floors of the Memorial Union (Critique Access review)',
  highlights: ['Flex plan value meals available'],
  sources: [{ label: 'URI Dining: Ram’s Den', url: 'https://web.uri.edu/dining/ramsden/' }, MU_DINE_AND_SHOP, CRITIQUE_ACCESS],
};

export default details;
