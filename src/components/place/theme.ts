import type { Category } from '@/data/locations';
import { colors } from '@/theme';

/**
 * Each kind of place has its own colors on its page, drawn from the Rhody
 * palette (navy, Keaney blue, gold) and the home page's tiles: `accent` for
 * buttons and highlights, `deep` for the header when there's no photo, `tint`
 * for soft backgrounds. Every page shares the navy text and layout, so they
 * read as one site.
 */
export type PlaceTheme = { accent: string; deep: string; tint: string; noun: string };

export const PLACE_THEMES: Record<Category, PlaceTheme> = {
  academic: { accent: '#2F6FD6', deep: '#0B2D5C', tint: '#E4EDFB', noun: 'Classes' },
  library: { accent: '#0B6B42', deep: '#073F29', tint: '#E0F2EA', noun: 'Library' },
  residence: { accent: '#6A4FC7', deep: '#2E1F66', tint: '#ECE8FA', noun: 'Residence hall' },
  office: { accent: '#0F8F7E', deep: '#0A4A45', tint: '#DDF3EF', noun: 'Offices & student life' },
  dining: { accent: '#C77800', deep: '#5A3400', tint: '#FBEFD5', noun: 'Food & drink' },
  store: { accent: '#E2703A', deep: '#6B2A0E', tint: '#FCE8DD', noun: 'Shop' },
  recreation: { accent: '#D1456B', deep: '#5E1530', tint: '#FBE3EA', noun: 'Sports & recreation' },
  landmark: { accent: colors.gold, deep: '#3D2C05', tint: '#F8EFD7', noun: 'Landmark' },
  health: { accent: '#D64545', deep: '#5C1414', tint: '#FBE4E4', noun: 'Health' },
  worship: { accent: '#1E8F55', deep: '#0B4026', tint: '#E0F2EA', noun: 'Place of worship' },
  parking: { accent: '#1D5C9E', deep: '#0C2A4D', tint: '#E5EEF8', noun: 'Parking' },
  restroom: { accent: '#1D5C9E', deep: '#0C2A4D', tint: '#E3F0FC', noun: 'Bathrooms' },
  printing: { accent: '#5640A8', deep: '#251A55', tint: '#ECE8FA', noun: 'Printing' },
};

/** Colors for a run of fact tiles, so a page's facts aren't all one color (all sit with the palette above). */
export const TILE_COLORS = ['#2F6FD6', '#E2703A', '#0F8F7E', colors.gold, '#6A4FC7', '#D1456B', '#1E8F55', '#C77800'];
