// The Performance page's section on Emily: each step of answering a question,
// its data structure, and how it compares with the naive way, measured live.
// Shown only while Emily is turned on (src/features/flags.ts).
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { MaterialCommunityIcons } from '@/components/Icon';
import { breakpoints, colors, radius, shadow } from '@/theme';
import type { BenchStep } from './bench';

const AVATAR = require('../../../assets/emily/emily.webp');

type Result = { steps: BenchStep[]; answerUs: number; answerWorstUs: number; routeUs: number; sizes: Record<string, number> };

const fmt = (us: number) =>
  us < 1 ? `${(us * 1000).toFixed(0)} ns` : us < 1000 ? `${us.toFixed(us < 10 ? 1 : 0)} µs` : `${(us / 1000).toFixed(2)} ms`;
const count = (n: number) => Math.round(n).toLocaleString();
const SINGULAR: Record<string, string> = {
  'words compared': 'word compared',
  steps: 'step',
  'entries read': 'entry read',
  'edges read': 'edge read',
};
const units = (n: number, unit: string) => `${count(n)} ${Math.round(n) === 1 ? (SINGULAR[unit] ?? unit) : unit}`;

export default function EmilyBench() {
  const { width } = useWindowDimensions();
  const compact = width < breakpoints.tablet;
  const [result, setResult] = useState<Result>();
  const [running, setRunning] = useState(false);

  const run = () => {
    setRunning(true);
    // Let "Running…" paint, then measure (loading the code and building the indexes the first time).
    setTimeout(async () => {
      // Emily reads every place's details, which load on demand.
      await (await import('@/data/places/store')).loadAllDetails();
      const { runEmilyBench } = await import('./bench');
      setResult(runEmilyBench());
      setRunning(false);
    }, 30);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Image source={AVATAR} style={styles.avatar} />
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>Emily · experimental</Text>
          <Text style={[styles.title, compact && styles.titleCompact]}>How Emily answers so fast</Text>
        </View>
      </View>
      <Text style={styles.lead}>
        Emily answers on your device in four steps. Each uses a data structure that reads only what the question is about, where the naive
        way reads everything. Run it to time both in this browser.
      </Text>

      <View style={styles.card}>
        {!result ? (
          <Text style={styles.empty}>{running ? 'Measuring…' : 'Run the benchmark to time each step against the naive way.'}</Text>
        ) : (
          <>
            <View style={[styles.tiles, compact && styles.tilesCompact]}>
              <Tile value={fmt(result.answerUs)} label="average whole answer" />
              <Tile value={fmt(result.answerWorstUs)} label="slowest sample answer" />
              <Tile value={fmt(result.routeUs)} label="one walking route between two buildings (A*)" />
            </View>
            {result.steps.map((s, i) => (
              <View key={s.step} style={styles.step}>
                <View style={styles.stepHead}>
                  <Text style={styles.stepNum}>{i + 1}</Text>
                  <Text style={styles.stepTitle}>{s.step}</Text>
                  <View style={styles.speedup}>
                    <Text style={styles.speedupText}>{(s.naiveUs / s.fastUs).toFixed(0)}× faster</Text>
                  </View>
                </View>
                <View style={[styles.compare, compact && styles.compareCompact]}>
                  <View style={[styles.side, styles.sideFast]}>
                    <Text style={styles.sideName}>{s.structure}</Text>
                    <Text style={styles.sideValue}>{fmt(s.fastUs)}</Text>
                    <Text style={styles.sideNote}>
                      {units(s.fastWork, s.unit)} · {s.complexity}
                    </Text>
                  </View>
                  <View style={styles.side}>
                    <Text style={styles.sideName}>{s.naive}</Text>
                    <Text style={[styles.sideValue, styles.muted]}>{fmt(s.naiveUs)}</Text>
                    <Text style={styles.sideNote}>
                      {units(s.naiveWork, s.unit)} · {s.naiveComplexity}
                    </Text>
                  </View>
                </View>
              </View>
            ))}
            <Text style={styles.note}>
              Emily knows {count(result.sizes.words)} words, {count(result.sizes.phrases)} names and phrases, {count(result.sizes.passages)}{' '}
              passages of site text, and a graph of {count(result.sizes.nodes)} things linked by {count(result.sizes.edges)} facts, built
              once in {result.sizes.buildMs} ms when the chat first opens. Each time repeats its step until 20 ms have passed, since
              browsers round their clock. Answers that need a walking route between two buildings run A* on the campus paths the first time,
              then remember it.
            </Text>
          </>
        )}
        <Pressable style={[styles.run, running && styles.runDisabled]} disabled={running} onPress={run} accessibilityRole="button">
          <MaterialCommunityIcons name="play" size={18} color={colors.white} />
          <Text style={styles.runText}>{running ? 'Running…' : result ? 'Run again' : 'Run Emily’s benchmark'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Tile({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileValue}>{value}</Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 16, marginTop: 24 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 48, height: 48, borderRadius: 24 },
  eyebrow: { fontSize: 13, fontWeight: '700', color: colors.keaney, textTransform: 'uppercase', letterSpacing: 1 },
  title: { fontSize: 28, fontWeight: '800', color: colors.navy },
  titleCompact: { fontSize: 23 },
  lead: { fontSize: 15, lineHeight: 22, color: colors.textMuted, maxWidth: 720 },
  card: { backgroundColor: colors.white, borderRadius: radius.lg, padding: 20, gap: 16, ...shadow.card },
  empty: { fontSize: 15, color: colors.textMuted, textAlign: 'center', paddingVertical: 28 },
  tiles: { flexDirection: 'row', gap: 12 },
  tilesCompact: { flexDirection: 'column' },
  tile: { flex: 1, padding: 14, borderRadius: radius.md, backgroundColor: colors.background },
  tileValue: { fontSize: 26, fontWeight: '800', color: colors.navy, fontVariant: ['tabular-nums'] },
  tileLabel: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  step: { gap: 10, paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.border },
  stepHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.navy,
    color: colors.white,
    textAlign: 'center',
    lineHeight: 24,
    fontSize: 13,
    fontWeight: '800',
    overflow: 'hidden',
  },
  stepTitle: { flex: 1, fontSize: 16, fontWeight: '800', color: colors.navy },
  speedup: { backgroundColor: '#E7F6EE', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  speedupText: { color: '#0E7A4B', fontWeight: '800', fontSize: 13, fontVariant: ['tabular-nums'] },
  compare: { flexDirection: 'row', gap: 10 },
  compareCompact: { flexDirection: 'column' },
  side: { flex: 1, padding: 12, borderRadius: radius.md, backgroundColor: colors.background, gap: 2 },
  sideFast: { backgroundColor: colors.keaneyTint },
  sideName: { fontSize: 13, fontWeight: '700', color: colors.navy },
  sideValue: { fontSize: 22, fontWeight: '800', color: colors.navy, fontVariant: ['tabular-nums'] },
  sideNote: { fontSize: 12, color: colors.textMuted },
  muted: { color: colors.textMuted },
  note: { fontSize: 12, color: colors.textMuted, lineHeight: 18 },
  run: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.navy,
    alignSelf: 'flex-start',
    paddingHorizontal: 20,
  },
  runDisabled: { opacity: 0.45 },
  runText: { color: colors.white, fontWeight: '700', fontSize: 15 },
});
