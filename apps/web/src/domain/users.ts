import { ROLE_PRESET, type Access, type Module, type Role, type User } from './access';

/**
 * Pessoas com acesso ao sistema. Regras puras; o servidor repete todas.
 * Sem cadastro público: alguém com "Usuários e acessos" convida.
 */

export class UsersError extends Error {
  field: string;
  constructor(field: string, message: string) { super(message); this.field = field; }
}

const DAY = 86_400_000;

export interface InviteInput {
  name: string;
  email: string;
  role: Role;
  unitIds: string[] | null;
  modules: Record<Module, Access>;
  validDays: number;
}
export type AccessInput = Pick<InviteInput, 'role' | 'unitIds' | 'modules'>;

export type UsersAction =
  | { type: 'invite'; input: InviteInput; by: User; at: number }
  | { type: 'access'; id: string; input: AccessInput; by: User; at: number }
  | { type: 'status'; id: string; status: 'ativo' | 'desativado'; by: User; at: number }
  | { type: 'accept'; id: string; at: number }
  | { type: 'revoke'; id: string; by: User; at: number };

const user = (id: string, name: string, email: string, role: Role, unitIds: string[] | null, at: number, status: User['status'] = 'ativo'): User => ({
  id, name, email, role, unitIds, modules: { ...ROLE_PRESET[role].modules }, status,
  history: [{ at, actor: 'Sistema', text: status === 'convidado' ? 'Convite enviado' : 'Acesso criado (semente de laboratório)' }],
});

