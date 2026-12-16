import { useState } from 'react';
import type { SeriesPoint } from '@/lib/algorithms/common';
import { fmtUs } from './BenchmarkChart';

export type AlgoSeries = { id: string; label: string; color: string; points: SeriesPoint[]; inUse?: boolean };

const INK = '#0b0b0b';
const INK_2 = '#52514e';
const GRID = '#e6e5e1';
const SURFACE = '#ffffff';

const W = 640;
const H = 300;
const M = { top: 14, right: 20, bottom: 44, left: 64 };
const PW = W - M.left - M.right;
const PH = H - M.top - M.bottom;

const fmtN = (n: number) => (n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(2)}M` : n >= 1000 ? `${+(n / 1000).toFixed(1)}k` : String(n));
const fmtTick = (us: number) => (us >= 1000 ? `${us / 1000} ms` : `${us} µs`);

/**
 * Time per question against the size of the data, both axes logarithmic, one
 * line per algorithm. Hover a column for every algorithm's value at that size.
 */
export function AlgoChart({ series, xLabel, unit }: { series: AlgoSeries[]; xLabel: string; unit: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const ns = [...new Set(series.flatMap((s) => s.points.map((p) => p.n)))].sort((a, b) => a - b);
  if (!ns.length) return null;
  const values = series.flatMap((s) => s.points.map((p) => p.us)).filter((v) => v > 0);
  const xMin = Math.log10(ns[0]);
  const xMax = Math.log10(ns[ns.length - 1]);
  const yMin = Math.floor(Math.log10(Math.min(...values)));
  const yMax = Math.ceil(Math.log10(Math.max(...values)));
  const x = (n: number) => M.left + (xMax === xMin ? PW / 2 : ((Math.log10(n) - xMin) / (xMax - xMin)) * PW);
  const y = (us: number) => M.top + PH - ((Math.log10(Math.max(us, 10 ** yMin)) - yMin) / Math.max(1, yMax - yMin)) * PH;
  const yTicks = Array.from({ length: yMax - yMin + 1 }, (_, i) => 10 ** (yMin + i));
  const colEdge = (i: number) => (i <= 0 ? M.left : i >= ns.length ? M.left + PW : (x(ns[i - 1]) + x(ns[i])) / 2);
  const hn = hover === null ? null : ns[hover];
  // Lines drawn back to front, so the one in use sits on top.
  const ordered = [...series].sort((a, b) => Number(!!a.inUse) - Number(!!b.inUse));

  return (
    <div style={{ position: 'relative', width: '100%', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: 16, rowGap: 4, marginBottom: 8, fontSize: 13, color: INK_2 }}>
        {series.map((s) => (
          <span key={s.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 14, height: 3, borderRadius: 2, background: s.color, display: 'inline-block' }} />
            {s.label}
            {s.inUse ? <b style={{ color: INK }}> (in use)</b> : null}
          </span>
        ))}
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        role="img"
        aria-label={`Time per ${unit} against ${xLabel.toLowerCase()}, one line per algorithm. The table below has every value.`}
      >
        {yTicks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={M.left + PW} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} />
            <text x={M.left - 8} y={y(t)} fontSize={11} fill={INK_2} textAnchor="end" dominantBaseline="middle">
              {fmtTick(t)}
            </text>
          </g>
        ))}
        {ns.map((n) => (
          <text key={n} x={x(n)} y={M.top + PH + 18} fontSize={11} fill={INK_2} textAnchor="middle">
            {fmtN(n)}
          </text>
        ))}
        <text x={M.left + PW / 2} y={H - 6} fontSize={11} fill={INK_2} textAnchor="middle">
          {xLabel} (log scale)
        </text>
        <text x={14} y={M.top + PH / 2} fontSize={11} fill={INK_2} textAnchor="middle" transform={`rotate(-90 14 ${M.top + PH / 2})`}>
          Time per {unit} (log scale)
        </text>

        {hn !== null && <line x1={x(hn)} x2={x(hn)} y1={M.top} y2={M.top + PH} stroke={INK_2} strokeWidth={1} strokeDasharray="3 3" />}

        {ordered.map((s) => (
          <g key={s.id}>
            <path
              d={s.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.n)},${y(p.us)}`).join(' ')}
              fill="none"
              stroke={s.color}
              strokeWidth={s.inUse ? 3 : 2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {s.points.map((p) => (
              <circle key={p.n} cx={x(p.n)} cy={y(p.us)} r={p.n === hn ? 5.5 : 4} fill={s.color} stroke={SURFACE} strokeWidth={2} />
            ))}
          </g>
        ))}

        {ns.map((n, i) => (
          <rect
            key={n}
            x={colEdge(i)}
            y={M.top}
            width={Math.max(1, colEdge(i + 1) - colEdge(i))}
            height={PH}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          />
        ))}
      </svg>

      {hn !== null && (
        <div
          style={{
            position: 'absolute',
            left: `${(x(hn) / W) * 100}%`,
            top: 40,
            transform: `translateX(${hover === ns.length - 1 ? '-105%' : hover === 0 ? '5%' : '-50%'})`,
            background: SURFACE,
            border: `1px solid ${GRID}`,
            borderRadius: 8,
            boxShadow: '0 4px 14px rgba(4,30,66,.12)',
            padding: '8px 10px',
            fontSize: 12,
            color: INK,
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: 4 }}>
            {hn.toLocaleString()} {xLabel.toLowerCase()}
          </div>
          {[...series]
            .map((s) => ({ s, v: s.points.find((p) => p.n === hn)?.us }))
            .filter((r) => r.v !== undefined)
            .sort((a, b) => a.v! - b.v!)
            .map(({ s, v }) => (
              <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 6, color: INK_2 }}>
                <span style={{ width: 12, height: 3, borderRadius: 2, background: s.color, display: 'inline-block' }} />
                <span style={{ color: INK, fontWeight: 600, minWidth: 54 }}>{fmtUs(v!)}</span>
                {s.label}
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
