import { useState } from 'react';
import { useWidth } from './useWidth';

export interface PhaseSpan { name: string; color: string; from: number; to: number; ref: number | null; refLabel: string }

/** Colunas por semana em duas fases, com a linha de referência de cada fase. Semana sem dado fica vazia, com aviso. */
export function BeforeAfterChart({ values, labels, phases, max, unit, fmt, ariaLabel }: {
  values: (number | null)[]; labels: string[]; phases: PhaseSpan[]; max: number; unit: string; fmt: (v: number) => string; ariaLabel: string;
}) {
  const [wrap, W] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const H = 240, P = { l: 32, r: 12, t: 46, b: 28 };
  const iw = W - P.l - P.r, ih = H - P.t - P.b, n = values.length;
  const band = iw / n, bw = Math.min(24, band - 6);
  const y = (v: number) => P.t + ih - (v / max) * ih;
  const colorOf = (i: number) => phases.find((p) => i >= p.from && i < p.to)!.color;
  const every = n > 8 && W < 520 ? 2 : 1;
  return (
    <div className="chart" ref={wrap} onPointerLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel}>
        {[0, 0.25, 0.5, 0.75, 1].map((k) => (
          <g key={k}>
            <line className={k ? 'grid' : 'base'} x1={P.l} x2={W - P.r} y1={y(k * max)} y2={y(k * max)} />
            <text className="tick" x={P.l - 8} y={y(k * max) + 4} textAnchor="end">{k * max}</text>
          </g>
        ))}
        {values.map((v, i) => {
          const cx = P.l + (i + 0.5) * band, x = cx - bw / 2;
          const top = y(v ?? 0), r = Math.min(4, (P.t + ih - top) / 2);
          return (
            <g key={i}>
              {v !== null && v > 0 && <path fill={colorOf(i)} opacity={hover === null || hover === i ? 1 : 0.55}
                d={`M${x},${P.t + ih}V${top + r}q0,-${r} ${r},-${r}h${bw - 2 * r}q${r},0 ${r},${r}V${P.t + ih}z`} />}
              {i % every === 0 && <text className="tick" x={cx} y={H - 8} textAnchor="middle">{labels[i]}</text>}
              <rect x={P.l + i * band} y={P.t} width={band} height={ih} fill="transparent" onPointerEnter={() => setHover(i)} />
            </g>
          );
        })}
        {phases.map((p) => {
          const x1 = P.l + p.from * band + 3, x2 = P.l + p.to * band - 3;
          return (
            <g key={p.name} pointerEvents="none">
              <rect x={x1} y={8} width={8} height={8} rx={2} fill={p.color} />
              <text className="ref-label" x={x1 + 14} y={16} style={{ fill: 'var(--ink)' }}>{p.name}</text>
              <text className="tick" x={x1} y={33}>{p.refLabel}</text>
              {p.ref !== null && <line className="ref" x1={x1} x2={x2} y1={y(p.ref)} y2={y(p.ref)} style={{ stroke: 'var(--ink)' }} />}
              {p.from > 0 && <line className="base" x1={x1 - 3} x2={x1 - 3} y1={6} y2={P.t + ih} />}
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <div className="tip" style={{ left: `${((P.l + (hover + 0.5) * band) / W) * 100}%`, top: `${(y(values[hover] ?? 0) / H) * 100}%` }}>
          <b>Semana de {labels[hover]}</b>
          <div className="row"><span><i className="sw" style={{ background: colorOf(hover) }} />{unit}</span><span>{values[hover] === null ? 'Sem dados' : fmt(values[hover]!)}</span></div>
        </div>
      )}
    </div>
  );
}
