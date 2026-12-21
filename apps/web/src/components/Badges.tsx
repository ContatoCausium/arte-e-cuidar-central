import { Circle, Diamond, Warning, WarningOctagon } from '@phosphor-icons/react';
import { SEVERITY_LABEL } from '../domain/catalog';
import type { Severity } from '../domain/types';

const GLYPH: Record<Severity, React.ReactNode> = {
  critical: <WarningOctagon size={16} weight="fill" aria-hidden="true" />,
  high: <Warning size={16} weight="fill" aria-hidden="true" />,
  medium: <Diamond size={14} weight="fill" aria-hidden="true" />,
  low: <Circle size={9} weight="fill" aria-hidden="true" />,
};

/** Severidade = forma + palavra na cor da severidade. Sem fundo, sem borda. */
export function Severity({ level, hideLabel }: { level: Severity; hideLabel?: boolean }) {
  return (
    <span className={`sev sev--${level}`} title={hideLabel ? SEVERITY_LABEL[level] : undefined}>
      {GLYPH[level]}
      {hideLabel ? <span className="sr-only">{SEVERITY_LABEL[level]}</span> : SEVERITY_LABEL[level]}
    </span>
  );
}

export type StateTone = 'ok' | 'warn' | 'bad' | 'unknown' | 'neutral';
export function State({ tone, children }: { tone: StateTone; children: React.ReactNode }) {
  return <span className={`state state--${tone}`}><i aria-hidden="true" />{children}</span>;
}
