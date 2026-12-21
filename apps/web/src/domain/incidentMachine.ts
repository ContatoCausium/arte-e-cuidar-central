import type { ActionKind, Incident, IncidentStatus } from './types';
import { STATUS_LABEL } from './catalog';

/** Transições permitidas. Estados finais: false_alarm e resolved. */
const TRANSITIONS: Record<Exclude<ActionKind, 'note' | 'call' | 'reassign' | 'arrive'>, { from: IncidentStatus[]; to: IncidentStatus }> = {
  assign: { from: ['open'], to: 'assigned' },
  confirm: { from: ['assigned'], to: 'confirmed' },
  false_alarm: { from: ['assigned'], to: 'false_alarm' },
  // Acionar a unidade por precaução é permitido antes de confirmar (PRD §5).
  escalate: { from: ['assigned', 'confirmed'], to: 'escalated' },
  resolve: { from: ['confirmed', 'escalated'], to: 'resolved' },
};

export const ACTION_ORDER: Exclude<ActionKind, 'note'>[] = ['assign', 'confirm', 'false_alarm', 'escalate', 'resolve', 'arrive'];

export const ACTION_LABEL: Record<ActionKind, string> = {
  assign: 'Assumir',
  confirm: 'Confirmar evento',
  false_alarm: 'Falso alerta',
  escalate: 'Acionar unidade',
  resolve: 'Resolver',
  note: 'Registrar nota',
  call: 'Tentativa sem resposta',
  reassign: 'Trocar responsável',
  arrive: 'Equipe chegou',
};

/** Ações que não podem ser desfeitas e pedem confirmação. */
export const IRREVERSIBLE: ActionKind[] = ['false_alarm', 'resolve'];

export function isFinal(status: IncidentStatus) {
  return status === 'false_alarm' || status === 'resolved';
}

export type Availability = { ok: true } | { ok: false; reason: string };

export function canApply(inc: Incident, action: ActionKind, actor: string): Availability {
  if (isFinal(inc.status)) return { ok: false, reason: `Incidente encerrado (${STATUS_LABEL[inc.status].toLowerCase()}).` };
  if (action === 'note' || action === 'reassign') return { ok: true };
  if (action === 'call') {
    if (inc.assignee !== actor) return { ok: false, reason: inc.assignee ? `Assumido por ${inc.assignee}.` : 'Assuma o alerta primeiro.' };
    return { ok: true };
  }
  if (action !== 'assign' && inc.assignee !== actor) {
    return { ok: false, reason: inc.assignee ? `Assumido por ${inc.assignee}.` : 'Assuma o alerta primeiro.' };
  }
  if (action === 'arrive') {
    // A chegada só faz sentido depois do contato com a casa, e vale uma vez: é ela que mede o tempo.
    if (inc.status !== 'escalated') return { ok: false, reason: 'Disponível depois de acionar a unidade.' };
    if (inc.timeline.some((t) => t.kind === 'arrive')) return { ok: false, reason: 'A chegada da equipe já foi registrada.' };
    return { ok: true };
  }
  const t = TRANSITIONS[action];
  if (!t.from.includes(inc.status)) {
    const need = t.from.map((s) => STATUS_LABEL[s].toLowerCase()).join(' ou ');
    return { ok: false, reason: `Disponível quando o incidente estiver ${need}.` };
  }
  return { ok: true };
}

const TIMELINE_TEXT: Record<ActionKind, (actor: string) => string> = {
  assign: (a) => `Assumido por ${a}`,
  confirm: () => 'Evento confirmado pela evidência',
  false_alarm: () => 'Marcado como falso alerta',
  escalate: () => 'Unidade acionada',
  resolve: () => 'Resolvido',
  note: () => 'Nota registrada',
  call: () => 'Tentativa de contato com a unidade, sem resposta',
  reassign: () => 'Responsável trocado',
  arrive: () => 'Equipe da unidade chegou ao ambiente',
};

export class TransitionError extends Error {}

/**
 * Aplica uma ação humana. `expectedVersion` implementa controle otimista:
 * se outro operador alterou o incidente antes, a ação é recusada.
 */
export function applyAction(
  inc: Incident,
  action: ActionKind,
  actor: string,
  opts: { at: number; note?: string; expectedVersion: number; target?: string },
): Incident {
  if (opts.expectedVersion !== inc.version) throw new TransitionError('O incidente foi atualizado por outra pessoa. Revise antes de agir.');
  const check = canApply(inc, action, actor);
  if (!check.ok) throw new TransitionError(check.reason);
  if (action === 'note' && !opts.note?.trim()) throw new TransitionError('Escreva a nota antes de registrar.');
  // "Unidade acionada" só vale com o contato que a operadora de fato fez.
  if (action === 'escalate' && !opts.note?.trim()) throw new TransitionError('Informe com quem falou na unidade.');
  if (action === 'call' && !opts.note?.trim()) throw new TransitionError('Informe para quem ligou.');
  if (action === 'reassign') {
    if (!opts.target) throw new TransitionError('Escolha quem assume o alerta.');
    if (opts.target === inc.assignee) throw new TransitionError(`${opts.target} já é o responsável.`);
    if (!opts.note?.trim()) throw new TransitionError('Informe o motivo da troca.');
  }
  const status = action === 'note' || action === 'call' || action === 'arrive' ? inc.status : action === 'reassign' ? (inc.status === 'open' ? 'assigned' : inc.status) : TRANSITIONS[action].to;
  const text = action === 'reassign' ? `Responsável trocado: ${inc.assignee ?? 'ninguém'} → ${opts.target}` : action === 'escalate' ? 'Unidade acionada: contato confirmado' : TIMELINE_TEXT[action](actor);
  return {
    ...inc,
    status,
    assignee: action === 'assign' ? actor : action === 'reassign' ? opts.target! : inc.assignee,
    seen: true,
    version: inc.version + 1,
    timeline: [...inc.timeline, { at: opts.at, kind: action, actor, text, note: opts.note?.trim() || undefined }],
  };
}

/** Marcos do atendimento, em segundos desde a detecção. Etapa sem registro fica null, nunca zero. */
export function milestones(inc: Incident) {
  const since = (kind: ActionKind) => {
    const e = inc.timeline.find((t) => t.kind === kind);
    return e ? Math.max(0, (e.at - inc.detectedAt) / 1000) : null;
  };
  return { assigned: since('assign'), called: since('escalate'), arrived: since('arrive') };
}
