import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState } from 'react';
import type { User } from '../domain/access';
import { applyUsers, seedUsers, UsersError, type UsersAction } from '../domain/users';
import { LIVE, db } from '../lib/supabase';
import { toUser, type MembershipRow } from '../live/mappers';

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
  /** Modo real (Supabase) ou laboratório. */
  live: boolean;
  /** false enquanto a sessão salva ainda está sendo conferida. */
  ready: boolean;
  /** Organização de quem está logado (modo real). */
  orgId: string | null;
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

export function AuthProvider(props: { children: React.ReactNode; initialUserId?: string | null; initialUsers?: User[] }) {
  return LIVE ? <LiveAuthProvider>{props.children}</LiveAuthProvider> : <LabAuthProvider {...props} />;
}

function LabAuthProvider({ children, initialUserId, initialUsers }: { children: React.ReactNode; initialUserId?: string | null; initialUsers?: User[] }) {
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

  const value = useMemo(() => ({ live: false, ready: true, orgId: null, user, users, signIn, signInAs, signOut, manage }), [user, users, signIn, signInAs, signOut, manage]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/**
 * Sessão real do Supabase Auth. Sem cadastro público: a pessoa é criada pelo proprietário
 * e o acesso (perfil, unidades, módulos) vem da tabela memberships, que o banco também usa no RLS.
 */
function LiveAuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [orgId, setOrgId] = useState<string | null>(null);
  const [users, setUsers] = useState<User[]>([]);

  const load = useCallback(async (uid: string | null, email: string) => {
    if (!uid) { setUser(null); setOrgId(null); setUsers([]); setReady(true); return null; }
    const { data } = await db().from('memberships').select('*').eq('user_id', uid).eq('status', 'ativo').limit(1).maybeSingle<MembershipRow>();
    if (!data) { setUser(null); setOrgId(null); setReady(true); return null; }
    const me = toUser(data, email);
    setUser(me);
    setOrgId(data.organization_id);
    // Lista de pessoas: só volta o que o RLS deixa ver (a própria linha, ou todas com acesso a Usuários).
    const all = await db().from('memberships').select('*').eq('organization_id', data.organization_id);
    setUsers((all.data as MembershipRow[] | null)?.map((m) => toUser(m, m.user_id === uid ? email : '')) ?? [me]);
    setReady(true);
    return me;
  }, []);

  useEffect(() => {
    const auth = db().auth;
    auth.getSession().then(({ data }) => load(data.session?.user.id ?? null, data.session?.user.email ?? ''));
    const { data: sub } = auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') { setUser(null); setOrgId(null); setUsers([]); }
      if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') load(session?.user.id ?? null, session?.user.email ?? '');
    });
    return () => sub.subscription.unsubscribe();
  }, [load]);

  const signIn = useCallback<AuthValue['signIn']>(async (email, password) => {
    const { data, error } = await db().auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    // Mesma mensagem para qualquer falha: não revela quais e-mails existem.
    if (error || !data.user) return { ok: false, error: 'E-mail ou senha incorretos.' };
    const me = await load(data.user.id, data.user.email ?? '');
    if (!me) { await db().auth.signOut(); return { ok: false, error: 'Seu acesso ainda não foi liberado pelo proprietário da rede.' }; }
    return { ok: true, user: me };
  }, [load]);

  const signOut = useCallback(() => { void db().auth.signOut(); setUser(null); }, []);
  const signInAs = useCallback(() => null, []);
  const manage = useCallback(() => {
    throw new UsersError('form', 'No ambiente real, convites e acessos ainda são feitos pelo suporte técnico.');
  }, []);

  const value = useMemo(() => ({ live: true, ready, orgId, user, users, signIn, signInAs, signOut, manage }), [ready, orgId, user, users, signIn, signInAs, signOut, manage]);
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
