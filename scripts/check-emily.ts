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
  // Place details load on demand; Emily's chat loads them all before answering.
  await (await import('../src/data/places/store')).loadAllDetails();
  const now = Date.parse('2026-12-07T15:00:00Z'); // a Monday, 10 a.m. in Kingston
  const ask = (q: string, memory = {}) => reply(q, { now, memory });
  const about = (topic: object) => ({ turns: [{ said: '', topic }] });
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
  const follow = ask('does it have an elevator', about({ placeId: 'swan-hall' })).reply;
  check(/Swan Hall has an elevator/.test(follow.text), `follow-up "does it have an elevator" uses the last place (${follow.text})`);
  const what = ask('what about tyler hall', about({ placeId: 'swan-hall', attr: 'bathroom' })).reply;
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

  // Harder questions: several parts, answered by walking the knowledge graph.
  const tue3pm = Date.parse('2026-12-01T20:00:00Z'); // a Tuesday, 3 p.m. in Kingston
  const hard = (q: string, memory = {}) => reply(q, { now: tue3pm, memory }).reply;
  const coffee = hard('is there coffee near swan hall');
  check(
    /Coffee near Swan Hall/.test(coffee.text) && /Bru RI/.test(coffee.text) && /m\)/.test(coffee.text),
    `coffee near a building, by distance (${coffee.text.split('\n')[1]})`,
  );
  const late = hard('pizza open after 11');
  check(
    /High 1, until midnight/.test(late.text) && !/Kingston Pizza/.test(late.text),
    `opening hours at a time: pizza after 11 PM is High 1 only (${late.text.replace(/\n/g, ' ')})`,
  );
  const sat1am = reply('is high 1 open at 1am on saturday', { now: tue3pm }).reply.text;
  check(
    /Yes, High 1 is open Saturday at 1 AM, until 2 AM/.test(sat1am),
    `a Friday-night close past midnight counts on Saturday morning (${sat1am.slice(0, 60)})`,
  );
  const cheap = hard('cheapest pizza');
  check(/Slice of Cheese at High 1: \$5\.95/.test(cheap.text), `cheapest item from the menus (${cheap.text.split('\n')[1]})`);
  check(/Cheeseburger at Albie’s Place: \$/.test(hard('how much is a cheeseburger at albies').text), 'a price at one restaurant');
  check(
    /Taste of Korea has/.test(hard('where can I get bibimbap').text) || /Taste of Korea/.test(hard('where can I get bibimbap').text),
    'a menu item finds its restaurant',
  );
  const union = hard('whats happening in the union this week');
  check(/^Events at Memorial Union this week:/.test(union.text), `events at a place in a time window (${union.text.split('\n')[1]})`);
  const free = hard('free food tomorrow');
  check(
    /^Events with free food tomorrow:/.test(free.text) && /Wed, Dec 2/.test(free.text) && !/Tue, Dec 1/.test(free.text),
    'free food, tomorrow only',
  );
  check(/^Buildings with elevators near The Quad:/.test(hard('buildings with elevators near the quad').text), 'a feature near a place');
  check(
    /^Coffee in Memorial Union:/.test(hard('coffee in the union').text) && /Dunkin/.test(hard('coffee in the union').text),
    'food inside a building',
  );
  check(/^Parking lots near Ryan Center:\n• Ram Lot/.test(hard('parking near ryan center').text), 'the closest lot to the arena');
  const far = hard('how far is hope commons from swan hall');
  check(
    /Hope Commons is about an? \d+ min walk \([\d.]+ mi\) from Swan Hall/.test(far.text),
    `distance between two places by A* (${far.text})`,
  );
  check(
    (hard('how do i get from the union to tyler hall').go as { fromId?: string })?.fromId === 'memorial-union',
    'directions from one place to another',
  );
  check(
    /1\. Open the Patient Portal/.test(hard('how do i book an appointment').text),
    'an open question answered from the Health Services page (BM25)',
  );
  check(/copays are usually \$0 to \$15/.test(hard('what is the pharmacy copay').text), 'pharmacy copay from the site text');
  check(/Free\. The campus shuttles/.test(hard('is the shuttle free').text), 'shuttle fare from the site text');
  check(/no weekends/.test(hard('does the shuttle run on weekends').text), 'shuttle days from the site text');
  check(
    /RCF Sunday Evening Worship/.test(hard('when does rhody christian fellowship meet').text),
    'a club’s next meeting (club → events edge)',
  );
  const typos = hard('dirrections to carrothers libary');
  check((typos.go as { placeId?: string })?.placeId === 'carothers', 'three typos fixed by the typo index');
  check(/Open right now:|open right now:/.test(hard('whats open now').text), 'what’s open now');

  // The wider campus: classroom buildings, dorms, offices.
  check((hard('bliss hall').go as { placeId?: string })?.placeId === 'bliss-hall', 'Bliss Hall (a classroom building) is a place');
  const dorm = hard('closest dorm');
  check(
    dorm.go?.kind === 'nearest' && (dorm.go as { category?: string }).category === 'residence',
    '"closest dorm" finds the nearest residence hall, not Dorr Hall',
  );
  check(/^Dorms near Hope Commons:\n• Peck Hall/.test(hard('dorms near hope commons').text), 'dorms near a dining hall');
  check(hard('butterfield').actions?.length === 2 && !hard('butterfield').go, '"butterfield" asks: the dining hall or the dorm');

  // Conversations: each message is read against what was just being discussed.
  type Answer = ReturnType<typeof ask>['reply'];
  const talk = (...said: string[]): Answer => {
    let memory: ReturnType<typeof ask>['memory'] = {};
    let last!: Answer;
    for (const q of said) ({ reply: last, memory } = reply(q, { now: tue3pm, memory }));
    return last;
  };
  const goes = (r: Answer) => (r.go as { placeId?: string } | undefined)?.placeId;
  const follows = (said: string[], ok: (r: Answer) => boolean) => {
    const r = talk(...said);
    check(ok(r), `${said.map((q) => `“${q}”`).join(' → ')}: ${r.text.replace(/\n/g, ' ').slice(0, 90)}`);
  };
  const open = 'when does health services open?';
  follows([open, 'where is it?'], (r) => /Health Services is at 6 Butterfield Road/.test(r.text) && !r.go);
  follows([open, 'is it open tomorrow?'], (r) => /open 8 AM – 8 PM tomorrow/.test(r.text));
  follows([open, 'is it open at 10pm?'], (r) => /^No, it’s closed at 10 PM/.test(r.text));
  follows([open, 'whats their number'], (r) => /401-874-2246/.test(r.text));
  follows([open, 'ok thanks', 'how do i get there'], (r) => goes(r) === 'health-services');
  follows([open, 'where is it?', 'hours?'], (r) => /Potter Building/.test(r.text));
  follows(['i have a headache', 'thanks, where is it'], (r) => /6 Butterfield Road/.test(r.text));
  follows(['swan hall', 'where is it'], (r) => /60 Upper College Road/.test(r.text));
  follows(['swan hall', 'is there parking near it'], (r) => /^Parking lots near Swan Hall/.test(r.text));
  follows(['swan hall', 'any food nearby?'], (r) => /near Swan Hall/.test(r.text));
  follows(['swan hall', 'is there coffee there'], (r) => /in Swan Hall/.test(r.text));
  follows(['tyler hall', 'how far is it from hope commons'], (r) => /Tyler Hall is about .* from Hope Commons/.test(r.text));
  follows(['swan hall', 'can dogs go in it'], (r) => /not sure about that for Swan Hall/.test(r.text));
  // Lists.
  follows(['coffee near swan hall', 'the second one'], (r) => goes(r) === '193-coffee');
  follows(['coffee near swan hall', 'take me there'], (r) => /Which one/.test(r.text) && r.actions?.length === 3);
  follows(['coffee near swan hall', 'which one is closest'], (r) => r.go?.kind === 'nearest');
  follows(['coffee near swan hall', 'what about pizza?'], (r) => /^Pizza near Swan Hall/.test(r.text));
  follows(['coffee near swan hall', 'what about near tyler hall'], (r) => /^Coffee near Tyler Hall/.test(r.text));
  follows(['pizza near swan hall', 'are any of them open now?'], (r) => /^Pizza open right now near Swan Hall/.test(r.text));
  follows(['pizza open after 11', 'where is it?'], (r) => /High 1 is at/.test(r.text));
  // Events, clubs, the shuttle.
  follows(['whats happening in the union this week', 'where is the first one', 'what about tomorrow?'], (r) =>
    /^Events at Memorial Union tomorrow/.test(r.text),
  );
  follows(['when does rhody christian fellowship meet', 'tell me more about them'], (r) => /^Rhody Christian Fellowship/.test(r.text));
  follows(['when is the next shuttle?', 'is it free'], (r) => /^Shuttle fares: Free/.test(r.text));
  // Emily's own question keeps the one she was asked.
  follows(
    ['does butterfield have a bathroom', 'Butterfield Hall'],
    (r) => /Butterfield Hall/.test(r.text) && /bathroom/.test(r.text) && !r.go,
  );
  // A change of subject is a change of subject: "it" never reaches back past it.
  follows(['swan hall', 'closest bathroom', 'where is it'], (r) => /Which place do you mean/.test(r.text));
  follows(['swan hall', 'im hungry', 'where is it'], (r) => !/Swan Hall/.test(r.text));
  follows(['swan hall', 'when is the next shuttle?', 'where is it'], (r) => /Shuttle page/.test(r.text));
  follows(['swan hall', 'where is tyler hall'], (r) => goes(r) === 'tyler');
  follows(['swan hall', 'whats open now'], (r) => /^Places open right now/.test(r.text));
  follows(['swan hall', 'bathroom'], (r) => r.go?.kind === 'nearest');
  follows(['swan hall', 'hi'], (r) => /Hi|Hey|Hello/.test(r.text));
  follows(['where is it?'], (r) => /Which place do you mean/.test(r.text));
  follows([open, 'my friend is unconscious there'], (r) => /911/.test(r.text) && !/6 Butterfield/.test(r.text));

  // Each data structure does less work than the naive way, and every answer is fast.
  const { runEmilyBench }: typeof import('../src/features/emily/bench') = await import('../src/features/emily/bench');
  const bench = runEmilyBench();
  console.log(`\n      ${JSON.stringify(bench.sizes)}`);
  for (const s of bench.steps) {
    console.log(
      `      ${s.step.padEnd(16)} ${s.structure.padEnd(22)} ${s.fastUs.toFixed(1).padStart(7)} µs ${String(Math.round(s.fastWork)).padStart(6)} ${s.unit}` +
        `   vs ${s.naive}: ${s.naiveUs.toFixed(1).padStart(7)} µs ${String(Math.round(s.naiveWork)).padStart(6)}`,
    );
    check(
      s.fastWork < s.naiveWork,
      `${s.structure} reads less than “${s.naive.toLowerCase()}” (${Math.round(s.fastWork)} vs ${Math.round(s.naiveWork)} ${s.unit})`,
    );
  }
  check(
    bench.answerWorstUs < 5000,
    `every sample answer under 5 ms (average ${(bench.answerUs / 1000).toFixed(2)} ms, slowest ${(bench.answerWorstUs / 1000).toFixed(2)} ms)`,
  );

  // Speed: every answer is instant.
  const t0 = performance.now();
  for (let i = 0; i < 200; i++) ask('does swan hall have a bathroom');
  const ms = (performance.now() - t0) / 200;
  check(ms < 5, `answers in ${ms.toFixed(2)} ms`);

  process.exit(failures ? 1 : 0);
})();
