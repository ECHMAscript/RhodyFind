// The Performance page's "Other algorithms we could use" section: for the map
// and for Emily, several ways to do the same job, each with its Big O, run
// live on the same data and checked to give the same answers. None of these
// alternatives is used by the site.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { MaterialCommunityIcons } from '@/components/Icon';
import { AlgoChart, type AlgoSeries } from '@/components/AlgoChart';
import { fmtUs } from '@/components/BenchmarkChart';
import { FEATURES } from '@/features/flags';
import type { AlgoResult, SeriesPoint } from '@/lib/algorithms/common';
import { NAME_ALGOS } from '@/lib/algorithms/names';
import { NEAREST_ALGOS } from '@/lib/algorithms/nearest';
import { ROUTE_ALGOS } from '@/lib/algorithms/routes';
import { TYPO_ALGOS } from '@/lib/algorithms/typos';
import { breakpoints, colors, radius, shadow } from '@/theme';

// Validated categorical palette (dataviz default slots 1–6, adjacent pairs pass
// colour-blind checks on white). Lighter slots sit under 3:1 contrast, so every
// value is also in the table under the chart.
const PALETTE = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17'];

type LabResult = { results: AlgoResult[]; series?: Record<string, SeriesPoint[]>; caption: string };

type Algo = { id: string; name: string; build: string; query: string; how: string; effect: string; inUse?: boolean };

type LabProps = {
  algos: Algo[];
  icon: 'map-marker-radius' | 'walk' | 'spellcheck' | 'tag-search';
  title: string;
  job: string;
  symbols: string;
  chart?: { xLabel: string; unit: string };
  run: (progress: (msg: string) => void) => Promise<LabResult>;
};

const fmtWork = (n: number) =>
  n >= 1_000_000
    ? `${(n / 1_000_000).toFixed(1)}M`
    : n >= 10_000
      ? `${(n / 1000).toFixed(0)}k`
      : n >= 100
        ? Math.round(n).toLocaleString()
        : n.toFixed(n < 10 ? 1 : 0);
const fmtBuild = (ms: number) =>
  ms < 1 ? `${(ms * 1000).toFixed(0)} µs` : ms < 1000 ? `${ms.toFixed(ms < 10 ? 1 : 0)} ms` : `${(ms / 1000).toFixed(1)} s`;

function Lab({ algos, icon, title, job, symbols, chart, run }: LabProps) {
  const { width } = useWindowDimensions();
  const compact = width < breakpoints.tablet;
  const [result, setResult] = useState<LabResult>();
  const [status, setStatus] = useState<string>();

  const start = () => {
    setStatus('Starting…');
    // Let the button's state paint before the measuring starts.
    setTimeout(async () => {
      try {
        setResult(await run(setStatus));
      } finally {
        setStatus(undefined);
      }
    }, 30);
  };

  const inUse = result?.results.find((r) => r.inUse);
  const color = (i: number) => PALETTE[i % PALETTE.length];
  const series: AlgoSeries[] =
    result?.series && chart
      ? algos.map((a, i) => ({ id: a.id, label: a.name, color: color(i), points: result.series![a.id] ?? [], inUse: a.inUse }))
      : [];

  return (
    <View style={styles.card}>
      <View style={styles.labHead}>
        <View style={styles.labIcon}>
          <MaterialCommunityIcons name={icon} size={20} color={colors.navy} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.labTitle}>{title}</Text>
          <Text style={styles.labJob}>{job}</Text>
        </View>
      </View>
      <Text style={styles.symbols}>{symbols}</Text>

      <View style={styles.runRow}>
        <Pressable style={[styles.run, !!status && styles.runDisabled]} disabled={!!status} onPress={start} accessibilityRole="button">
          <MaterialCommunityIcons name="play" size={16} color={colors.white} />
          <Text style={styles.runText}>{status ? 'Running…' : result ? 'Run again' : 'Run in this browser'}</Text>
        </Pressable>
        <Text style={styles.note}>{status ?? (result ? '' : 'Times every method on the same questions.')}</Text>
      </View>

      {result && (
        <>
          {series.length > 0 && chart && <AlgoChart series={series} xLabel={chart.xLabel} unit={chart.unit} />}
          <Text style={styles.caption}>{result.caption}</Text>
        </>
      )}

      <View style={styles.rows}>
        {algos.map((a, i) => {
          const r = result?.results.find((x) => x.id === a.id);
          return (
            <View key={a.id} style={[styles.row, a.inUse && styles.rowInUse]}>
              <View style={[styles.rowTop, compact && styles.rowTopCompact]}>
                <View style={styles.nameCol}>
                  <View style={styles.nameLine}>
                    {chart && <View style={[styles.swatch, { backgroundColor: color(i) }]} />}
                    <Text style={styles.name}>{a.name}</Text>
                    {a.inUse && (
                      <View style={styles.badge}>
                        <Text style={styles.badgeText}>In use</Text>
                      </View>
                    )}
                  </View>
                  <View style={styles.oRow}>
                    <Text style={styles.oLabel}>Setup</Text>
                    <Text style={styles.o}>{a.build}</Text>
                    <Text style={styles.oLabel}>Per question</Text>
                    <Text style={[styles.o, styles.oMain]}>{a.query}</Text>
                  </View>
                </View>
                {r && (
                  <View style={[styles.stats, compact && styles.statsCompact]}>
                    <Stat value={fmtUs(r.queryUs)} label="per question" strong />
                    <Stat
                      value={inUse && !r.inUse ? ratio(r.queryUs / inUse.queryUs) : '—'}
                      label={r.inUse ? 'the one in use' : 'vs. in use'}
                    />
                    {r.work !== undefined && <Stat value={fmtWork(r.work)} label={r.workUnit ?? ''} />}
                    {r.buildMs !== undefined && <Stat value={fmtBuild(r.buildMs)} label="setup" />}
                  </View>
                )}
              </View>
              <Text style={styles.how}>{a.how}</Text>
              <Text style={styles.effect}>
                <Text style={styles.effectLead}>Effect: </Text>
                {a.effect}
              </Text>
              {r && !r.matches && <Text style={styles.warn}>⚠ Gave a different answer from the others on at least one question.</Text>}
            </View>
          );
        })}
      </View>

      {result && (
        <Text style={result.results.every((r) => r.matches) ? styles.verified : styles.warn}>
          {result.results.every((r) => r.matches)
            ? '✓ Every method gave the same answers, so only the speed differs.'
            : '⚠ Not every method agreed (see the marked rows).'}
        </Text>
      )}
    </View>
  );
}

