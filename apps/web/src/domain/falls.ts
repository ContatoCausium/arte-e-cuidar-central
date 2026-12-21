import type { Incident } from './types';

/**
 * Revisão pós-queda: a equipe da casa registra o que viu e combina o que muda.
 * O sistema não diagnostica, não aponta culpado e não decide se houve lesão: uma pessoa informa.
 * Nada é apagado. O histórico só cresce e vai para a auditoria.
 */
export type Injury = 'nao_informada' | 'sem_lesao' | 'com_lesao';
export const INJURY_LABEL: Record<Injury, string> = { nao_informada: 'Não informada', sem_lesao: 'Sem lesão', com_lesao: 'Com lesão' };

export const CAUSES = [
  'Levantou sem ajuda', 'Tropeçou ou escorregou', 'Perdeu o equilíbrio', 'Passando da cama para a cadeira', 'Indo ao banheiro', 'Não foi possível saber',
] as const;
export const ENVIRONMENT = [
  'Piso molhado', 'Pouca luz', 'Objeto no caminho', 'Altura da cama', 'Calçado solto', 'Campainha fora do alcance', 'Nada encontrado',
] as const;

export interface FallAction { id: string; text: string; owner: string; due: number; doneAt: number | null; doneBy: string | null }
export interface Notification { at: number; detail: string; by: string }

export interface FallReview {
  id: string;
  /** null: queda registrada pela casa, sem alerta de câmera (banheiro, por exemplo). */
  incidentId: string | null;
  unitId: string;
  envId: string;
  occurredAt: number;
  status: 'em_revisao' | 'concluida' | 'descartada';
  /** Nome autorizado, confirmado por alguém da casa. Vazio: não identificado. */
  resident: string;
  injury: Injury;
  injuryBy: string;
  notification: Notification | null;
  causes: string[];
  environment: string[];
  note: string;
  actions: FallAction[];
  simulated: boolean;
  history: { at: number; actor: string; text: string }[];
}

export class FallError extends Error {
  field: string;
  constructor(field: string, message: string) { super(message); this.field = field; }
}

const DAY = 864e5;
/** Janela provisória para chamar de queda repetida. */
export const REPEAT_DAYS = 90;

/** Alertas que alguém confirmou, ou levou à unidade, pedem revisão. Falso alerta não. */
export const needsReview = (i: Incident) =>
  (i.type === 'fall' || i.type === 'person_on_floor') && ['confirmed', 'escalated', 'resolved'].includes(i.status);

export const pendingReviews = (incidents: Incident[], falls: FallReview[]) =>
  incidents.filter((i) => needsReview(i) && !falls.some((f) => f.incidentId === i.id)).sort((a, b) => b.detectedAt - a.detectedAt);

export const notificationDue = (f: FallReview) => f.status !== 'descartada' && f.injury === 'com_lesao' && !f.notification;

/** Quedas anteriores no mesmo ambiente, ou da mesma pessoa quando a casa confirmou quem é. */
export function repeatsOf(f: FallReview, all: FallReview[]) {
  const before = all.filter((o) => o.id !== f.id && o.status !== 'descartada' && o.occurredAt < f.occurredAt && f.occurredAt - o.occurredAt <= REPEAT_DAYS * DAY);
  return {
    environment: before.filter((o) => o.envId === f.envId),
    resident: f.resident ? before.filter((o) => o.resident === f.resident) : [],
  };
}

/** O que falta para concluir, em palavras da tela. */
export function missing(f: FallReview): string[] {
  const out: string[] = [];
  if (f.injury === 'nao_informada') out.push('informar se houve lesão');
  if (!f.causes.length) out.push('marcar o que pode ter contribuído');
  if (!f.environment.length) out.push('conferir o ambiente');
  if (!f.actions.length) out.push('combinar ao menos uma ação');
  return out;
}

export type FallCommand =
  | { type: 'start'; incidentId: string | null; unitId: string; envId: string; occurredAt: number; simulated: boolean }
  | { type: 'save'; id: string; resident: string; causes: string[]; environment: string[]; note: string }
  | { type: 'injury'; id: string; value: Injury; informedBy: string }
  | { type: 'notify'; id: string; notifiedAt: number; detail: string }
  | { type: 'action.add'; id: string; text: string; owner: string; due: number }
  | { type: 'action.done'; id: string; actionId: string }
  | { type: 'conclude'; id: string }
  | { type: 'discard'; id: string; reason: string };

