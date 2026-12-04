// Checks that every icon the app names exists in the cut-down icon font
// (scripts/build-icon-font.py). TypeScript checks the typed names; this also
// covers names that reach an icon as plain strings (data files, casts).
// Run: npx tsx scripts/check-icons.ts
import glyphs from '../src/components/icon/glyphs.json';
import { CATEGORY_META, LOCATIONS } from '../src/data/locations';
import { LINKS } from '../src/data/shuttle';
import { CLUB_CATEGORIES } from '../src/data/campusLife';

const have = new Set(Object.keys(glyphs));
const named: [string, string][] = [
  ...Object.values(CATEGORY_META).map((m) => ['category', m.icon] as [string, string]),
  ...LOCATIONS.filter((l) => l.icon).map((l) => [l.name, l.icon!] as [string, string]),
  ...LINKS.map((l) => [l.label, l.icon] as [string, string]),
  ...Object.entries(CLUB_CATEGORIES).map(([c, m]) => [c, m.icon] as [string, string]),
];
const missing = named.filter(([, icon]) => !have.has(icon));
console.log(
  `${missing.length ? 'FAIL' : 'PASS'}  ${named.length} named icons all in the ${have.size}-icon font${missing.length ? `; missing: ${missing.map(([w, i]) => `${i} (${w})`).join(', ')}` : ''}`,
);
process.exit(missing.length ? 1 : 0);