/** Pessoas sintéticas do laboratório. Bruno é o proprietário que define os acessos. */
export function seedUsers(now = Date.now()): User[] {
  const t = now - 60 * DAY;
  const pending = user('usr-carla', 'Carla Nunes', 'carla.nunes@lab.arteecuidar.test', 'supervisor', null, now - 2 * DAY, 'convidado');
  pending.invitedAt = now - 2 * DAY;
  pending.inviteExpiresAt = now + 5 * DAY;
  return [
    user('usr-bruno', 'Bruno', 'bruno@lab.arteecuidar.test', 'owner', null, t),
    user('usr-helena', 'Helena Prado', 'helena.prado@lab.arteecuidar.test', 'admin', null, t),
    user('usr-rafael', 'Rafael Moura', 'rafael.moura@lab.arteecuidar.test', 'gestor', ['u-norte'], t),
    user('usr-marina', 'Marina Souza', 'marina.souza@lab.arteecuidar.test', 'operador', null, t),
    user('usr-paulo', 'Paulo Reis', 'paulo.reis@lab.arteecuidar.test', 'auditor', null, t),
    pending,
  ];
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const activeOwners = (users: User[]) => users.filter((u) => u.role === 'owner' && u.status === 'ativo');

/** Só quem edita "Usuários e acessos" mexe em pessoas; só proprietário mexe em proprietário. */
export function canManage(by: User, target?: User, role?: Role) {
  if (by.modules.usuarios !== 'editar' || by.status !== 'ativo') return false;
  if (by.role === 'owner') return true;
  return target?.role !== 'owner' && role !== 'owner';
}

export function validateAccess(input: AccessInput): Record<string, string> {
  const e: Record<string, string> = {};
  if (input.unitIds !== null && input.unitIds.length === 0) e.units = 'Escolha ao menos uma unidade ou marque toda a rede.';
  if (Object.values(input.modules).every((a) => a === 'nenhum')) e.modules = 'Libere ao menos um módulo.';
  if (input.role === 'owner' && input.unitIds !== null) e.units = 'Proprietário tem acesso a toda a rede.';
  return e;
}

export function validateInvite(users: User[], input: InviteInput): Record<string, string> {
  const e: Record<string, string> = {};
  if (!input.name.trim()) e.name = 'Informe o nome.';
  const email = input.email.trim().toLowerCase();
  if (!EMAIL.test(email)) e.email = 'Informe um e-mail válido.';
  else if (users.some((u) => u.email === email && u.status !== 'desativado')) e.email = 'Já existe uma pessoa com este e-mail.';
  if (!Number.isInteger(input.validDays) || input.validDays < 1 || input.validDays > 30) e.validDays = 'O convite vale de 1 a 30 dias.';
  return { ...e, ...validateAccess(input) };
}

const fail = (errors: Record<string, string>) => {
  const [field, msg] = Object.entries(errors)[0];
  throw new UsersError(field, msg);
};
const log = (u: User, at: number, actor: string, text: string): User => ({ ...u, history: [...u.history, { at, actor, text }] });

export function applyUsers(users: User[], a: UsersAction): User[] {
  switch (a.type) {
    case 'invite': {
      if (!canManage(a.by, undefined, a.input.role)) throw new UsersError('role', 'Seu acesso não permite convidar com este perfil.');
      const errors = validateInvite(users, a.input);
      if (Object.keys(errors).length) fail(errors);
      const u: User = {
        id: `usr-${a.at.toString(36)}`, name: a.input.name.trim(), email: a.input.email.trim().toLowerCase(), role: a.input.role,
        unitIds: a.input.role === 'owner' ? null : a.input.unitIds, modules: { ...a.input.modules }, status: 'convidado',
        invitedAt: a.at, inviteExpiresAt: a.at + a.input.validDays * DAY,
        history: [{ at: a.at, actor: a.by.name, text: `Convite enviado, válido por ${a.input.validDays} dia${a.input.validDays > 1 ? 's' : ''}` }],
      };
      return [...users, u];
    }
    case 'access': {
      const target = users.find((u) => u.id === a.id);
      if (!target) throw new UsersError('id', 'Pessoa não encontrada.');
      if (!canManage(a.by, target, a.input.role)) throw new UsersError('role', 'Seu acesso não permite alterar esta pessoa.');
      if (target.id === a.by.id && a.input.role !== target.role) throw new UsersError('role', 'Você não pode mudar o seu próprio perfil.');
      const errors = validateAccess(a.input);
      if (Object.keys(errors).length) fail(errors);
      if (target.role === 'owner' && a.input.role !== 'owner' && target.status === 'ativo' && activeOwners(users).length === 1)
        throw new UsersError('role', 'A rede precisa de ao menos um proprietário ativo.');
      return users.map((u) => (u.id === a.id ? log({ ...u, role: a.input.role, unitIds: a.input.role === 'owner' ? null : a.input.unitIds, modules: { ...a.input.modules } }, a.at, a.by.name, 'Acesso alterado') : u));
    }
    case 'status': {
      const target = users.find((u) => u.id === a.id);
      if (!target) throw new UsersError('id', 'Pessoa não encontrada.');
      if (!canManage(a.by, target)) throw new UsersError('status', 'Seu acesso não permite alterar esta pessoa.');
      if (a.status === 'desativado') {
        if (target.id === a.by.id) throw new UsersError('status', 'Você não pode desativar o seu próprio acesso.');
        if (target.role === 'owner' && activeOwners(users).length === 1) throw new UsersError('status', 'A rede precisa de ao menos um proprietário ativo.');
      }
      const text = a.status === 'desativado' ? 'Acesso desativado; sessões encerradas' : 'Acesso reativado';
      return users.map((u) => (u.id === a.id ? log({ ...u, status: a.status }, a.at, a.by.name, text) : u));
    }
    case 'revoke': {
      const target = users.find((u) => u.id === a.id);
      if (!target || target.status !== 'convidado') throw new UsersError('id', 'Convite não encontrado.');
      if (!canManage(a.by, target)) throw new UsersError('status', 'Seu acesso não permite cancelar este convite.');
      return users.map((u) => (u.id === a.id ? log({ ...u, status: 'desativado', inviteExpiresAt: a.at }, a.at, a.by.name, 'Convite cancelado') : u));
    }
    case 'accept': {
      const target = users.find((u) => u.id === a.id);
      if (!target || target.status !== 'convidado') throw new UsersError('id', 'Convite não encontrado.');
      if ((target.inviteExpiresAt ?? 0) < a.at) throw new UsersError('id', 'Este convite expirou. Peça um novo.');
      return users.map((u) => (u.id === a.id ? log({ ...u, status: 'ativo' }, a.at, u.name, 'Aceitou o convite') : u));
    }
  }
}
