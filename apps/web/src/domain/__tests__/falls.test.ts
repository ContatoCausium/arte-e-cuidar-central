import { describe, expect, it } from 'vitest';
import { FallError, applyFall, missing, notificationDue, pendingReviews, repeatsOf, seedFalls, type FallCommand, type FallReview } from '../falls';
import { applyAction } from '../incidentMachine';
import { rng, synthIncident } from '../simulator';

const T = Date.UTC(2026, 11, 21, 12);
const run = (falls: FallReview[], ...cs: FallCommand[]) => cs.reduce((f, c) => applyFall(f, { ...c, actor: 'Rafael', at: T }), falls);
const err = (fn: () => unknown) => { try { fn(); } catch (e) { return e as FallError; } throw new Error('não lançou'); };
const start: FallCommand = { type: 'start', incidentId: null, unitId: 'u-norte', envId: 'r-un-12', occurredAt: T - 60_000, simulated: true };
const one = () => run([], start);
const id = 'QUE-0001';

describe('revisão pós-queda', () => {
  it('alerta confirmado pede revisão; falso alerta e aberto não', () => {
    const inc = synthIncident(rng(1), T, 'fall');
    const step = (i: typeof inc, a: Parameters<typeof applyAction>[1]) => applyAction(i, a, 'Ana', { at: T, expectedVersion: i.version });
    const taken = step(inc, 'assign');
    expect(pendingReviews([inc, taken, step(taken, 'false_alarm')], [])).toEqual([]);
    const ok = step(taken, 'confirm');
    expect(pendingReviews([ok], [])).toHaveLength(1);
    const falls = run([], { ...start, incidentId: ok.id });
    expect(pendingReviews([ok], falls)).toEqual([]);
    expect(err(() => run(falls, { ...start, incidentId: ok.id })).message).toMatch(/já tem revisão/);
  });

  it('só conclui com lesão respondida, causa, ambiente e ação', () => {
    let f = one();
    expect(missing(f[0])).toHaveLength(4);
    expect(err(() => run(f, { type: 'conclude', id })).message).toMatch(/Falta/);
    f = run(f,
      { type: 'injury', id, value: 'sem_lesao', informedBy: 'Enfermeira' },
      { type: 'save', id, resident: '', causes: ['Indo ao banheiro'], environment: ['Pouca luz'], note: '' },
      { type: 'action.add', id, text: 'Instalar luz de vigília', owner: 'Manutenção', due: T + 1 },
      { type: 'conclude', id });
    expect(f[0].status).toBe('concluida');
    expect(f[0].history.map((h) => h.text)).toContain('Revisão concluída');
    expect(err(() => run(f, { type: 'save', id, resident: '', causes: [], environment: [], note: '' })).message).toMatch(/concluída/);
  });

  it('lesão exige quem avaliou e fica pendente até a casa notificar', () => {
    expect(err(() => run(one(), { type: 'injury', id, value: 'com_lesao', informedBy: '' })).field).toBe('injuryBy');
    let f = run(one(), { type: 'injury', id, value: 'com_lesao', informedBy: 'Enfermeira' });
    expect(notificationDue(f[0])).toBe(true);
    expect(err(() => run(f, { type: 'discard', id, reason: 'engano no registro' })).message).toMatch(/lesão/);
    expect(err(() => run(f, { type: 'notify', id, notifiedAt: T + 1, detail: 'Protocolo 1' })).field).toBe('notifyAt');
    f = run(f, { type: 'notify', id, notifiedAt: T, detail: 'Protocolo 1' });
    expect(notificationDue(f[0])).toBe(false);
  });

  it('lesão descoberta depois ainda pode ser informada com a revisão concluída', () => {
    const done = seedFalls(T).find((x) => x.status === 'concluida' && x.injury === 'sem_lesao')!;
    const f = run([done], { type: 'injury', id: done.id, value: 'com_lesao', informedBy: 'Fisioterapeuta' });
    expect(notificationDue(f[0])).toBe(true);
  });

  it('repetição conta o ambiente e só conta a pessoa quando a casa confirmou quem é', () => {
    const falls = seedFalls(T);
    const again = falls.find((f) => f.id === 'QUE-0003')!;
    expect(repeatsOf(again, falls).environment.map((f) => f.id)).toEqual(['QUE-0001']);
    expect(repeatsOf(again, falls).resident).toHaveLength(1);
    expect(repeatsOf({ ...again, resident: '' }, falls).resident).toEqual([]);
  });

  it('recusa queda no futuro e sem data', () => {
    expect(err(() => run([], { ...start, occurredAt: T + 1 })).field).toBe('when');
    expect(err(() => run([], { ...start, occurredAt: NaN })).field).toBe('when');
  });
});
