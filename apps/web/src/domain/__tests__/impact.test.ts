import { describe, expect, it } from 'vitest';
import { compareArrival, compareFalls, median, simulateWeeks, summarize, type Week } from '../impact';
import { applySettings, seedSettings } from '../settings';

const T = Date.UTC(2026, 11, 21, 12);
const WEEK = 7 * 864e5;
const wk = (phase: Week['phase'], falls: number, arrivals: number[] = []): Week => ({ start: T, phase, residentDays: 700, falls, arrivals });
const cmp = (a: number, b: number) => compareFalls(summarize([wk('before', a)], 'before'), summarize([wk('after', b)], 'after'));

describe('antes e depois', () => {
  it('sem observação não há semana, e a fase vazia fica sem dado, nunca zero', () => {
    expect(simulateWeeks('u-oeste', undefined, T)).toEqual([]);
    const s = summarize([], 'before');
    expect(s.per1000).toBeNull();
    expect(s.medianArrival).toBeNull();
    expect(compareFalls(s, s)).toBe('sem_dado');
    expect(compareArrival(s, s)).toBe('sem_dado');
  });

  it('separa as fases na data de ativação e só conta semanas completas', () => {
    const w = simulateWeeks('u-norte', { startedAt: T - 6.5 * WEEK, activeAt: T - 2.5 * WEEK }, T);
    expect(w.map((x) => x.phase)).toEqual(['before', 'before', 'before', 'before', 'after', 'after']);
  });

  it('só fala em diferença quando ela passa do acaso', () => {
    expect(cmp(6, 3)).toBe('amostra_pequena');
    expect(cmp(20, 16)).toBe('pode_ser_acaso');
    expect(cmp(60, 20)).toBe('diferenca');
  });

  it('mediana', () => {
    expect(median([])).toBeNull();
    expect(median([5, 1, 3])).toBe(3);
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });
});

describe('configurações da medição e do aviso ao levantar', () => {
  const base = seedSettings(T);
  const reason = 'Combinado com a coordenação';
  it('não ativa sem observar antes', () => {
    const a = { type: 'observation' as const, unitId: 'u-oeste', unitName: 'Unidade Oeste', reason, actor: 'Bruno', at: T };
    expect(() => applySettings(base, { ...a, step: 'activate' })).toThrow(/Comece pela observação/);
    const s = applySettings(base, { ...a, step: 'start' });
    expect(s.observation['u-oeste']).toEqual({ startedAt: T, activeAt: null });
    expect(applySettings(s, { ...a, step: 'activate', at: T + WEEK }).observation['u-oeste'].activeAt).toBe(T + WEEK);
  });
  it('liga e desliga por quarto, com motivo e histórico', () => {
    const a = { type: 'bed_edge' as const, roomId: 'r-us-03', roomName: 'Quarto 3', on: true, actor: 'Bruno', at: T };
    expect(() => applySettings(base, { ...a, reason: 'sim' })).toThrow(/motivo/);
    const s = applySettings(base, { ...a, reason });
    expect(s.bedEdgeRooms).toContain('r-us-03');
    expect(s.history[s.history.length - 1]).toMatchObject({ key: 'bed_edge:r-us-03', from: 'Desligado', to: 'Ligado' });
  });
});