const ratio = (x: number) =>
  x >= 10
    ? `${Math.round(x).toLocaleString()}× slower`
    : x >= 1.05
      ? `${x.toFixed(1)}× slower`
      : x <= 0.95
        ? `${(1 / x).toFixed(1)}× faster`
        : 'about the same';

function Stat({ value, label, strong }: { value: string; label: string; strong?: boolean }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, strong && styles.statStrong]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

// ——— The four comparisons ———

async function runNearest(progress: (m: string) => void): Promise<LabResult> {
  const { runNearestBench, NEAREST_SIZES } = await import('@/lib/algorithms/nearest');
  progress(`Measuring ${NEAREST_SIZES[0].toLocaleString()} places…`);
  const r = await runNearestBench((n) => {
    const next = NEAREST_SIZES[NEAREST_SIZES.indexOf(n) + 1];
    if (next) progress(`Measuring ${next.toLocaleString()} places…`);
  });
  const largest = NEAREST_SIZES[NEAREST_SIZES.length - 1];
  return {
    ...r,
    caption: `Random places over an area the size of campus, 200 searches at each size. The cards show ${largest.toLocaleString()} places. All five run in JavaScript here, so it compares the methods fairly (the map's own k-d tree is the C++ one measured above).`,
  };
}

async function runRoutes(progress: (m: string) => void): Promise<LabResult> {
  const { runRouteBench, ROUTES } = await import('@/lib/algorithms/routes');
  progress(`Measuring ${ROUTES} routes across campus…`);
  const r = await runRouteBench();
  return {
    results: r.results,
    caption: `The real campus walking network: ${r.nodes.toLocaleString()} points and ${r.edges.toLocaleString()} path segments, with the same ${ROUTES} random walks for every method. Timing is the average per route.`,
  };
}

async function loadEmily() {
  await (await import('@/data/places/store')).loadAllDetails();
  return (await import('@/features/emily/knowledge')).knowledge();
}

async function runTypos(progress: (m: string) => void): Promise<LabResult> {
  progress('Loading Emily’s words…');
  const k = await loadEmily();
  const { runTypoBench } = await import('@/lib/algorithms/typos');
  progress('Measuring Emily’s own vocabulary…');
  const r = await runTypoBench([...k.vocab], (n) => progress(`Measured ${n.toLocaleString()} words…`));
  return {
    results: r.results,
    series: r.series,
    caption: `10 real misspellings (“libary”, “carrothers”, “tyelr”…). The cards show Emily’s real vocabulary of ${r.realSize.toLocaleString()} words. Larger sizes on the chart add made-up words to show how each method would grow.`,
  };
}

async function runNames(progress: (m: string) => void): Promise<LabResult> {
  progress('Loading Emily’s names…');
  const k = await loadEmily();
  const { runNameBench, NAME_MESSAGES } = await import('@/lib/algorithms/names');
  const { tokens } = await import('@/features/emily/text');
  progress('Measuring…');
  const r = await runNameBench(k.matcher.list, NAME_MESSAGES.map(tokens));
  return {
    results: r.results,
    caption: `Emily’s real list of ${r.phrases.toLocaleString()} names and phrases, searched for in ${NAME_MESSAGES.length} sample messages such as “is there coffee near swan hall”.`,
  };
}

