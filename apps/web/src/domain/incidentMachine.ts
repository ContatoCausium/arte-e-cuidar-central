import type { ActionKind, Incident, IncidentStatus } from './types';
import { STATUS_LABEL } from './catalog';

/** Transições permitidas. Estados finais: false_alarm e resolved. */
const TRANSITIONS: Record<Exclude<ActionKind, 'note'>, { from: IncidentStatus[]; to: IncidentStatus }> = {
  assign: { from: ['open'], to: 'assigned' },
  confirm: { from: ['assigned'], to: 'confirmed' },
  false_alarm: { from: ['assigned'], to: 'false_alarm' },
  escalate: { from: ['confirmed'], to: 'escalated' },
  resolve: { from: ['confirmed', 'escalated'], to: 'resolved' },
};

export const ACTION_ORDER: Exclude<ActionKind, 'note'>[] = ['assign', 'confirm', 'false_alarm', 'escalate', 'resolve'];

export const ACTION_LABEL: Record<ActionKind, string> = {
  assign: 'Assumir',
  confirm: 'Confirmar evento',
  false_alarm: 'Falso alerta',
  escalate: 'Acionar unidade',
  resolve: 'Resolver',
  note: 'Registrar nota',
};

/** Ações que não podem ser desfeitas e pedem confirmação. */
export const IRREVERSIBLE: ActionKind[] = ['false_alarm', 'resolve'];

export function isFinal(status: IncidentStatus) {
  return status === 'false_alarm' || status === 'resolved';
}

export type Availability = { ok: true } | { ok: false; reason: string };

export function canApply(inc: Incident, action: ActionKind, actor: string): Availability {
  if (isFinal(inc.status)) return { ok: false, reason: `Incidente encerrado (${STATUS_LABEL[inc.status].toLowerCase()}).` };
  if (action === 'note') return { ok: true };
  if (action !== 'assign' && inc.assignee !== actor) {
    return { ok: false, reason: inc.assignee ? `Assumido por ${inc.assignee}.` : 'Assuma o alerta primeiro.' };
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
  opts: { at: number; note?: string; expectedVersion: number },
): Incident {
  if (opts.expectedVersion !== inc.version) throw new TransitionError('O incidente foi atualizado por outra pessoa. Revise antes de agir.');
  const check = canApply(inc, action, actor);
  if (!check.ok) throw new TransitionError(check.reason);
  if (action === 'note' && !opts.note?.trim()) throw new TransitionError('Escreva a nota antes de registrar.');
  const status = action === 'note' ? inc.status : TRANSITIONS[action].to;
  return {
    ...inc,
    status,
    assignee: action === 'assign' ? actor : inc.assignee,
    seen: true,
    version: inc.version + 1,
    timeline: [...inc.timeline, { at: opts.at, kind: action, actor, text: TIMELINE_TEXT[action](actor), note: opts.note?.trim() || undefined }],
  };
}
