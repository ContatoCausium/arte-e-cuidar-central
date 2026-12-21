import { createContext, useCallback, useContext, useMemo, useReducer, useState } from 'react';
import type { User } from '../domain/access';
import { applyUsers, seedUsers, type UsersAction } from '../domain/users';

/**
 * Sessão e pessoas do laboratório. Mesma forma da futura sessão do Supabase Auth:
 * e-mail e senha, sem cadastro público, sem revelar se o e-mail existe.
 * A sessão guarda só o id: se o acesso for desativado ou mudar, vale na hora.
 */
/** Senha única do laboratório, documentada no README. Não é segredo e não vale fora deste ambiente. */
export const LAB_PASSWORD = 'laboratorio';
const KEY = 'aec.session';

type Dist<T> = T extends unknown ? Omit<T, 'by' | 'at'> : never;
export type UsersCommand = Dist<UsersAction>;

interface AuthValue {
  user: User | null;
  users: User[];
  signIn: (email: string, password: string) => Promise<{ ok: true; user: User } | { ok: false; error: string }>;
  signInAs: (userId: string) => User | null;
  signOut: () => void;
  /** Aplica a ação em nome de quem está logado ou lança UsersError. */
  manage: (cmd: UsersCommand) => void;
}

const Ctx = createContext<AuthValue | null>(null);

const readSession = () => {
  try { return sessionStorage.getItem(KEY); } catch { return null; }
};
const writeSession = (id: string | null) => {
  try {
    if (id) sessionStorage.setItem(KEY, id);
    else sessionStorage.removeItem(KEY);
  } catch { /* navegação privada: sessão só em memória */ }
};

export function AuthProvider({ children, initialUserId, initialUsers }: { children: React.ReactNode; initialUserId?: string | null; initialUsers?: User[] }) {
  const [users, dispatch] = useReducer(applyUsers, undefined, () => initialUsers ?? seedUsers());
  const [sessionId, setSessionId] = useState<string | null>(() => (initialUserId !== undefined ? initialUserId : readSession()));
  const user = users.find((u) => u.id === sessionId && u.status === 'ativo') ?? null;

  const persist = useCallback((id: string | null) => { setSessionId(id); writeSession(id); }, []);

  const signIn = useCallback<AuthValue['signIn']>(async (email, password) => {
    await new Promise((r) => setTimeout(r, 350));
    const u = users.find((x) => x.email === email.trim().toLowerCase() && x.status === 'ativo');
    // Mensagem única para qualquer falha: não revela quais e-mails existem nem se o acesso está desativado.
    if (!u || password !== LAB_PASSWORD) return { ok: false, error: 'E-mail ou senha incorretos.' };
    persist(u.id);
    return { ok: true, user: u };
  }, [users, persist]);

  const signInAs = useCallback((id: string) => {
    const u = users.find((x) => x.id === id && x.status === 'ativo') ?? null;
    persist(u?.id ?? null);
    return u;
  }, [users, persist]);

  const signOut = useCallback(() => persist(null), [persist]);

  const manage = useCallback((cmd: UsersCommand) => {
    const action = (cmd.type === 'accept' ? { ...cmd, at: Date.now() } : { ...cmd, by: user!, at: Date.now() }) as UsersAction;
    applyUsers(users, action); // valida antes: o erro sobe para a tela
    dispatch(action);
  }, [users, user]);

  const value = useMemo(() => ({ user, users, signIn, signInAs, signOut, manage }), [user, users, signIn, signInAs, signOut, manage]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth fora do AuthProvider');
  return v;
}

/** Usuário garantido: só use dentro de rotas protegidas. */
// eslint-disable-next-line react-refresh/only-export-components
export function useUser() {
  const { user } = useAuth();
  if (!user) throw new Error('Rota protegida sem sessão');
  return user;
}
