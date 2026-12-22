// Finishes the web build (dist/) so pages appear at once:
//
//  1. A shell in the HTML (the header and soft placeholder blocks), painted
//     the moment the page arrives, before any JavaScript. React replaces it.
//  2. No download waterfall. The app's files used to load one after another
//     (main code, then the layout, then the icon font, then the page, then
//     the place's details). The page now asks for all of them at the start:
//     the layout, the font, this page's code and, on a place page, its details.
//  3. Instant clicks. Once the page has loaded, every other page's code is
//     fetched quietly in the background, so opening one needs no download.
//
// Then writes 404.html (GitHub Pages serves it for every deep link).
//   node scripts/finish-web-build.mjs   (run by npm run build:pages)
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const base = JSON.parse(readFileSync(new URL('app.json', root), 'utf8')).expo.experiments?.baseUrl ?? '';
const jsDir = new URL('_expo/static/js/web/', dist);
const js = readdirSync(jsDir);
const url = (file) => `${base}/_expo/static/js/web/${file}`;
const chunk = (name) => js.filter((f) => new RegExp(`^${name.replace(/[[\]]/g, '\\$&')}-[a-f0-9]{32}\\.js$`).test(f));

// Pages' code. The two [id] pages are told apart by what's in them.
const one = (name) => chunk(name)[0];
const ids = chunk('[id]');
const placePage = ids.find((f) => readFileSync(new URL(f, jsDir), 'utf8').includes('Getting here'));
const menuPage = ids.find((f) => f !== placePage);
const routes = {
  '/': one('index'),
  '/map': one('map'),
  '/clubs': one('clubs'),
  '/health': one('health'),
  '/shuttle': one('shuttle'),
  '/privacy': one('privacy'),
  '/place/': placePage,
  '/menu/': menuPage,
};
const layout = one('_layout');
const emily = one('Emily');
for (const [path, f] of Object.entries({ ...routes, _layout: layout })) if (!f) throw new Error(`No chunk for ${path}`);

// Each place's details file (data/places/details/<id>.ts -> <id>-<hash>.js).
const detailIds = readdirSync(new URL('src/data/places/details/', root)).map((f) => f.replace(/\.ts$/, ''));
const details = Object.fromEntries(detailIds.map((id) => [id, one(id)]).filter(([, f]) => f));

// The icon font.
const findFont = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      const f = findFont(new URL(`${e.name}/`, dir));
      if (f) return `${e.name}/${f}`;
    } else if (/^rhody-icons\.[a-f0-9]+\.ttf$/.test(e.name)) return e.name;
  }
};
const font = findFont(new URL('assets/', dist));
if (!font) throw new Error('No icon font in dist/assets');

