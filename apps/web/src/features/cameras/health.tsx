import { State, type StateTone } from '../../components/Badges';
import { HEALTH_LABEL, availability, openEpisode, type Device, type Health } from '../../domain/devices';
import { fmtAgo } from '../../lib/format';

const HEALTH_TONE: Record<Health, StateTone> = { online: 'ok', unstable: 'warn', offline: 'bad', unknown: 'unknown' };

export function HealthState({ d, now }: { d: Device; now: number }) {
  const ep = openEpisode(d);
  const since = ep && d.health !== 'unstable' ? ` ${fmtAgo(ep.start, now)}` : '';
  return <State tone={HEALTH_TONE[d.health]}>{HEALTH_LABEL[d.health]}{since}</State>;
}

/** 24 horas em células: cor + forma (vazada = sem dado), com texto para leitor de tela. */
export function HourStrip({ d, large }: { d: Device; large?: boolean }) {
  const a = availability(d);
  return (
    <span className={'hours' + (large ? ' hours--lg' : '')}>
      <span className="hours__cells" aria-hidden="true">
        {d.hours.map((h, i) => <i key={i} className={`is-${h ?? 'none'}`} />)}
      </span>
      {!large && <span className="hours__pct num">{a === null ? 'N/D' : `${Math.round(a * 100)}%`}</span>}
      <span className="sr-only">{a === null ? 'Sem dados medidos nas últimas 24 horas' : `${Math.round(a * 100)}% das horas medidas com imagem nas últimas 24 horas`}</span>
    </span>
  );
}

