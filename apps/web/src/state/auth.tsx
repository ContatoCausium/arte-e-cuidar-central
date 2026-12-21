import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { User } from '../domain/access';
import { DEMO_USERS, LAB_PASSWORD } from './demoUsers';

/**
 * Sessão de laboratório. Mesma forma da futura sessão do Supabase Auth:
 * signIn por e-mail e senha, sem cadastro público, sem revelar se o e-mail existe.
 * Nada aqui é credencial real: são perfis sintéticos, só neste navegador.
 */
const KEY = 'aec.session';

interface AuthValue {
  user: User | null;
  signIn: (email: string, password: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  signInAs: (userId: string) => void;
  signOut: () => void;
}

const Ctx = createContext<AuthValue | null>(null);

function restore(): User | null {
  try {
    const id = sessionStorage.getItem(KEY);
    return DEMO_USERS.find((u) => u.id === id) ?? null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children, initialUser }: { children: React.ReactNode; initialUser?: User | null }) {
  const [user, setUser] = useState<User | null>(() => (initialUser !== undefined ? initialUser : restore()));

  const persist = useCallback((u: User | null) => {
    setUser(u);
    try {
      if (u) sessionStorage.setItem(KEY, u.id);
      else sessionStorage.removeItem(KEY);
    } catch { /* navegação privada: sessão só em memória */ }
  }, []);

  const signIn = useCallback<AuthValue['signIn']>(async (email, password) => {
    // Pequena espera para a interface mostrar o estado "Entrando…" como fará com a rede.
    await new Promise((r) => setTimeout(r, 350));
    const u = DEMO_USERS.find((x) => x.email === email.trim().toLowerCase());
    // Mensagem única para e-mail ou senha errados: não revela quais e-mails existem.
    if (!u || password !== LAB_PASSWORD) return { ok: false, error: 'E-mail ou senha incorretos.' };
    persist(u);
    return { ok: true };
  }, [persist]);

  const signInAs = useCallback((id: string) => persist(DEMO_USERS.find((u) => u.id === id) ?? null), [persist]);
  const signOut = useCallback(() => persist(null), [persist]);

  const value = useMemo(() => ({ user, signIn, signInAs, signOut }), [user, signIn, signInAs, signOut]);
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
