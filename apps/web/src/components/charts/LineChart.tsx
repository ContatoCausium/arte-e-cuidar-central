import { useState } from 'react';
import { useWidth } from './useWidth';

export interface Series { name: string; color: string; values: number[] }

/** Linhas de 2 px, ponto final com anel, valor no fim, linha de referência tracejada e crosshair. */
export function LineChart({ series, labels, max, refLine, fmt, ariaLabel }: {
  series: Series[]; labels: string[]; max: number; refLine?: { value: number; label: string }; fmt: (v: number) => string; ariaLabel: string;
}) {
  const [wrap, W] = useWidth<HTMLDivElement>();
  const H = 260, P = { l: 36, r: 72, t: 16, b: 28 };
  const iw = W - P.l - P.r, ih = H - P.t - P.b, n = labels.length;
  const X = (i: number) => P.l + (i * iw) / (n - 1);
  const Y = (v: number) => P.t + ih - (v / max) * ih;
  const [hover, setHover] = useState<number | null>(null);
  const path = (a: number[]) => a.map((v, i) => `${i ? 'L' : 'M'}${X(i)},${Y(v)}`).join('');
  return (
    <div className="chart" ref={wrap}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel}
        onPointerMove={(e) => {
          const b = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const sx = ((e.clientX - b.left) / b.width) * W;
          setHover(Math.max(0, Math.min(n - 1, Math.round(((sx - P.l) / iw) * (n - 1)))));
        }}
        onPointerLeave={() => setHover(null)}>
        {[0, 0.25, 0.5, 0.75, 1].map((k) => (
          <g key={k}>
            <line className={k ? 'grid' : 'base'} x1={P.l} x2={W - P.r} y1={Y(k * max)} y2={Y(k * max)} />
            <text className="tick" x={P.l - 8} y={Y(k * max) + 4} textAnchor="end">{k * max}</text>
          </g>
        ))}
        {labels.map((l, i) => i % 2 === 0 && <text key={i} className="tick" x={X(i)} y={H - 8} textAnchor="middle">{l}</text>)}
        {refLine && (
          <g>
            <line className="ref" x1={P.l} x2={W - P.r} y1={Y(refLine.value)} y2={Y(refLine.value)} />
            <text className="ref-label" x={W - P.r + 8} y={Y(refLine.value) + 4}>{refLine.label}</text>
          </g>
        )}
        {series.map((s) => <path key={s.name} d={path(s.values)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />)}
        {series.map((s) => {
          const v = s.values[n - 1];
          return (
            <g key={s.name}>
              <circle cx={X(n - 1)} cy={Y(v)} r={4.5} fill={s.color} stroke="var(--surface)" strokeWidth={2} />
              <text className="val" x={X(n - 1) + 10} y={Y(v) + 4}>{fmt(v)}</text>
            </g>
          );
        })}
        {hover !== null && (
          <g>
            <line className="base" x1={X(hover)} x2={X(hover)} y1={P.t} y2={P.t + ih} />
            {series.map((s) => <circle key={s.name} cx={X(hover)} cy={Y(s.values[hover])} r={4.5} fill={s.color} stroke="var(--surface)" strokeWidth={2} />)}
          </g>
        )}
      </svg>
      {hover !== null && (
        <div className="tip" style={{ left: `${(X(hover) / W) * 100}%`, top: `${(Y(Math.max(...series.map((s) => s.values[hover]))) / H) * 100}%` }}>
          <b>{labels[hover]}</b>
          {series.map((s) => <div key={s.name} className="row"><span><i className="sw" style={{ background: s.color }} />{s.name}</span><span>{fmt(s.values[hover])}</span></div>)}
        </div>
      )}
    </div>
  );
}
