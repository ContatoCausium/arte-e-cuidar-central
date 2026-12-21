import type { SceneEvent, SceneKind } from '../../components/CameraView';

export type Answer = 'confirm' | 'false_alarm' | 'technical';
export const ANSWER_LABEL: Record<Answer, string> = { confirm: 'Confirmar evento', false_alarm: 'Falso alerta', technical: 'Problema técnico' };

export interface Scenario {
  id: string;
  alert: string;
  place: string;
  kind: SceneKind;
  code: string;
  event: SceneEvent;
  state?: 'frozen' | 'nosignal';
  night: boolean;
  score: number | null;
  truth: Answer;
  why: string;
}

/** Casos sintéticos de treino. Pessoas são manequins; nada disso vem de câmera real. */
export const SCENARIOS: Scenario[] = [
  { id: 'tr-1', alert: 'Possível queda', place: 'Quarto 12', kind: 'quarto', code: 'cam_tr_01', event: 'fall', night: false, score: 0.81, truth: 'confirm', why: 'Pessoa deitada no chão ao lado da cama. Confirme e acione a unidade.' },
  { id: 'tr-2', alert: 'Saída do leito à noite', place: 'Quarto 7', kind: 'quarto', code: 'cam_tr_02', event: 'bed_exit', night: true, score: 0.68, truth: 'confirm', why: 'Residente fora da cama no horário noturno. Confirme para a equipe passar no quarto.' },
  { id: 'tr-3', alert: 'Possível queda', place: 'Quarto 5', kind: 'quarto', code: 'cam_tr_03', event: null, night: true, score: 0.41, truth: 'false_alarm', why: 'As duas camas estão ocupadas e ninguém está no chão. Score baixo: falso alerta.' },
  { id: 'tr-4', alert: 'Ausência de movimento prolongada', place: 'Corredor B', kind: 'corredor', code: 'cam_tr_04', event: null, state: 'frozen', night: false, score: null, truth: 'technical', why: 'A imagem está congelada: o problema é da câmera, não de um residente.' },
  { id: 'tr-5', alert: 'Pessoa no chão', place: 'Sala de convivência', kind: 'convivencia', code: 'cam_tr_05', event: 'person_on_floor', night: false, score: 0.74, truth: 'confirm', why: 'Pessoa sentada no chão, longe do sofá. Confirme e acione a unidade.' },
  { id: 'tr-6', alert: 'Pessoa em pé sobre o leito', place: 'Quarto 9', kind: 'quarto', code: 'cam_tr_06', event: 'bed_stand', night: false, score: 0.66, truth: 'confirm', why: 'Pessoa em pé em cima da cama: risco de queda. Confirme.' },
  { id: 'tr-8', alert: 'Pessoa se levantando do leito', place: 'Quarto 2', kind: 'quarto', code: 'cam_tr_08', event: 'bed_edge', night: true, score: 0.71, truth: 'confirm', why: 'Pessoa sentada na beira da cama, pernas para fora. Ainda não caiu: confirme e acione a unidade para alguém chegar antes de ela ficar em pé.' },
  { id: 'tr-7', alert: 'Ausência de movimento prolongada', place: 'Sala de convivência', kind: 'convivencia', code: 'cam_tr_07', event: null, night: false, score: 0.38, truth: 'false_alarm', why: 'Residentes sentados no sofá, em repouso. Sem sinal de problema: falso alerta.' },
];

/** Escolhe n casos em ordem embaralhada, sempre com pelo menos um de cada resposta. */
export function pickScenarios(n: number, rand: () => number = Math.random): Scenario[] {
  const pool = [...SCENARIOS].sort(() => rand() - 0.5);
  const out: Scenario[] = [];
  for (const a of ['confirm', 'false_alarm', 'technical'] as Answer[]) {
    const s = pool.find((x) => x.truth === a && !out.includes(x));
    if (s) out.push(s);
  }
  for (const s of pool) if (out.length < n && !out.includes(s)) out.push(s);
  return out.slice(0, n).sort(() => rand() - 0.5);
}

export interface Attempt { scenario: Scenario; answer: Answer; ms: number }
export interface Session { id: string; at: number; trainee: string; by: string; attempts: Attempt[] }

export function summarize(attempts: Attempt[]) {
  const right = attempts.filter((a) => a.answer === a.scenario.truth).length;
  const times = attempts.map((a) => a.ms).sort((x, y) => x - y);
  const median = times.length ? (times.length % 2 ? times[(times.length - 1) / 2] : (times[times.length / 2 - 1] + times[times.length / 2]) / 2) : null;
  const missedConfirm = attempts.filter((a) => a.scenario.truth === 'confirm' && a.answer !== 'confirm').length;
  return { right, total: attempts.length, median, slowest: times.length ? times[times.length - 1] : null, missedConfirm };
}
