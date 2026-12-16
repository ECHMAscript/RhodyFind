import type { SeriesPoint } from '@/lib/algorithms/common';

export type AlgoSeries = { id: string; label: string; color: string; points: SeriesPoint[]; inUse?: boolean };

// The chart is drawn with SVG on the web (AlgoChart.web.tsx). In the native app
// the same numbers are in the table under it.
export function AlgoChart(_props: { series: AlgoSeries[]; xLabel: string; unit: string }) {
  return null;
}
