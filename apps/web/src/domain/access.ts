/**
 * Quem entra e o que cada pessoa vê (PRD §4).
 * O proprietário da rede define, por pessoa: um perfil base, as unidades e o acesso a cada módulo.
 * A interface só esconde; quem decide de verdade é o servidor (RLS no Supabase).
 */
export type Role = 'owner' | 'admin' | 'gestor' | 'supervisor' | 'operador' | 'auditor';
export type Module = 'rede' | 'central' | 'rondas' | 'cadastro' | 'cameras' | 'deteccoes' | 'usuarios' | 'auditoria' | 'config';
export type Access = 'nenhum' | 'ver' | 'editar';
export type UserStatus = 'ativo' | 'convidado' | 'desativado';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  /** null = todas as unidades da rede. */
  unitIds: string[] | null;
  modules: Record<Module, Access>;
  status: UserStatus;
  invitedAt?: number;
  inviteExpiresAt?: number;
  history: { at: number; actor: string; text: string }[];
}

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Proprietário',
  admin: 'Administrador',
  gestor: 'Gestor de unidade',
  supervisor: 'Supervisor da central',
  operador: 'Operador da central',
  auditor: 'Auditor',
};

export const ROLE_HINT: Record<Role, string> = {
  owner: 'Acesso total, inclusive a quem entra no sistema.',
  admin: 'Cuida do cadastro e das pessoas, menos dos proprietários.',
  gestor: 'Acompanha e cadastra as próprias unidades.',
  supervisor: 'Opera a central e acompanha a equipe do turno.',
  operador: 'Recebe e valida os alertas na central.',
  auditor: 'Só leitura, para conferência.',
};

export const MODULES: { id: Module; label: string; path: string; editable: boolean }[] = [
  { id: 'rede', label: 'Visão da rede', path: '/', editable: false },
  { id: 'central', label: 'Central 24h', path: '/central', editable: true },
  { id: 'rondas', label: 'Rondas noturnas', path: '/rondas', editable: true },
  { id: 'cadastro', label: 'Unidades e residentes', path: '/unidades', editable: true },
  { id: 'cameras', label: 'Câmeras', path: '/cameras', editable: true },
  { id: 'deteccoes', label: 'Detecções', path: '/deteccoes', editable: true },
  { id: 'usuarios', label: 'Usuários e acessos', path: '/usuarios', editable: true },
  { id: 'auditoria', label: 'Auditoria', path: '/auditoria', editable: false },
  { id: 'config', label: 'Configurações', path: '/configuracoes', editable: true },
];

const m = (rede: Access, central: Access, rondas: Access, cadastro: Access, cameras: Access, deteccoes: Access, usuarios: Access, auditoria: Access, config: Access): Record<Module, Access> =>
  ({ rede, central, rondas, cadastro, cameras, deteccoes, usuarios, auditoria, config });

/** Ponto de partida de cada perfil. O proprietário ajusta por pessoa depois. */
export const ROLE_PRESET: Record<Role, { modules: Record<Module, Access>; allUnits: boolean }> = {
  owner: { modules: m('ver', 'editar', 'editar', 'editar', 'editar', 'editar', 'editar', 'ver', 'editar'), allUnits: true },
  admin: { modules: m('ver', 'ver', 'ver', 'editar', 'editar', 'ver', 'editar', 'ver', 'editar'), allUnits: true },
  gestor: { modules: m('ver', 'ver', 'ver', 'editar', 'ver', 'nenhum', 'nenhum', 'nenhum', 'nenhum'), allUnits: false },
  supervisor: { modules: m('ver', 'editar', 'editar', 'ver', 'ver', 'ver', 'nenhum', 'nenhum', 'ver'), allUnits: true },
  operador: { modules: m('nenhum', 'editar', 'ver', 'ver', 'ver', 'nenhum', 'nenhum', 'nenhum', 'nenhum'), allUnits: true },
  auditor: { modules: m('ver', 'ver', 'ver', 'ver', 'ver', 'ver', 'ver', 'ver', 'ver'), allUnits: true },
};

export const ACCESS_LABEL: Record<Access, string> = { nenhum: 'Sem acesso', ver: 'Ver', editar: 'Ver e editar' };

export const canView = (u: User, mod: Module) => u.modules[mod] !== 'nenhum';
export const canEdit = (u: User, mod: Module) => u.modules[mod] === 'editar';

export function canSeeUnit(user: User, unitId: string) {
  return user.unitIds === null || user.unitIds.includes(unitId);
}

/** Pode criar e editar cadastro nesta unidade? Sem unidade: em alguma. */
export function canEditRegistry(user: User, unitId?: string) {
  return canEdit(user, 'cadastro') && (!unitId || canSeeUnit(user, unitId));
}

/** Criar unidade nova pede cadastro com edição e acesso a toda a rede. */
export const canCreateUnit = (user: User) => canEdit(user, 'cadastro') && user.unitIds === null;

/** Primeira tela que a pessoa pode ver. */
export const homePath = (u: User) => MODULES.find((x) => canView(u, x.id))?.path ?? '/sem-acesso';
