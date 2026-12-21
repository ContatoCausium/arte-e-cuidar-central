import { createContext, useCallback, useContext, useMemo, useReducer } from 'react';
import { applyRegistry, seedRegistry, type Registry, type RegistryAction } from '../domain/registry';

type Dist<T> = T extends unknown ? Omit<T, 'actor' | 'at'> : never;
export type RegistryCommand = Dist<RegistryAction>;

interface RegistryValue extends Registry {
  /** Aplica a ação ou lança RegistryError com o campo e a mensagem. */
  run: (cmd: RegistryCommand, actor: string) => void;
}

const Ctx = createContext<RegistryValue | null>(null);

function reducer(state: Registry, action: RegistryAction) {
  return applyRegistry(state, action);
}

/** Estado local até o Supabase entrar: mesmas regras de `domain/registry`, que o banco vai repetir. */
export function RegistryProvider({ children, initial }: { children: React.ReactNode; initial?: Registry }) {
  const [state, dispatch] = useReducer(reducer, undefined, () => initial ?? seedRegistry());

  const run = useCallback((cmd: RegistryCommand, actor: string) => {
    const action = { ...cmd, actor, at: Date.now() } as RegistryAction;
    // Valida antes de despachar: o erro sobe para o formulário em vez de quebrar o reducer.
    applyRegistry(state, action);
    dispatch(action);
  }, [state]);

  const value = useMemo(() => ({ ...state, run }), [state, run]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useRegistry() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useRegistry fora do RegistryProvider');
  return v;
}
