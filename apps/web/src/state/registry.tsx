import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState } from 'react';
import { applyRegistry, RegistryError, seedRegistry, type Registry, type RegistryAction } from '../domain/registry';
import { replaceCatalog } from '../domain/seed';
import { LIVE, db } from '../lib/supabase';
import { toRegEnv, toRegUnit, toRoom, toUnit, type EnvRow, type UnitRow } from '../live/mappers';
import { useAuth } from './auth';

type Dist<T> = T extends unknown ? Omit<T, 'actor' | 'at'> : never;
export type RegistryCommand = Dist<RegistryAction>;

interface RegistryValue extends Registry {
  /** Modo real: dados já carregados do banco. */
  loaded: boolean;
  reload: () => Promise<void>;
  /** Aplica a ação ou lança RegistryError com o campo e a mensagem. */
  run: (cmd: RegistryCommand, actor: string) => void;
}

const Ctx = createContext<RegistryValue | null>(null);

function reducer(state: Registry, action: RegistryAction) {
  return applyRegistry(state, action);
}

/** Estado local até o Supabase entrar: mesmas regras de `domain/registry`, que o banco vai repetir. */
export function RegistryProvider(props: { children: React.ReactNode; initial?: Registry }) {
  return LIVE ? <LiveRegistryProvider>{props.children}</LiveRegistryProvider> : <LabRegistryProvider {...props} />;
}

function LabRegistryProvider({ children, initial }: { children: React.ReactNode; initial?: Registry }) {
  const [state, dispatch] = useReducer(reducer, undefined, () => initial ?? seedRegistry());

  const run = useCallback((cmd: RegistryCommand, actor: string) => {
    const action = { ...cmd, actor, at: Date.now() } as RegistryAction;
    // Valida antes de despachar: o erro sobe para o formulário em vez de quebrar o reducer.
    applyRegistry(state, action);
    dispatch(action);
  }, [state]);

  const value = useMemo(() => ({ ...state, run, loaded: true, reload: async () => {} }), [state, run]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

const EMPTY: Registry = { units: [], envs: [], residents: [] };

/** Unidades e ambientes do banco. Residentes ainda não vão para o banco (sem dados pessoais na demonstração). */
function LiveRegistryProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [state, setState] = useState<Registry>(EMPTY);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    const [u, e, d] = await Promise.all([
      db().from('units').select('*').order('code'),
      db().from('environments').select('*').order('name'),
      db().from('devices').select('code, environment_id'),
    ]);
    const units = (u.data ?? []) as UnitRow[];
    const envs = (e.data ?? []) as EnvRow[];
    const devs = (d.data ?? []) as { code: string; environment_id: string | null }[];
    const camsOf = (envId: string) => devs.filter((x) => x.environment_id === envId).map((x) => x.code);
    replaceCatalog(units.map(toUnit), envs.filter((x) => x.kind !== 'banheiro').map((x) => toRoom(x, units.find((y) => y.id === x.unit_id), camsOf(x.id)[0])));
    setState({ units: units.map(toRegUnit), envs: envs.map((x) => toRegEnv(x, camsOf(x.id))), residents: [] });
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!user) { setState(EMPTY); setLoaded(false); return; }
    void reload();
  }, [user, reload]);

  const run = useCallback((cmd: RegistryCommand, actor: string) => {
    const action = { ...cmd, actor, at: Date.now() } as RegistryAction;
    const next = applyRegistry(state, action); // mesmas validações do laboratório; o banco repete as regras
    let write: PromiseLike<{ error: { message: string } | null }>;
    if (action.type === 'env.save') {
      const row = { unit_id: action.input.unitId, name: action.input.name.trim(), kind: action.input.kind, beds: action.input.beds };
      write = action.id ? db().from('environments').update(row).eq('id', action.id) : db().from('environments').insert(row);
    } else if (action.type === 'env.status') {
      write = db().from('environments').update({ status: action.status }).eq('id', action.id);
    } else if (action.type === 'unit.save' && action.id) {
      const i = action.input;
      write = db().from('units').update({ code: i.code.trim().toUpperCase(), name: i.name.trim(), address: i.address.trim(), phone: i.phone.trim() }).eq('id', action.id);
    } else {
      throw new RegistryError('form', 'No ambiente real esta alteração ainda é feita pelo suporte técnico.');
    }
    setState(next);
    void Promise.resolve(write).then(({ error }) => {
      if (error) console.error(`Não foi possível salvar: ${error.message}`);
      return reload();
    });
  }, [state, reload]);

  const value = useMemo(() => ({ ...state, run, loaded, reload }), [state, run, loaded, reload]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useRegistry() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useRegistry fora do RegistryProvider');
  return v;
}
