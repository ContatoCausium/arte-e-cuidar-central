import { rng } from './simulator';

/**
 * Rondas noturnas (PRD §6.4). Noite = 23:00 até 06:00, atribuída à data de início.
 * Sem parâmetro aprovado, conformidade é N/D: só contamos passagens.
 * Nunca dizer que alguém "não fez" a ronda; dizemos "Ronda não identificada no período esperado".
 */

export const WINDOW_START_H = 23;
export const WINDOW_HOURS = 7;
const MIN = 60_000;
const HOUR = 60 * MIN;
const TZ_OFFSET_H = -3; // America/Sao_Paulo, sem horário de verão desde 2019

export interface Passage {
  at: number;
  source: 'camera';
  camera: string;
  /** Sem identificação verificada, a pessoa não é nomeada. */
  identity: 'nao_identificado';
  validation: 'pendente' | 'confirmada' | 'descartada';
}
export interface Gap { start: number; end: number; reason: string }
export interface Adjustment { at: number; actor: string; text: string }

export interface RoundParams {
  expected: number | null;
  maxGapMin: number | null;
  status: 'sem_parametro' | 'provisorio' | 'aprovado';
}

export interface EnvNight {
  envId: string;
  unitId: string;
  envName: string;
  camera: string | null;
  passages: Passage[];
  gaps: Gap[];
}

/** Início (23:00 local) da noite que começou em `dayOffset` dias antes da noite mais recente já terminada. */
export function nightStart(now: number, dayOffset: number) {
  const local = new Date(now + TZ_OFFSET_H * HOUR);
  const y = local.getUTCFullYear(), m = local.getUTCMonth(), d = local.getUTCDate();
  const todayStartLocal = Date.UTC(y, m, d) - TZ_OFFSET_H * HOUR; // 00:00 local em ms UTC
  // Se já passou das 06:00, a noite mais recente terminada começou ontem às 23:00.
  const endedToday = now >= todayStartLocal + 6 * HOUR;
  const base = todayStartLocal - (endedToday ? 1 : 2) * 24 * HOUR + WINDOW_START_H * HOUR;
  return base - dayOffset * 24 * HOUR;
}

export const windowEnd = (start: number) => start + WINDOW_HOURS * HOUR;

/** Maior intervalo sem passagem, contando do início e até o fim da janela. Lacunas de cobertura não contam como "sem passagem". */
export function longestInterval(n: EnvNight, start: number) {
  const end = windowEnd(start);
  const marks = [start, ...n.passages.filter((p) => p.validation !== 'descartada').map((p) => p.at).sort((a, b) => a - b), end];
  let best = { from: start, to: start, ms: 0 };
  for (let i = 1; i < marks.length; i++) {
    const ms = marks[i] - marks[i - 1];
    if (ms > best.ms) best = { from: marks[i - 1], to: marks[i], ms };
  }
  return best;
}

export function coverage(n: EnvNight, start: number) {
  const lost = n.gaps.reduce((a, g) => a + (Math.min(g.end, windowEnd(start)) - Math.max(g.start, start)), 0);
  return 1 - lost / (WINDOW_HOURS * HOUR);
}

export type RowVerdict = 'ok' | 'gap' | 'none' | 'inconclusive' | 'nd';

/** Resultado por ambiente. Com cobertura perdida no trecho em questão, é inconclusivo. */
export function verdict(n: EnvNight, start: number, p: RoundParams): RowVerdict {
  const valid = n.passages.filter((x) => x.validation !== 'descartada');
  const li = longestInterval(n, start);
  const lostDuring = n.gaps.some((g) => g.start < li.to && g.end > li.from);
  if (!valid.length) return lostDuring || n.gaps.length ? 'inconclusive' : 'none';
  if (p.status === 'sem_parametro' || p.expected === null || p.maxGapMin === null) return 'nd';
  if (li.ms > p.maxGapMin * MIN || valid.length < p.expected) return lostDuring ? 'inconclusive' : 'gap';
  return 'ok';
}

/** Noite sintética e determinística para cada ambiente. */
export function synthNight(envs: { id: string; unitId: string; name: string; camera: string | null }[], start: number): EnvNight[] {
  return envs.map((e, idx) => {
    const r = rng(Math.floor(start / HOUR) * 31 + idx * 7 + 3);
    const passages: Passage[] = [];
    let t = start + (20 + r() * 50) * MIN;
    while (t < windowEnd(start) - 10 * MIN) {
      passages.push({ at: Math.round(t), source: 'camera', camera: e.camera ?? '—', identity: 'nao_identificado', validation: r() < 0.55 ? 'confirmada' : 'pendente' });
      t += (70 + r() * 90) * MIN;
    }
    return { envId: e.id, unitId: e.unitId, envName: e.name, camera: e.camera, passages, gaps: [] as Gap[] };
  }).map((n) => {
    // Casos que a tela precisa mostrar, só na noite mais recente.
    if (n.envId === 'r-us-03') n.passages = n.passages.filter((p) => p.at < start + 3 * HOUR || p.at > start + 5.5 * HOUR);
    if (n.envId === 'r-us-cb') n.gaps.push({ start: start + 2 * HOUR + 10 * MIN, end: start + 2 * HOUR + 45 * MIN, reason: 'Câmera instável' });
    if (n.envId === 'r-uo-cv') n.gaps.push({ start: start + 5 * HOUR + 50 * MIN, end: windowEnd(start), reason: 'Manutenção programada' });
    if (n.envId === 'r-ul-09') { n.passages = []; n.gaps.push({ start: start + 1 * HOUR, end: start + 4 * HOUR + 20 * MIN, reason: 'Câmera sem imagem' }); }
    return n;
  });
}

export const DEFAULT_PARAMS: Record<string, RoundParams> = {
  'u-norte': { expected: 3, maxGapMin: 150, status: 'provisorio' },
  'u-sul': { expected: 3, maxGapMin: 120, status: 'provisorio' },
  'u-leste': { expected: null, maxGapMin: null, status: 'sem_parametro' },
  'u-oeste': { expected: null, maxGapMin: null, status: 'sem_parametro' },
};
