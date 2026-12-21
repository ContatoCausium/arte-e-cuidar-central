import { useState } from 'react';
import { useWidth } from './useWidth';

/** Colunas de uma série: barras ≤24 px, topo arredondado 4 px, rótulo só no pico, tooltip por faixa. */
export function ColumnChart({ values, labels, tickEvery = 3, unit, color = 'var(--chart-1)', ariaLabel, tipTitle }: {
  values: number[]; labels: string[]; tickEvery?: number; unit: string; color?: string; ariaLabel: string; tipTitle: (i: number) => string;
}) {
  const [wrap, W] = useWidth<HTMLDivElement>();
  const H = 230, P = { l: 32, r: 8, t: 24, b: 28 };
  const iw = W - P.l - P.r, ih = H - P.t - P.b, n = values.length;
  const max = niceMax(Math.max(...values));
  const step = max / 4;
  const band = iw / n, bw = Math.min(24, band - 6);
  const peak = values.indexOf(Math.max(...values));
  const [hover, setHover] = useState<number | null>(null);
  const y = (v: number) => P.t + ih - (v / max) * ih;
  return (
    <div className="chart" ref={wrap} onPointerLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel}>
        {[0, 1, 2, 3, 4].map((k) => (
          <g key={k}>
            <line className={k ? 'grid' : 'base'} x1={P.l} x2={W - P.r} y1={y(k * step)} y2={y(k * step)} />
            <text className="tick" x={P.l - 8} y={y(k * step) + 4} textAnchor="end">{k * step}</text>
          </g>
        ))}
        {values.map((v, i) => {
          const cx = P.l + (i + 0.5) * band, x = cx - bw / 2, top = y(v), r = Math.min(4, (P.t + ih - top) / 2);
          return (
            <g key={i}>
              {v > 0 && <path fill={color} opacity={hover === null || hover === i ? 1 : 0.55}
                d={`M${x},${P.t + ih}V${top + r}q0,-${r} ${r},-${r}h${bw - 2 * r}q${r},0 ${r},${r}V${P.t + ih}z`} />}
              {i % tickEvery === 0 && <text className="tick" x={cx} y={H - 8} textAnchor="middle">{labels[i]}</text>}
              {i === peak && <text className="val" x={cx} y={top - 8} textAnchor="middle">{v}</text>}
              <rect x={P.l + i * band} y={P.t} width={band} height={ih} fill="transparent" onPointerEnter={() => setHover(i)} />
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <div className="tip" style={{ left: `${((P.l + (hover + 0.5) * band) / W) * 100}%`, top: `${(y(values[hover]) / H) * 100}%` }}>
          <b>{tipTitle(hover)}</b>
          <div className="row"><span><i className="sw" style={{ background: color }} />{unit}</span><span>{values[hover]}</span></div>
        </div>
      )}
    </div>
  );
}

function niceMax(v: number) {
  if (v <= 0) return 4;
  const pow = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 4, 5, 10]) if (m * pow >= v) return (m * pow) % 4 === 0 ? m * pow : Math.ceil((m * pow) / 4) * 4;
  return 10 * pow;
}
