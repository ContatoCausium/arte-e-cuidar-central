import { DEFAULT_PARAMS, type RoundParams } from './rounds';

/**
 * Configurações da rede (PRD §6.8). Todo número aqui é provisório até aprovação:
 * a tela mostra quem mudou, quando passa a valer e por quê. Nada de 80/90/75 como regra efetiva.
 */

export type FlagId = 'simulator' | 'live_image' | 'whatsapp' | 'audit_export';
export interface Flag { id: FlagId; label: string; hint: string; on: boolean; locked?: string }

export type RetentionId = 'clips' | 'detections' | 'audit' | 'incidents';
export interface Retention { id: RetentionId; label: string; days: number | null; status: 'a_definir' | 'proposta' | 'aprovada'; note: string }

export interface Change { at: number; actor: string; key: string; label: string; from: string; to: string; reason: string; validFrom: number }

export interface Settings {
  slaSeconds: number | null;
  slaStatus: 'provisorio' | 'aprovado';
  inactivityMin: number;
  rounds: Record<string, RoundParams>;
  flags: Flag[];
  retention: Retention[];
  protocol: { version: string; status: 'rascunho' | 'aprovado'; owner: string };
  history: Change[];
}

const DAY = 864e5;

export function seedSettings(now = Date.now()): Settings {
  return {
    slaSeconds: 180,
    slaStatus: 'provisorio',
    inactivityMin: 30,
    rounds: structuredClone(DEFAULT_PARAMS),
    flags: [
      { id: 'simulator', label: 'Simulador de eventos', hint: 'Gera alertas sintéticos para treino da equipe. Sempre marcado como simulação.', on: true },
      { id: 'audit_export', label: 'Exportar auditoria', hint: 'Permite baixar a auditoria em CSV. Cada exportação fica registrada.', on: true },
      { id: 'live_image', label: 'Imagem ao vivo na Central', hint: 'Mostra o vídeo da câmera durante o atendimento.', on: false, locked: 'Exige MFA para toda a equipe e aprovação de privacidade antes de câmeras reais.' },
      { id: 'whatsapp', label: 'Aviso por WhatsApp à unidade', hint: 'Mensagem automática para o plantão da unidade.', on: false, locked: 'Canal ainda não aprovado. Mensagens não podem levar dado sensível.' },
    ],
    retention: [
      { id: 'clips', label: 'Clipes de vídeo dos alertas', days: null, status: 'a_definir', note: 'Depende de parecer jurídico e de privacidade.' },
      { id: 'detections', label: 'Detecções da IA', days: 90, status: 'proposta', note: 'Proposta de laboratório para medir os modelos.' },
      { id: 'incidents', label: 'Alertas e atendimentos', days: null, status: 'a_definir', note: 'Definir com a operação e o jurídico.' },
      { id: 'audit', label: 'Auditoria', days: null, status: 'a_definir', note: 'Registro só cresce. Prazo mínimo a definir.' },
    ],
    protocol: { version: 'v0', status: 'rascunho', owner: 'Coordenação de enfermagem' },
    history: [
      { at: now - 9 * DAY, actor: 'Bruno', key: 'sla', label: 'Meta de reconhecimento', from: 'Sem meta', to: '3 min', reason: 'Ponto de partida para o laboratório. Revisar com dados reais.', validFrom: now - 9 * DAY },
      { at: now - 8 * DAY, actor: 'Helena Prado', key: 'rounds:u-sul', label: 'Rondas · Unidade Sul', from: 'Sem parâmetro', to: '3 passagens, até 2 h', reason: 'Rotina informada pela supervisão da unidade.', validFrom: now - 8 * DAY },
      { at: now - 8 * DAY, actor: 'Helena Prado', key: 'rounds:u-norte', label: 'Rondas · Unidade Norte', from: 'Sem parâmetro', to: '3 passagens, até 2 h 30 min', reason: 'Rotina informada pela supervisão da unidade.', validFrom: now - 8 * DAY },
    ],
  };
}

export class SettingsError extends Error {
  field: string;
  constructor(field: string, message: string) { super(message); this.field = field; }
}