export const nextFallId = (falls: FallReview[]) =>
  `QUE-${String(Math.max(0, ...falls.map((f) => Number(f.id.slice(4)) || 0)) + 1).padStart(4, '0')}`;

export function applyFall(falls: FallReview[], c: FallCommand & { actor: string; at: number }): FallReview[] {
  const log = (text: string) => ({ at: c.at, actor: c.actor, text });
  if (c.type === 'start') {
    if (c.incidentId && falls.some((f) => f.incidentId === c.incidentId)) throw new FallError('incident', 'Esta queda já tem revisão.');
    if (!c.envId) throw new FallError('env', 'Escolha o ambiente.');
    if (!Number.isFinite(c.occurredAt)) throw new FallError('when', 'Informe quando aconteceu.');
    if (c.occurredAt > c.at) throw new FallError('when', 'A queda não pode estar no futuro.');
    return [...falls, {
      id: nextFallId(falls), incidentId: c.incidentId, unitId: c.unitId, envId: c.envId, occurredAt: c.occurredAt, status: 'em_revisao',
      resident: '', injury: 'nao_informada', injuryBy: '', notification: null, causes: [], environment: [], note: '', actions: [], simulated: c.simulated,
      history: [log(c.incidentId ? 'Revisão aberta a partir do alerta' : 'Queda registrada pela casa, sem alerta de câmera')],
    }];
  }
  const f = falls.find((x) => x.id === c.id);
  if (!f) throw new FallError('id', 'Queda não encontrada.');
  if (f.status === 'descartada') throw new FallError('id', 'Este registro foi descartado.');
  const put = (patch: Partial<FallReview>, text: string) => falls.map((x) => (x.id === f.id ? { ...f, ...patch, history: [...f.history, log(text)] } : x));
  const editable = () => { if (f.status === 'concluida') throw new FallError('id', 'A revisão já foi concluída.'); };
  switch (c.type) {
    case 'save': {
      editable();
      const none = c.environment.includes('Nada encontrado') && c.environment.length > 1;
      if (none) throw new FallError('environment', '“Nada encontrado” não combina com outros itens.');
      return put({ resident: c.resident, causes: c.causes, environment: c.environment, note: c.note.trim() }, 'Revisão atualizada');
    }
    case 'injury': {
      // Lesão pode aparecer depois: continua editável mesmo com a revisão concluída.
      if (c.value !== 'nao_informada' && c.informedBy.trim().length < 2) throw new FallError('injuryBy', 'Informe quem da casa avaliou.');
      if (f.notification && c.value !== 'com_lesao') throw new FallError('injuryBy', 'A vigilância já foi notificada. Corrija com ela antes de mudar aqui.');
      return put({ injury: c.value, injuryBy: c.informedBy.trim() }, `Lesão: ${INJURY_LABEL[c.value].toLowerCase()}${c.informedBy.trim() ? `, segundo ${c.informedBy.trim()}` : ''}`);
    }
    case 'notify': {
      if (f.injury !== 'com_lesao') throw new FallError('notify', 'Só quedas com lesão informada precisam de notificação.');
      if (f.notification) throw new FallError('notify', 'A notificação já foi registrada.');
      if (!Number.isFinite(c.notifiedAt) || c.notifiedAt > c.at || c.notifiedAt < f.occurredAt) throw new FallError('notifyAt', 'Use um horário entre a queda e agora.');
      if (c.detail.trim().length < 3) throw new FallError('notify', 'Informe o canal ou o número do protocolo.');
      return put({ notification: { at: c.notifiedAt, detail: c.detail.trim(), by: c.actor } }, `Vigilância sanitária notificada: ${c.detail.trim()}`);
    }
    case 'action.add': {
      editable();
      if (c.text.trim().length < 5) throw new FallError('action', 'Descreva a ação combinada.');
      if (c.owner.trim().length < 2) throw new FallError('owner', 'Informe quem vai cuidar disso.');
      if (!Number.isFinite(c.due)) throw new FallError('due', 'Informe o prazo.');
      const a: FallAction = { id: `${f.id}-${f.actions.length + 1}`, text: c.text.trim(), owner: c.owner.trim(), due: c.due, doneAt: null, doneBy: null };
      return put({ actions: [...f.actions, a] }, `Ação combinada: ${a.text} (${a.owner})`);
    }
    case 'action.done': {
      const a = f.actions.find((x) => x.id === c.actionId);
      if (!a || a.doneAt) throw new FallError('action', 'Ação não encontrada ou já feita.');
      return put({ actions: f.actions.map((x) => (x.id === a.id ? { ...x, doneAt: c.at, doneBy: c.actor } : x)) }, `Ação feita: ${a.text}`);
    }
    case 'conclude': {
      editable();
      const need = missing(f);
      if (need.length) throw new FallError('conclude', `Falta ${need.join(', ')}.`);
      return put({ status: 'concluida' }, 'Revisão concluída');
    }
    case 'discard': {
      editable();
      if (f.injury === 'com_lesao') throw new FallError('conclude', 'Há lesão informada: este registro não pode ser descartado.');
      if (c.reason.trim().length < 5) throw new FallError('reason', 'Informe o motivo.');
      return put({ status: 'descartada' }, `Descartada, não foi queda: ${c.reason.trim()}`);
    }
  }
}

