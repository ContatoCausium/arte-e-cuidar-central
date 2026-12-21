import { describe, expect, it } from 'vitest';
import { applyRegistry, currentPlacement, RegistryError, seedRegistry, validateEnv, validateResident } from '../registry';

const T = Date.UTC(2026, 11, 21, 12);
const base = () => seedRegistry(T);
const err = (fn: () => unknown) => { try { fn(); } catch (e) { return e as RegistryError; } throw new Error('não lançou'); };

describe('cadastro', () => {
  it('não deixa dois residentes ativos no mesmo leito', () => {
    const reg = base();
    const taken = reg.residents.find((r) => r.status === 'ativo')!;
    const p = currentPlacement(taken)!;
    const e = validateResident(reg, { name: 'Residente Z', externalRef: '', unitId: taken.unitId, envId: p.envId, bed: p.bed });
    expect(e.bed).toMatch(/Leito ocupado/);
  });

  it('troca de quarto fecha a vigência anterior e mantém o histórico', () => {
    let reg = base();
    const r = reg.residents.find((x) => x.id === 'RS-0001')!;
    reg = applyRegistry(reg, { type: 'env.save', input: { unitId: r.unitId, name: 'Quarto 20', kind: 'quarto', beds: 2, cameras: [] }, actor: 'T', at: T });
    const room = reg.envs.find((e) => e.name === 'Quarto 20')!;
    reg = applyRegistry(reg, { type: 'resident.save', id: r.id, input: { name: r.name, externalRef: r.externalRef, unitId: r.unitId, envId: room.id, bed: 2 }, actor: 'T', at: T + 1 });
    const after = reg.residents.find((x) => x.id === r.id)!;
    expect(after.placements).toHaveLength(2);
    expect(after.placements[0].to).toBe(T + 1);
    expect(currentPlacement(after)).toMatchObject({ envId: room.id, bed: 2 });
    expect(after.history[after.history.length - 1].text).toMatch(/Mudou para Quarto 20, leito 2/);
  });

  it('banheiro não aceita leito nem câmera', () => {
    const e = validateEnv(base(), { unitId: 'u-norte', name: 'Banheiro 2', kind: 'banheiro', beds: 0, cameras: ['cam_un_b2'] });
    expect(e.cameras).toMatch(/bloqueada/);
  });

  it('código de câmera não pode estar em dois ambientes', () => {
    const e = validateEnv(base(), { unitId: 'u-norte', name: 'Quarto 30', kind: 'quarto', beds: 1, cameras: ['cam_un_12'] });
    expect(e.cameras).toMatch(/já está em outro ambiente/);
  });

  it('não reduz leitos abaixo de um leito ocupado', () => {
    const reg = base();
    const e = validateEnv(reg, { unitId: 'u-norte', name: 'Quarto 12', kind: 'quarto', beds: 1, cameras: ['cam_un_12'] }, 'r-un-12');
    expect(e.beds).toMatch(/leito 2 está ocupado/);
  });

  it('não desativa unidade com residentes ativos e exige motivo', () => {
    const reg = base();
    expect(err(() => applyRegistry(reg, { type: 'unit.status', id: 'u-norte', status: 'inativo', reason: 'x', actor: 'T', at: T })).message).toMatch(/residentes ativos/);
  });

  it('desativar residente libera o leito sem apagar o registro', () => {
    let reg = base();
    reg = applyRegistry(reg, { type: 'resident.status', id: 'RS-0001', status: 'inativo', reason: 'Saída', actor: 'T', at: T });
    const r = reg.residents.find((x) => x.id === 'RS-0001')!;
    expect(r.status).toBe('inativo');
    expect(currentPlacement(r)).toBeNull();
    expect(r.history[r.history.length - 1].text).toBe('Desativado: Saída');
  });

  it('código de unidade é único e normalizado', () => {
    const reg = base();
    expect(err(() => applyRegistry(reg, { type: 'unit.save', input: { code: 'un', name: 'X', address: 'Rua', phone: '' }, actor: 'T', at: T })).field).toBe('code');
    const next = applyRegistry(reg, { type: 'unit.save', input: { code: 'uc1', name: ' Unidade  Centro ', address: 'Rua 1', phone: '' }, actor: 'T', at: T });
    expect(next.units[next.units.length - 1]).toMatchObject({ code: 'UC1', name: 'Unidade Centro', status: 'ativo' });
  });
});