export const fmtRounds = (p: RoundParams) => p.expected === null ? 'Sem parâmetro' : `${p.expected} passagens, até ${p.maxGapMin! >= 60 ? `${Math.floor(p.maxGapMin! / 60)} h${p.maxGapMin! % 60 ? ` ${p.maxGapMin! % 60} min` : ''}` : `${p.maxGapMin} min`}`;
export const fmtSla = (s: number | null) => s === null ? 'Sem meta' : s % 60 === 0 ? `${s / 60} min` : `${Math.floor(s / 60)} min ${s % 60} s`;

export type SettingsAction =
  | { type: 'sla'; seconds: number | null; reason: string; validFrom: number }
  | { type: 'rounds'; unitId: string; unitName: string; expected: number | null; maxGapMin: number | null; reason: string; validFrom: number }
  | { type: 'inactivity'; minutes: number; reason: string; validFrom: number }
  | { type: 'flag'; id: FlagId; on: boolean; reason: string };

function need(reason: string) {
  if (reason.trim().length < 10) throw new SettingsError('reason', 'Explique o motivo em pelo menos 10 caracteres.');
}

export function applySettings(s: Settings, a: SettingsAction & { actor: string; at: number }): Settings {
  const log = (key: string, label: string, from: string, to: string, validFrom = a.at) =>
    [...s.history, { at: a.at, actor: a.actor, key, label, from, to, reason: 'reason' in a ? a.reason.trim() : '', validFrom }];
  switch (a.type) {
    case 'sla': {
      need(a.reason);
      if (a.seconds !== null && (!Number.isInteger(a.seconds) || a.seconds < 30 || a.seconds > 1800)) throw new SettingsError('value', 'Use entre 30 segundos e 30 minutos.');
      if (a.seconds === s.slaSeconds) throw new SettingsError('value', 'Igual ao valor atual.');
      return { ...s, slaSeconds: a.seconds, slaStatus: 'provisorio', history: log('sla', 'Meta de reconhecimento', fmtSla(s.slaSeconds), fmtSla(a.seconds), a.validFrom) };
    }
    case 'rounds': {
      need(a.reason);
      const none = a.expected === null && a.maxGapMin === null;
      if (!none) {
        if (a.expected === null || !Number.isInteger(a.expected) || a.expected < 1 || a.expected > 12) throw new SettingsError('expected', 'Use de 1 a 12 passagens por noite.');
        if (a.maxGapMin === null || !Number.isInteger(a.maxGapMin) || a.maxGapMin < 30 || a.maxGapMin > 420) throw new SettingsError('maxGap', 'Use de 30 a 420 minutos.');
      }
      const next: RoundParams = none ? { expected: null, maxGapMin: null, status: 'sem_parametro' } : { expected: a.expected, maxGapMin: a.maxGapMin, status: 'provisorio' };
      const prev = s.rounds[a.unitId] ?? { expected: null, maxGapMin: null, status: 'sem_parametro' };
      if (fmtRounds(prev) === fmtRounds(next)) throw new SettingsError('expected', 'Igual ao parâmetro atual.');
      return { ...s, rounds: { ...s.rounds, [a.unitId]: next }, history: log(`rounds:${a.unitId}`, `Rondas · ${a.unitName}`, fmtRounds(prev), fmtRounds(next), a.validFrom) };
    }
    case 'inactivity': {
      need(a.reason);
      if (!Number.isInteger(a.minutes) || a.minutes < 5 || a.minutes > 120) throw new SettingsError('value', 'Use de 5 a 120 minutos.');
      return { ...s, inactivityMin: a.minutes, history: log('inactivity', 'Bloqueio por inatividade', `${s.inactivityMin} min`, `${a.minutes} min`, a.validFrom) };
    }
    case 'flag': {
      const f = s.flags.find((x) => x.id === a.id);
      if (!f) throw new SettingsError('flag', 'Função desconhecida.');
      if (f.locked && a.on) throw new SettingsError('flag', f.locked);
      need(a.reason);
      return { ...s, flags: s.flags.map((x) => (x.id === a.id ? { ...x, on: a.on } : x)), history: log(`flag:${a.id}`, f.label, f.on ? 'Ligada' : 'Desligada', a.on ? 'Ligada' : 'Desligada') };
    }
  }
}
