import type { User } from '../domain/access';

/** Perfis sintéticos do laboratório. Somem quando o login passar para o Supabase Auth. */
export const DEMO_USERS: User[] = [
  { id: 'usr-admin', name: 'Helena Prado', email: 'admin@lab.arteecuidar.test', role: 'admin', unitIds: null },
  { id: 'usr-gestor', name: 'Rafael Moura', email: 'gestor.norte@lab.arteecuidar.test', role: 'gestor', unitIds: ['u-norte'] },
  { id: 'usr-operador', name: 'Marina Souza', email: 'operadora@lab.arteecuidar.test', role: 'operador', unitIds: null },
  { id: 'usr-auditor', name: 'Paulo Reis', email: 'auditor@lab.arteecuidar.test', role: 'auditor', unitIds: null },
];
/** Senha única do laboratório, documentada no README. Não é segredo e não vale fora deste ambiente. */
export const LAB_PASSWORD = 'laboratorio';