export default function AlgorithmsSection() {
  const { width } = useWindowDimensions();
  const compact = width < breakpoints.tablet;
  return (
    <View style={styles.wrap}>
      <Text style={styles.eyebrow}>Alternatives</Text>
      <Text style={[styles.title, compact && styles.titleCompact]}>Other algorithms we could use</Text>
      <Text style={styles.lead}>
        Every job the app does has more than one way to do it. Here are the main ones for the map and for Emily, with their Big O (how the
        work grows as the data grows) and a live race on the same data. Only the ones marked “In use” run on the site; the rest are here to
        compare.
      </Text>
      <View style={styles.legend}>
        <Text style={styles.legendTitle}>Reading Big O</Text>
        <Text style={styles.legendText}>
          O(1) stays the same however big things get · O(log n) grows very slowly (doubling the data adds one step) · O(√n) and O(n) grow
          with the data · O(n²) and worse blow up fast. “≈” means typical, not worst case.
        </Text>
      </View>

      <Text style={styles.group}>The map</Text>
      <Lab
        algos={NEAREST_ALGOS}
        icon="map-marker-radius"
        title="Finding the closest place"
        job="“Closest bathroom”, “Nearby” on each place page, snapping you to a path."
        symbols="n = number of places"
        chart={{ xLabel: 'Places', unit: 'search' }}
        run={runNearest}
      />
      <Lab
        algos={ROUTE_ALGOS}
        icon="walk"
        title="Finding a walking route"
        job="Directions between two places on the campus paths."
        symbols="V = points on the path network, E = path segments between them"
        run={runRoutes}
      />

      {FEATURES.emily && (
        <>
          <Text style={styles.group}>Emily</Text>
          <Lab
            algos={TYPO_ALGOS}
            icon="spellcheck"
            title="Fixing typos"
            job="Turning “libary” into “library” before reading a message."
            symbols="V = words Emily knows, L = letters in the word, k = typos allowed (1 or 2)"
            chart={{ xLabel: 'Words', unit: 'typo' }}
            run={runTypos}
          />
          <Lab
            algos={NAME_ALGOS}
            icon="tag-search"
            title="Spotting names in a message"
            job="Finding “Swan Hall”, “coffee” and “Memorial Union” inside what you typed."
            symbols="P = names Emily knows, n = words in your message, m = words in the longest name"
            run={runNames}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 16, marginTop: 24 },
  eyebrow: { fontSize: 13, fontWeight: '700', color: colors.keaney, textTransform: 'uppercase', letterSpacing: 1 },
  title: { fontSize: 28, fontWeight: '800', color: colors.navy },
  titleCompact: { fontSize: 24 },
  lead: { fontSize: 15, lineHeight: 22, color: colors.textMuted, maxWidth: 720 },
  legend: { padding: 14, borderRadius: radius.md, backgroundColor: colors.keaneyTint, gap: 4 },
  legendTitle: { fontSize: 13, fontWeight: '800', color: colors.navy },
  legendText: { fontSize: 13, lineHeight: 19, color: colors.text },
  group: { fontSize: 20, fontWeight: '800', color: colors.navy, marginTop: 8 },

  card: { backgroundColor: colors.white, borderRadius: radius.lg, padding: 20, gap: 14, ...shadow.card },
  labHead: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  labIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.keaneyTint, alignItems: 'center', justifyContent: 'center' },
  labTitle: { fontSize: 18, fontWeight: '800', color: colors.navy },
  labJob: { fontSize: 14, color: colors.textMuted, marginTop: 2 },
  symbols: { fontSize: 13, color: colors.text, fontStyle: 'italic' },

  runRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  run: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    backgroundColor: colors.navy,
  },
  runDisabled: { opacity: 0.5 },
  runText: { color: colors.white, fontWeight: '700', fontSize: 14 },
  note: { fontSize: 13, color: colors.textMuted },
  caption: { fontSize: 12, lineHeight: 18, color: colors.textMuted },

  rows: { gap: 10 },
  row: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 14, gap: 8 },
  rowInUse: { borderColor: colors.keaney, backgroundColor: '#F7FBFF' },
  rowTop: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  rowTopCompact: { flexDirection: 'column', gap: 10 },
  nameCol: { flex: 1, minWidth: 0, gap: 6 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  swatch: { width: 14, height: 4, borderRadius: 2 },
  name: { fontSize: 16, fontWeight: '800', color: colors.navy },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.navy },
  badgeText: { fontSize: 11, fontWeight: '800', color: colors.white, textTransform: 'uppercase', letterSpacing: 0.5 },
  oRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  oLabel: { fontSize: 11, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
  o: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.navy,
    backgroundColor: colors.background,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
    marginRight: 6,
    fontFamily: 'ui-monospace, Menlo, monospace',
  },
  oMain: { backgroundColor: colors.keaneyTint },
  stats: { flexDirection: 'row', gap: 14 },
  statsCompact: { flexWrap: 'wrap' },
  stat: { minWidth: 72 },
  statValue: { fontSize: 15, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  statStrong: { color: colors.navy, fontWeight: '800' },
  statLabel: { fontSize: 11, color: colors.textMuted },
  how: { fontSize: 14, lineHeight: 20, color: colors.text },
  effect: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
  effectLead: { fontWeight: '700', color: colors.navy },
  verified: { fontSize: 13, color: '#0E7A4B' },
  warn: { fontSize: 13, color: colors.danger },
});