/** Quedas sintéticas para mostrar repetição, ação atrasada e notificação pendente. */
export function seedFalls(now: number): FallReview[] {
  const f = (n: number, daysAgo: number, unitId: string, envId: string, patch: Partial<FallReview>): FallReview => {
    const occurredAt = now - daysAgo * DAY;
    return {
      id: `QUE-${String(n).padStart(4, '0')}`, incidentId: null, unitId, envId, occurredAt, status: 'concluida', resident: '', injury: 'sem_lesao', injuryBy: 'Técnica de plantão',
      notification: null, causes: [], environment: [], note: '', actions: [], simulated: true,
      history: [{ at: occurredAt + 40 * 60_000, actor: 'Rafael Moura', text: 'Revisão aberta' }], ...patch,
    };
  };
  const act = (id: string, text: string, owner: string, dueIn: number, doneAgo: number | null = null): FallAction =>
    ({ id, text, owner, due: now + dueIn * DAY, doneAt: doneAgo === null ? null : now - doneAgo * DAY, doneBy: doneAgo === null ? null : owner });
  return [
    f(1, 58, 'u-norte', 'r-un-12', { resident: 'Residente A-12', causes: ['Indo ao banheiro', 'Levantou sem ajuda'], environment: ['Pouca luz'], actions: [act('QUE-0001-1', 'Instalar luz de vigília perto da cama', 'Manutenção', -40, 44)] }),
    f(2, 41, 'u-leste', 'r-ul-09', { causes: ['Tropeçou ou escorregou'], environment: ['Calçado solto'], actions: [act('QUE-0002-1', 'Conferir calçados na troca de turno', 'Enfermagem', -30, 33)] }),
    f(3, 23, 'u-norte', 'r-un-12', { resident: 'Residente A-12', causes: ['Levantou sem ajuda'], environment: ['Campainha fora do alcance'], actions: [act('QUE-0003-1', 'Prender a campainha na grade da cama', 'Enfermagem', -18, 20), act('QUE-0003-2', 'Rever altura da cama com a fisioterapia', 'Coordenação', -4)] }),
    f(4, 12, 'u-sul', 'b-u-sul', {
      injury: 'com_lesao', injuryBy: 'Enfermeira do dia', causes: ['Tropeçou ou escorregou'], environment: ['Piso molhado'],
      notification: { at: now - 12 * DAY + 3 * 3_600_000, detail: 'Protocolo sintético 0000/2026', by: 'Helena Prado' },
      actions: [act('QUE-0004-1', 'Trocar o tapete do banheiro por piso antiderrapante', 'Manutenção', 6)],
    }),
    f(5, 0.8, 'u-oeste', 'r-uo-02', { status: 'em_revisao', injury: 'com_lesao', injuryBy: 'Técnica de plantão', resident: 'Residente A-02', causes: ['Levantou sem ajuda'] }),
  ];
}
