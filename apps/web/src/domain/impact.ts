import type { Observation } from './settings';
import { rng } from './simulator';

/**
 * Antes e depois da Central: compara a fase só de observação com a fase em que a Central avisa a casa.
 * Mostra o que foi medido, com o tamanho da amostra. Não promete menos quedas nem prova causa.
 */
const WEEK = 7 * 864e5;
/** Provisório: menos que isso não sustenta comparação. */
export const MIN_SAMPLE = 10;
/** Provisório: tempo sugerido de observação antes de ativar. */
export const BASELINE_WEEKS = 4;

export type Phase = 'before' | 'after';
export interface Week { start: number; phase: Phase; residentDays: number; falls: number; arrivals: number[] }

const RESIDENTS: Record<string, number> = { 'u-norte': 28, 'u-sul': 22, 'u-leste': 19, 'u-oeste': 14 };

/** Semanas completas desde o começo da observação. Sintéticas e estáveis por unidade. */
export function simulateWeeks(unitId: string, plan: Observation | undefined, now: number): Week[] {
  if (!plan?.startedAt) return [];
  const r = rng([...unitId].reduce((a, c) => a * 31 + c.charCodeAt(0), 23));
  const residents = RESIDENTS[unitId] ?? 15;
  const n = Math.floor((now - plan.startedAt + 60_000) / WEEK);
  return Array.from({ length: n }, (_, i) => {
    const start = plan.startedAt! + i * WEEK;
    const phase: Phase = plan.activeAt !== null && start >= plan.activeAt - 60_000 ? 'after' : 'before';
    const center = phase === 'before' ? 9.5 : 4.6;
    const arrivals = Array.from({ length: 2 + Math.floor(r() * 4) }, () => Math.round((center + (r() - 0.45) * center) * 10) / 10);
    return { start, phase, residentDays: residents * 7, falls: Math.floor(r() * 2.6 * (residents / 24)), arrivals };
  });
}

export const median = (v: number[]): number | null => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export interface PhaseSummary { weeks: number; falls: number; residentDays: number; per1000: number | null; arrivals: number; medianArrival: number | null }
export function summarize(weeks: Week[], phase: Phase): PhaseSummary {
  const w = weeks.filter((x) => x.phase === phase);
  const falls = w.reduce((a, x) => a + x.falls, 0);
  const residentDays = w.reduce((a, x) => a + x.residentDays, 0);
  const arrivals = w.flatMap((x) => x.arrivals);
  return { weeks: w.length, falls, residentDays, per1000: residentDays ? (falls / residentDays) * 1000 : null, arrivals: arrivals.length, medianArrival: median(arrivals) };
}

export type Verdict = 'sem_dado' | 'amostra_pequena' | 'pode_ser_acaso' | 'diferenca';

/** Compara as taxas de queda. Com poucos casos, a resposta honesta é que ainda não dá para dizer. */
export function compareFalls(a: PhaseSummary, b: PhaseSummary): Verdict {
  if (!a.weeks || !b.weeks) return 'sem_dado';
  if (a.falls < MIN_SAMPLE || b.falls < MIN_SAMPLE) return 'amostra_pequena';
  // Intervalo de 95% da razão de taxas (aproximação de Poisson).
  const ln = Math.log(b.per1000! / a.per1000!);
  const half = 1.96 * Math.sqrt(1 / a.falls + 1 / b.falls);
  return ln - half <= 0 && ln + half >= 0 ? 'pode_ser_acaso' : 'diferenca';
}

export function compareArrival(a: PhaseSummary, b: PhaseSummary): Verdict {
  if (!a.arrivals || !b.arrivals) return 'sem_dado';
  return a.arrivals < MIN_SAMPLE || b.arrivals < MIN_SAMPLE ? 'amostra_pequena' : 'diferenca';
}
