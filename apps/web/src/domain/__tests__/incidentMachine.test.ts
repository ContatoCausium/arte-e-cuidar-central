import { describe, expect, it } from 'vitest';
import { applyAction, canApply, milestones, TransitionError } from '../incidentMachine';
import { rng, synthIncident } from '../simulator';

const base = () => synthIncident(rng(1), 1_000, 'fall');
const act = (inc: ReturnType<typeof base>, a: Parameters<typeof applyAction>[1], actor = 'Ana', note?: string) =>
  applyAction(inc, a, actor, { at: 2_000, expectedVersion: inc.version, note });

describe('máquina de estados do incidente', () => {
  it('segue o fluxo assumir → confirmar → acionar → resolver', () => {
    let inc = base();
    inc = act(inc, 'assign');
    expect(inc.status).toBe('assigned');
    expect(inc.assignee).toBe('Ana');
    inc = act(inc, 'confirm');
    inc = act(inc, 'escalate', 'Ana', 'Falou com a técnica de plantão');
    inc = act(inc, 'resolve');
    expect(inc.status).toBe('resolved');
    expect(inc.timeline.map((t) => t.kind)).toEqual(['detected', 'shown', 'assign', 'confirm', 'escalate', 'resolve']);
  });

  it('acionar a unidade exige o contato; tentativa sem resposta não muda o estado', () => {
    let inc = act(act(base(), 'assign'), 'confirm');
    expect(() => act(inc, 'escalate')).toThrow('Informe com quem falou');
    inc = act(inc, 'call', 'Ana', 'Ligou para a enfermagem, sem resposta');
    expect(inc.status).toBe('confirmed');
    inc = act(inc, 'escalate', 'Ana', 'Falou com Bia');
    expect(inc.status).toBe('escalated');
  });

  it('chegada da equipe só depois de acionar, uma vez, sem mudar o estado', () => {
    let inc = act(act(base(), 'assign'), 'confirm');
    expect(milestones(inc)).toEqual({ assigned: 1, called: null, arrived: null });
    expect(canApply(inc, 'arrive', 'Ana')).toMatchObject({ ok: false });
    inc = act(act(inc, 'escalate', 'Ana', 'Falou com Bia'), 'arrive');
    expect(inc.status).toBe('escalated');
    expect(milestones(inc).arrived).toBe(1);
    expect(() => act(inc, 'arrive')).toThrow('já foi registrada');
  });

  it('aviso de quem se levanta só aparece em quarto ligado', () => {
    for (let i = 0; i < 30; i++) expect(synthIncident(rng(i), 0, 'bed_edge', ['r-us-03']).roomId).toBe('r-us-03');
    expect(synthIncident(rng(1), 0, 'bed_edge', []).type).toBe('bed_exit');
  });

  it('acionamento por precaução antes de confirmar é permitido', () => {
    const inc = act(act(base(), 'assign'), 'escalate', 'Ana', 'Falou com Bia');
    expect(inc.status).toBe('escalated');
  });

  it('troca de responsável pede motivo e registra de quem para quem', () => {
    const inc = act(base(), 'assign', 'Ana');
    expect(() => applyAction(inc, 'reassign', 'Sup', { at: 3, expectedVersion: inc.version, target: 'Rui' })).toThrow('motivo');
    const next = applyAction(inc, 'reassign', 'Sup', { at: 3, expectedVersion: inc.version, target: 'Rui', note: 'Ana saiu do posto' });
    expect(next.assignee).toBe('Rui');
    expect(next.timeline[next.timeline.length - 1].text).toBe('Responsável trocado: Ana → Rui');
  });

  it('não deixa confirmar sem assumir antes', () => {
    expect(canApply(base(), 'confirm', 'Ana')).toEqual({ ok: false, reason: 'Assuma o alerta primeiro.' });
  });

  it('só quem assumiu pode agir', () => {
    const inc = act(base(), 'assign', 'Ana');
    expect(() => act(inc, 'confirm', 'Bruno')).toThrow('Assumido por Ana.');
  });

  it('recusa a segunda pessoa que tenta assumir com versão antiga (concorrência)', () => {
    const inc = base();
    const taken = applyAction(inc, 'assign', 'Ana', { at: 2_000, expectedVersion: inc.version });
    expect(() => applyAction(taken, 'assign', 'Bruno', { at: 2_100, expectedVersion: inc.version })).toThrow(TransitionError);
  });

  it('falso alerta encerra e bloqueia novas ações', () => {
    const inc = act(act(base(), 'assign'), 'false_alarm');
    expect(inc.status).toBe('false_alarm');
    expect(canApply(inc, 'note', 'Ana').ok).toBe(false);
  });

  it('exige texto para registrar nota e guarda a nota na linha do tempo', () => {
    const inc = act(base(), 'assign');
    expect(() => act(inc, 'note', 'Ana', '   ')).toThrow('Escreva a nota');
    const noted = act(inc, 'note', 'Ana', 'Falei com a enfermagem');
    expect(noted.status).toBe('assigned');
    expect(noted.timeline[noted.timeline.length - 1].note).toBe('Falei com a enfermagem');
  });

  it('não permite resolver direto de "em atendimento"', () => {
    const inc = act(base(), 'assign');
    expect(canApply(inc, 'resolve', 'Ana').ok).toBe(false);
  });
});