const head = `
    <link rel="preload" href="${url(layout)}" as="script">
    <link rel="preload" href="${base}/assets/${font}" as="font" type="font/ttf" crossorigin>
    <script>
      // This page's code (and a place's details) now, every other page's code once loaded.
      (function () {
        var B = ${JSON.stringify(base)}, J = B + '/_expo/static/js/web/';
        var R = ${JSON.stringify(routes)}, D = ${JSON.stringify(details)}, E = ${JSON.stringify(emily ?? null)};
        var p = location.pathname.slice(B.length) || '/';
        var key = p.indexOf('/place/') === 0 ? '/place/' : p.indexOf('/menu/') === 0 ? '/menu/' : p.replace(/\\/$/, '') || '/';
        function link(rel, f) {
          var l = document.createElement('link');
          l.rel = rel; l.as = 'script'; l.href = J + f;
          document.head.appendChild(l);
        }
        if (R[key]) link('preload', R[key]);
        var id = decodeURIComponent(p.split('/')[2] || '');
        if (key === '/place/' && D[id]) link('preload', D[id]);
        addEventListener('load', function () {
          setTimeout(function () {
            for (var k in R) if (k !== key) link('prefetch', R[k]);
            if (E) link('prefetch', E);
          }, 300);
        });
      })();
    </script>
    <style id="shell-style">
      #shell { position: fixed; inset: 0; display: flex; flex-direction: column; background: #F5F8FC;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
      #shell .bar { height: 68px; padding: 0 32px; display: flex; align-items: center; justify-content: space-between;
        background: #fff; border-bottom: 1px solid #E3E8EF; }
      #shell .logo { font-size: 26px; font-weight: 900; font-style: italic; letter-spacing: -0.5px; color: #041E42; }
      #shell .logo span { color: #68ABE8; }
      #shell nav { display: flex; gap: 24px; font-size: 15px; font-weight: 500; color: #5B6573; }
      #shell .page { width: 100%; max-width: 1180px; margin: 0 auto; padding: 24px 32px; box-sizing: border-box; display: flex; flex-direction: column; gap: 16px; }
      #shell .block { border-radius: 22px; background: linear-gradient(90deg, #E6EEF8 0%, #F2F6FB 40%, #E6EEF8 80%);
        background-size: 200% 100%; animation: shell 1.4s ease-in-out infinite; }
      #shell .hero { height: 280px; }
      #shell .row { display: flex; gap: 16px; }
      #shell .row .block { flex: 1; height: 120px; }
      #shell .wide { height: 220px; }
      @keyframes shell { 0% { background-position: 100% 0; } 100% { background-position: -100% 0; } }
      @media (max-width: 767px) {
        #shell .bar { height: 56px; padding: 0 16px; }
        #shell .logo { font-size: 20px; }
        #shell nav { gap: 12px; font-size: 14px; }
        #shell .page { padding: 14px 12px; }
        #shell .hero { height: 200px; }
        #shell .row .block:nth-child(3) { display: none; }
      }
      @media (prefers-reduced-motion: reduce) { #shell .block { animation: none; } }
    </style>`;

const shell = `<div id="shell" aria-hidden="true">
        <div class="bar"><div class="logo">Rhody<span>Find</span></div><nav><span>Home</span><span>Map</span><span>Clubs</span></nav></div>
        <div class="page"><div class="block hero"></div><div class="row"><div class="block"></div><div class="block"></div><div class="block"></div></div><div class="block wide"></div></div>
      </div>`;

let html = readFileSync(new URL('index.html', dist), 'utf8');
if (html.includes('id="shell"')) throw new Error('dist/index.html is already finished; run expo export again');
html = html.replace('</head>', `${head}\n  </head>`).replace('<div id="root"></div>', `<div id="root">${shell}</div>`);
writeFileSync(new URL('index.html', dist), html);
writeFileSync(new URL('404.html', dist), html);

// The privacy policy gets a file of its own. Other pages open through 404.html,
// which answers "404 Not Found" before showing the page; the app stores check
// this link, so it must answer 200, with the words in the HTML itself.
const policy = JSON.parse(readFileSync(new URL('src/data/privacy.json', root), 'utf8'));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const policyHtml = `<noscript><style>#shell{display:none}</style><h1>RhodyFind privacy policy</h1><p>Last updated ${esc(policy.updated)}</p>${policy.sections
  .map((s) => `<h2>${esc(s.title)}</h2>${s.body.map((p) => `<p>${esc(p)}</p>`).join('')}`)
  .join('')}<p><a href="${policy.contact}">${policy.contact}</a></p></noscript>`;
mkdirSync(new URL('privacy/', dist), { recursive: true });
writeFileSync(
  new URL('privacy/index.html', dist),
  html.replace(/<title>[^<]*<\/title>/, '<title>Privacy &amp; About · RhodyFind</title>').replace('</body>', `${policyHtml}</body>`),
);
console.log(
  `Finished dist/index.html and 404.html: shell, layout + font preloads, ${Object.keys(routes).length} pages and ${Object.keys(details).length} place details mapped.`,
);
