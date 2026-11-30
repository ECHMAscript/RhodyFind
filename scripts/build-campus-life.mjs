// Fetches URI's student organizations and upcoming events from URInvolved
// (Campus Labs Engage, uri.campuslabs.com), and writes the trimmed data the
// Clubs & Events page uses to src/data/campusLife.json.
//
//   npm run build:campus-life
//
// Only public listings are read. Descriptions are shortened to a summary and
// every club and event links back to its URInvolved page.

import { writeFileSync } from 'node:fs';

const BASE = 'https://uri.campuslabs.com/engage';
const OUT = new URL('../src/data/campusLife.json', import.meta.url);

const get = async (path) => {
  const res = await fetch(`${BASE}${path}`, { headers: { 'User-Agent': 'RhodyFind (student project)', Accept: 'application/json' } });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
};

// "(URI STUDENT SENATE)" and the like: a status, not part of the name.
const STATUS = [
  [/\(URI STUDENT SENATE\)/i, 'Student Senate recognized'],
  [/\(DUE FOR URI SENATE RE-?RECOGNITION\)/i, 'Senate re-recognition due'],
  [/\(AFFILIATE\)/i, 'Affiliate'],
];
function cleanName(name) {
  let status;
  let n = name;
  for (const [re, label] of STATUS) {
    if (re.test(n)) {
      status = label;
      n = n.replace(re, '');
    }
  }
  return { name: n.replace(/\s{2,}/g, ' ').trim(), status };
}

const CATEGORY = {
  'Social/Recreational': 'Social & Recreation',
  Academic: 'Academic',
  Service: 'Service',
  Multicultural: 'Multicultural',
  'Religious/Spiritual': 'Faith & Spirituality',
  'Student Media': 'Media & Arts',
  'Club Sport': 'Club Sports',
  'Sporting Club (SC)': 'Club Sports',
  'Greek Letter Organization (Social) (GR)': 'Greek Life',
  Governance: 'Governance',
  'Business Enterprise': 'Business',
};

const plain = (html = '') =>
  html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/p>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&rsquo;/g, '’')
    .replace(/&[a-z]+;/g, ' ')
    .replace(/\*?This organization is[^.]*\.?/gi, '')
    // Footnotes like "*Organization is open to all enrolled…" are boilerplate.
    .replace(/\s\*[^*]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
const clip = (s, n) => (s.length <= n ? s : `${s.slice(0, n).replace(/\s+\S*$/, '')}…`);

// Event locations on the RhodyFind map (by place id), matched on words in the location.
const PLACES = [
  [/memorial union|\bmu\b|the union|in the union|ballroom|rams den|ram's den|\bbooth\b|atrium/i, 'memorial-union'],
  [/edwards/i, 'edwards'],
  [/pastore/i, 'pastore-hall'],
  [/chafee/i, 'chafee'],
  [/tyler/i, 'tyler'],
  [/keaney/i, 'keaney-gym'],
  [/fine arts/i, 'fine-arts'],
  [/\bcbls\b|biotechnology/i, 'cbls'],
  [/boss ice/i, 'boss-arena'],
  [/ryan center/i, 'ryan-center'],
  [/swan hall/i, 'swan-hall'],
  [/carothers|main library/i, 'carothers'],
  [/\bquad\b/i, 'quad'],
  [/beaupre/i, 'beaupre'],
  [/avedisian/i, 'avedisian'],
  [/white hall/i, 'white-hall'],
  [/ballentine/i, 'ballentine'],
  [/lippitt/i, 'lippitt'],
  [/washburn/i, 'washburn'],
  [/quinn/i, 'quinn'],
  [/hope commons/i, 'hope-commons'],
  [/butterfield/i, 'butterfield'],
  [/mackal/i, 'mackal'],
  [/tootell/i, 'tootell'],
  [/fascitelli fitness|anna fascitelli|fitness and wellness/i, 'anna-fascitelli'],
  [/fascitelli center|\bfcae\b/i, 'fascitelli-eng'],
  [/green hall/i, 'green-hall'],
  [/coastal institute/i, 'coastal-institute'],
];
const placeFor = (loc = '') => PLACES.find(([re]) => re.test(loc))?.[1];

const THEME = {
  Social: 'Social',
  Fundraising: 'Fundraiser',
  CommunityService: 'Service',
  Cultural: 'Cultural',
  Arts: 'Arts',
  ThoughtfulLearning: 'Learning',
  Spirituality: 'Spirituality',
  Athletics: 'Athletics',
  Group: 'Social',
};

const orgs = (await get('/api/discovery/search/organizations?orderBy%5B0%5D=UpperName%20asc&top=500&filter=&query=&skip=0')).value;
const since = new Date();
since.setHours(0, 0, 0, 0);
const events = (
  await get(
    `/api/discovery/event/search?endsAfter=${encodeURIComponent(since.toISOString())}&orderByField=endsOn&orderByDirection=ascending&status=Approved&take=500&query=`,
  )
).value;

const clubById = new Map();
const clubs = orgs
  .filter((o) => o.Status === 'Active')
  .map((o) => {
    const { name, status } = cleanName(o.Name);
    const club = {
      id: o.WebsiteKey,
      name,
      status,
      summary: clip(plain(o.Summary || o.Description || ''), 240),
      categories: [...new Set((o.CategoryNames || []).map((c) => CATEGORY[c] ?? c))],
      url: `${BASE}/organization/${o.WebsiteKey}`,
    };
    clubById.set(Number(o.Id), club);
    return club;
  });

const out = {
  fetched: new Date().toISOString(),
  source: `${BASE}`,
  clubs,
  events: events.map((e) => {
    const club = clubById.get(Number(e.organizationId));
    return {
      id: e.id,
      name: e.name.trim(),
      start: e.startsOn,
      end: e.endsOn,
      location: (e.location || '').trim(),
      place: placeFor(e.location),
      club: club?.name ?? cleanName(e.organizationName || '').name,
      clubId: club?.id,
      theme: THEME[e.theme] ?? (e.theme || undefined),
      perks: e.benefitNames || [],
      summary: clip(plain(e.description || ''), 220),
      url: `${BASE}/event/${e.id}`,
    };
  }),
};

writeFileSync(OUT, `${JSON.stringify(out, null, 0)}\n`);
console.log(`${clubs.length} clubs, ${out.events.length} events (${out.events.filter((e) => e.place).length} on the map) -> ${OUT.pathname}`);
