/**
 * Perfis e escopo (PRD §4). A interface só esconde o que o perfil não pode fazer;
 * quem decide de verdade é o servidor (RLS no Supabase).
 */
export type Role = 'admin' | 'gestor' | 'operador' | 'supervisor' | 'auditor';

export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Administrador da rede',
  gestor: 'Gestor de unidade',
  operador: 'Operador da central',
  supervisor: 'Supervisor',
  auditor: 'Auditor',
};

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  /** null = todas as unidades da rede. */
  unitIds: string[] | null;
}

/** Pode criar e editar cadastro (unidade, ambiente, residente) nesta unidade? */
export function canEditRegistry(user: User, unitId?: string) {
  if (user.role === 'admin') return true;
  if (user.role === 'gestor') return !unitId || (user.unitIds ?? []).includes(unitId);
  return false;
}

/** Criar unidade nova é só da administração. */
export const canCreateUnit = (user: User) => user.role === 'admin';

export function canSeeUnit(user: User, unitId: string) {
  return user.unitIds === null || user.unitIds.includes(unitId);
}

export function scopeLabel(user: User, unitName: (id: string) => string) {
  if (user.unitIds === null) return 'Todas as unidades';
  return user.unitIds.map(unitName).join(', ');
}
