// Checks Emily, the chat helper: each kind of question gets the right answer
// or action, typos included.
// Run: npx tsx scripts/check-emily.ts

type Brain = typeof import('../src/features/emily/brain');

let failures = 0;
const check = (ok: boolean, msg: string) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!ok) failures++;
};

(async () => {
  // Photos in the place data are require()d images; outside the app they're just names.
  const Module = await import('node:module' as string);
  const exts = ((Module.default ?? Module) as unknown as { _extensions: Record<string, (m: { exports: unknown }, f: string) => void> })
    ._extensions;
  for (const ext of ['.webp', '.jpg', '.jpeg', '.png']) exts[ext] = (m, f) => void (m.exports = f);
  const { reply }: Brain = await import('../src/features/emily/brain');
  const now = Date.parse('2026-12-07T15:00:00Z'); // a Monday, 10 a.m. in Kingston
  const ask = (q: string, memory = {}) => reply(q, { now, memory });
  const show = (q: string) => {
    const r = ask(q).reply;
    return `${r.text.slice(0, 70)}${r.go ? ` [go ${JSON.stringify(r.go).slice(0, 60)}]` : ''}`;
  };

  // Directions: phrased as a question, or just the name, typos too.
  for (const q of [
    'How do I get to Swan Hall?',
    'swan hall',
    'swan',
    'Swann hall',
    'take me to the library',
    'where is tyler hall',
    'directions to carrothers',
  ]) {
    const r = ask(q).reply;
    check(r.go?.kind === 'route', `"${q}" → opens the map with a route (${show(q)})`);
  }
  check(
    ask('swan hall').reply.go?.kind === 'route' && (ask('swan hall').reply.go as { placeId: string }).placeId === 'swan-hall',
    '"swan hall" routes to Swan Hall',
  );
  check(
    (ask('where is the MU').reply.go as { placeId?: string })?.placeId === 'memorial-union',
    `"where is the MU" → Memorial Union (${show('where is the MU')})`,
  );
  check((ask('how do i get to the gym').reply.go as { placeId?: string })?.placeId === 'anna-fascitelli', `"the gym" → the fitness center`);

  // A question about a building is answered from the site's data.
  const bath = ask('does swan hall have a bathroom').reply;
  check(/Yes/.test(bath.text) && /each floor/.test(bath.text) && !bath.go, `"does swan hall have a bathroom" → answered (${bath.text})`);
  const elev = ask('is there an elevator in swan hall?').reply;
  check(/has an elevator/.test(elev.text), `elevator question answered (${elev.text})`);
  const follow = ask('does it have an elevator', { placeId: 'swan-hall' }).reply;
  check(/Swan Hall has an elevator/.test(follow.text), `follow-up "does it have an elevator" uses the last place (${follow.text})`);
  const what = ask('what about tyler hall', { placeId: 'swan-hall', attr: 'bathroom' }).reply;
  check(
    /Tyler/.test(what.text) && /bathroom/i.test(what.text) && !what.go,
    `"what about tyler hall" keeps the question (${what.text.slice(0, 80)})`,
  );
  const unknown = ask('does washburn hall have a bathroom').reply;
  check(
    /don't have bathroom details/.test(unknown.text) && unknown.actions?.some((a) => a.kind === 'nearest') === true,
    `unknown facts aren't guessed (${unknown.text.slice(0, 60)})`,
  );
  check(/menu/i.test(ask('what is on the menu at taste of korea').reply.text), 'a menu question opens the menu');

  // Health.
  for (const q of ['headache, where to go?', 'I have a fever', 'i feel sick', 'my throat is sore', 'where can i get a flu shot']) {
    const r = ask(q).reply;
    check(
      r.actions?.some((a) => a.kind === 'open' && a.href === '/health') === true && !r.go,
      `"${q}" → recommends Health Services (${r.text.slice(0, 60)})`,
    );
  }
  check(/911/.test(ask('my friend is unconscious').reply.text), 'an emergency says to call 911');
  check(/988/.test(ask('i want to kill myself').reply.text), 'a crisis gives 988');
  check(
    /Open until|closed/.test(ask('is health services open').reply.text),
    `Health Services hours (${ask('is health services open').reply.text.slice(0, 90)})`,
  );

  // Closest places of a kind.
  for (const [q, cat] of [
    ['closest bathroom', 'restroom'],
    ['I need to pee', 'restroom'],
    ['where can i print', 'printing'],
    ['where can I park', 'parking'],
  ] as const) {
    const r = ask(q).reply;
    check(r.go?.kind === 'nearest' && r.go.category === cat, `"${q}" → closest ${cat} (${show(q)})`);
  }
  check(ask('im hungry').reply.actions?.some((a) => a.kind === 'nearest') === true, '"im hungry" → places to eat');

  // Pages.
  check(ask('when is the next shuttle?').reply.actions?.[0]?.kind === 'open', 'shuttle question → Shuttle page');
  check(ask('shuttle').reply.go?.kind === 'open', '"shuttle" → goes to the Shuttle page');
  check(
    ask('what events are happening this week').reply.actions?.some((a) => a.kind === 'open' && a.href === '/clubs') === true,
    'events → Clubs & Events',
  );

  // Small talk.
  for (const q of ['hi', 'hello emily', 'how are you', 'thanks!', 'who are you', 'tell me a joke', 'what can you do'])
    check(!ask(q).reply.go && !/not sure|don’t know that/.test(ask(q).reply.text), `"${q}" → ${ask(q).reply.text.slice(0, 60)}`);

  // Unclear names ask which one.
  const fasc = ask('fascitelli').reply;
  check(!fasc.go && (fasc.actions?.length ?? 0) >= 2, `"fascitelli" asks which one (${fasc.actions?.map((a) => a.label).join(', ')})`);
  // Nonsense doesn't send anyone anywhere.
  check(!ask('purple elephant banana').reply.go, 'nonsense → no action');

  // Speed: every answer is instant.
  const t0 = performance.now();
  for (let i = 0; i < 200; i++) ask('does swan hall have a bathroom');
  const ms = (performance.now() - t0) / 200;
  check(ms < 5, `answers in ${ms.toFixed(2)} ms`);

  process.exit(failures ? 1 : 0);
})();
