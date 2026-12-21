import { describe, expect, it } from 'vitest';
import { ROLE_PRESET, canEditRegistry, homePath } from '../access';
import { applyUsers, seedUsers, UsersError } from '../users';

const T = Date.UTC(2026, 11, 21, 12);
const base = () => seedUsers(T);
const by = (id: string) => base().find((u) => u.id === id)!;
const err = (fn: () => unknown) => { try { fn(); } catch (e) { return e as UsersError; } throw new Error('não lançou'); };
const invite = { name: 'Nova Pessoa', email: 'nova@lab.arteecuidar.test', role: 'gestor' as const, unitIds: ['u-sul'], modules: { ...ROLE_PRESET.gestor.modules }, validDays: 7 };

describe('usuários e acessos', () => {
  it('proprietário convida com perfil e unidades; o convite expira', () => {
    const users = applyUsers(base(), { type: 'invite', input: invite, by: by('usr-bruno'), at: T });
    const u = users[users.length - 1];
    expect(u).toMatchObject({ status: 'convidado', role: 'gestor', unitIds: ['u-sul'] });
    expect(err(() => applyUsers(users, { type: 'accept', id: u.id, at: T + 8 * 86_400_000 })).message).toMatch(/expirou/);
  });

  it('e-mail repetido é recusado', () => {
    expect(err(() => applyUsers(base(), { type: 'invite', input: { ...invite, email: 'bruno@lab.arteecuidar.test' }, by: by('usr-bruno'), at: T })).field).toBe('email');
  });

  it('quem não edita usuários não convida, e só proprietário cria proprietário', () => {
    expect(() => applyUsers(base(), { type: 'invite', input: invite, by: by('usr-marina'), at: T })).toThrow(UsersError);
    expect(() => applyUsers(base(), { type: 'invite', input: { ...invite, role: 'owner', unitIds: null }, by: by('usr-helena'), at: T })).toThrow(/não permite/);
  });

  it('administrador não altera o proprietário', () => {
    expect(() => applyUsers(base(), { type: 'status', id: 'usr-bruno', status: 'desativado', by: by('usr-helena'), at: T })).toThrow(/não permite/);
  });

  it('a rede nunca fica sem proprietário ativo', () => {
    const users = applyUsers(base(), { type: 'access', id: 'usr-helena', input: { role: 'owner', unitIds: null, modules: { ...ROLE_PRESET.owner.modules } }, by: by('usr-bruno'), at: T });
    const helena = users.find((u) => u.id === 'usr-helena')!;
    const after = applyUsers(users, { type: 'status', id: 'usr-bruno', status: 'desativado', by: helena, at: T });
    expect(after.find((u) => u.id === 'usr-bruno')!.status).toBe('desativado');
    const helenaNow = after.find((u) => u.id === 'usr-helena')!;
    expect(() => applyUsers(after, { type: 'access', id: 'usr-helena', input: { role: 'admin', unitIds: null, modules: { ...ROLE_PRESET.admin.modules } }, by: helenaNow, at: T })).toThrow(/próprio perfil/);
  });

  it('ajuste por módulo muda o que a pessoa pode fazer', () => {
    const rafael = by('usr-rafael');
    expect(canEditRegistry(rafael, 'u-norte')).toBe(true);
    expect(canEditRegistry(rafael, 'u-sul')).toBe(false);
    const users = applyUsers(base(), { type: 'access', id: rafael.id, input: { role: 'gestor', unitIds: ['u-norte'], modules: { ...rafael.modules, cadastro: 'ver', rede: 'nenhum' } }, by: by('usr-bruno'), at: T });
    const now = users.find((u) => u.id === rafael.id)!;
    expect(canEditRegistry(now, 'u-norte')).toBe(false);
    expect(homePath(now)).toBe('/central');
  });

  it('não deixa um acesso sem nenhum módulo', () => {
    const none = Object.fromEntries(Object.keys(ROLE_PRESET.admin.modules).map((k) => [k, 'nenhum'])) as typeof ROLE_PRESET.admin.modules;
    expect(err(() => applyUsers(base(), { type: 'access', id: 'usr-paulo', input: { role: 'auditor', unitIds: null, modules: none }, by: by('usr-bruno'), at: T })).field).toBe('modules');
  });
});
