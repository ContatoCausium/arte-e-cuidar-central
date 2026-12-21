import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { applyFall, seedFalls, type FallCommand, type FallReview } from '../domain/falls';
import { LIVE } from '../lib/supabase';

interface FallsValue {
  falls: FallReview[];
  /** Aplica o comando ou lança FallError com o campo e a mensagem. Devolve a lista nova. */
  run: (c: FallCommand, actor: string) => FallReview[];
}
const Ctx = createContext<FallsValue | null>(null);

/** No ambiente real começa vazio: ainda não há tabela no banco, e dado sintético não se mistura com o real. */
export function FallsProvider({ children, initial }: { children: React.ReactNode; initial?: FallReview[] }) {
  const [falls, setFalls] = useState<FallReview[]>(() => initial ?? (LIVE ? [] : seedFalls(Date.now())));
  const run = useCallback((c: FallCommand, actor: string) => {
    const next = applyFall(falls, { ...c, actor, at: Date.now() });
    setFalls(next);
    return next;
  }, [falls]);
  const value = useMemo(() => ({ falls, run }), [falls, run]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

const FALLBACK: FallsValue = { falls: [], run: () => [] };
// eslint-disable-next-line react-refresh/only-export-components
export function useFalls() { return useContext(Ctx) ?? FALLBACK; }
