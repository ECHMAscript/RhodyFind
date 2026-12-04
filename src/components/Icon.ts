import createIconSet from '@expo/vector-icons/createIconSet';
import glyphMap from './icon/glyphs.json';

/**
 * Material Community Icons, cut down to the ones RhodyFind uses
 * (scripts/build-icon-font.py): a 28 KB font instead of 1.3 MB, and a short
 * name list instead of all ~7,000. Same API as @expo/vector-icons'. The font
 * keeps the family name "material-community", which the map's HTML markers use.
 */
export const MaterialCommunityIcons = createIconSet(glyphMap, 'material-community', require('../../assets/fonts/rhody-icons.ttf'));
