import type { Category } from '@/data/locations';
import type { Topic } from './context';

export type EmilyAction =
  /** Open the map with walking directions to a place. */
  | { kind: 'route'; placeId: string; label: string; fromId?: string }
  /** Find the closest place of a kind (or of these places) and route there. */
  | { kind: 'nearest'; category?: Category; ids?: string[]; label: string }
  /** A page in the app. */
  | { kind: 'open'; href: string; label: string }
  /** A page on another site. */
  | { kind: 'link'; url: string; label: string }
  | { kind: 'call'; phone: string; label: string }
  /** A suggestion: sends this text as the person's next message. */
  | { kind: 'ask'; text: string; label: string };

export type EmilyReply = {
  text: string;
  /** Buttons under the reply. */
  actions?: EmilyAction[];
  /** An action to carry out right away (the person asked to be taken somewhere). */
  go?: EmilyAction;
  /** What it's about, for follow-ups. */
  about?: Topic;
};
