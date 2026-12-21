import { useEffect, useMemo, useRef, useState } from 'react';
import { availableUntil, poseAt, simulatedClip, type Point, type Pose, type ReplayEvent, type ReplayKind } from '../domain/replay';
import { CameraView } from './CameraView';
import { Pause, Play } from './icons';

const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const px = ([x, y]: Point) => `${(x * 640).toFixed(1)},${(y * 360).toFixed(1)}`;

/** Corpo em cápsulas: tronco, braços e pernas. Sem rosto, sem roupa, sem nada que identifique. */
export function Mannequin({ pose: p }: { pose: Pose }) {
  const line = (...pts: Point[]) => pts.map(px).join(' ');
  const neck: Point = [(p.shoulderL[0] + p.shoulderR[0]) / 2, (p.shoulderL[1] + p.shoulderR[1]) / 2];
  // De trás para a frente. Cada parte tem o próprio contorno, para o braço não sumir no tronco.
  const parts: ((extra: number) => React.ReactElement)[] = [
    (e) => <polyline points={line(p.hipL, p.kneeL, p.footL)} strokeWidth={9 + e} fill="none" />,
    (e) => <polyline points={line(p.hipR, p.kneeR, p.footR)} strokeWidth={9 + e} fill="none" />,
    (e) => <polygon points={line(p.shoulderL, p.shoulderR, p.hipR, p.hipL)} strokeWidth={9 + e} />,
    (e) => <polyline points={line(p.head, neck)} strokeWidth={7 + e} fill="none" />,
    (e) => <polyline points={line(p.shoulderL, p.elbowL, p.handL)} strokeWidth={7 + e} fill="none" />,
    (e) => <polyline points={line(p.shoulderR, p.elbowR, p.handR)} strokeWidth={7 + e} fill="none" />,
    (e) => <circle cx={p.head[0] * 640} cy={p.head[1] * 360} r={10 + e / 2} stroke="none" />,
  ];
  return (
    <g strokeLinecap="round" strokeLinejoin="round" className="mannequin">
      {parts.map((part, i) => <g key={i}><g className="mannequin__edge">{part(3)}</g><g className="mannequin__body">{part(0)}</g></g>)}
    </g>
  );
}

const fmtT = (t: number) => {
  const v = Math.round(t * 10) / 10;
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;
};
const spoken = (t: number) => {
  const s = Math.round(Math.abs(t));
  return s === 0 ? 'momento do alerta' : `${s} segundo${s === 1 ? '' : 's'} ${t < 0 ? 'antes' : 'depois'} do alerta`;
};

/** Replay do que aconteceu em volta do alerta, só com o boneco. */
export function Replay({ event, kind, code, label, detectedAt, now }: {
  event: ReplayEvent; kind: ReplayKind; code: string; label: string; detectedAt: number; now: number;
}) {
  const clip = useMemo(() => simulatedClip(event, kind), [event, kind]);
  const end = availableUntil(clip, detectedAt, now);
  const [t, setT] = useState(clip.from);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const endRef = useRef(end);
  endRef.current = end;

  useEffect(() => {
    if (!playing) return;
    let last: number | null = null;
    let raf = requestAnimationFrame(function step(ts) {
      const dt = last === null ? 0 : Math.min(0.1, (ts - last) / 1000);
      last = ts;
      setT((cur) => Math.min(endRef.current, cur + dt));
      raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [playing]);
  // Chegou ao fim do trecho: para sozinho.
  useEffect(() => { if (playing && t >= end) setPlaying(false); }, [playing, t, end]);

  const toggle = () => {
    if (!playing && t >= end) setT(clip.from);
    setPlaying(!playing);
  };
  const zero = (-clip.from / (clip.to - clip.from)) * 100;

  return (
    <div className="replay">
      <CameraView code={code} kind={kind} at={detectedAt + t * 1000} size="lg" label={label} replay={<Mannequin pose={poseAt(clip, t)} />} />
      <div className="replay__bar">
        <button type="button" className="btn btn--secondary btn--icon" onClick={toggle} aria-label={playing ? 'Pausar replay' : 'Tocar replay'}>
          {playing ? <Pause size={16} weight="fill" aria-hidden="true" /> : <Play size={16} weight="fill" aria-hidden="true" />}
        </button>
        <div className="replay__track">
          <input
            type="range" min={clip.from} max={clip.to} step={0.1} value={t} aria-label="Posição no replay" aria-valuetext={spoken(t)}
            onChange={(e) => { setPlaying(false); setT(Math.min(end, Number(e.target.value))); }}
          />
          <button type="button" className="replay__mark" style={{ left: `calc(7px + (100% - 14px) * ${zero / 100})` }} onClick={() => { setPlaying(false); setT(0); }}>
            alerta
          </button>
        </div>
        <output className="replay__time num">{fmtT(t)}</output>
      </div>
    </div>
  );
}
