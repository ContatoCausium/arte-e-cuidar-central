import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { applyAction, TransitionError } from '../domain/incidentMachine';
import { CURRENT_OPERATOR } from '../domain/seed';
import { initialIncidents, rng, synthIncident } from '../domain/simulator';
import type { ActionKind, EventType, Incident } from '../domain/types';

type State = { incidents: Incident[]; lastSync: number };
type Msg =
  | { t: 'add'; inc: Incident; at: number }
  | { t: 'replace'; inc: Incident; at: number }
  | { t: 'seen'; id: string };

function reducer(s: State, m: Msg): State {
  switch (m.t) {
    case 'add':
      return { incidents: [m.inc, ...s.incidents], lastSync: m.at };
    case 'replace':
      return { incidents: s.incidents.map((i) => (i.id === m.inc.id ? m.inc : i)), lastSync: m.at };
    case 'seen':
      return { ...s, incidents: s.incidents.map((i) => (i.id === m.id && !i.seen ? { ...i, seen: true } : i)) };
  }
}

interface Ctx {
  incidents: Incident[];
  now: number;
  lastSync: number;
  operator: string;
  simulationOn: boolean;
  setSimulationOn: (v: boolean) => void;
  act: (id: string, action: ActionKind, note?: string) => { ok: true } | { ok: false; error: string };
  markSeen: (id: string) => void;
  injectEvent: (type?: EventType) => void;
}

const IncidentsContext = createContext<Ctx | null>(null);

export function IncidentsProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, () => {
    const now = Date.now();
    return { incidents: initialIncidents(now), lastSync: now };
  });
  const [now, setNow] = useState(() => Date.now());
  const [simulationOn, setSimulationOn] = useState(true);
  const rand = useRef(rng(42));
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Simulador: um evento sintético a cada 40–75 s enquanto ligado.
  useEffect(() => {
    if (!simulationOn) return;
    let timer: number;
    const schedule = () => {
      timer = window.setTimeout(() => {
        const at = Date.now();
        dispatch({ t: 'add', inc: synthIncident(rand.current, at), at });
        schedule();
      }, 40000 + rand.current() * 35000);
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [simulationOn]);

  const act = useCallback<Ctx['act']>((id, action, note) => {
    const inc = stateRef.current.incidents.find((i) => i.id === id);
    if (!inc) return { ok: false, error: 'Incidente não encontrado.' };
    try {
      const at = Date.now();
      const next = applyAction(inc, action, CURRENT_OPERATOR, { at, note, expectedVersion: inc.version });
      dispatch({ t: 'replace', inc: next, at });
      return { ok: true };
    } catch (e) {
      if (e instanceof TransitionError) return { ok: false, error: e.message };
      throw e;
    }
  }, []);

  const markSeen = useCallback((id: string) => dispatch({ t: 'seen', id }), []);
  const injectEvent = useCallback((type: EventType = 'fall') => {
    const at = Date.now();
    dispatch({ t: 'add', inc: synthIncident(rand.current, at, type), at });
  }, []);

  const value = useMemo(
    () => ({ incidents: state.incidents, lastSync: state.lastSync, now, operator: CURRENT_OPERATOR, simulationOn, setSimulationOn, act, markSeen, injectEvent }),
    [state, now, simulationOn, act, markSeen, injectEvent],
  );
  return <IncidentsContext.Provider value={value}>{children}</IncidentsContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useIncidents() {
  const ctx = useContext(IncidentsContext);
  if (!ctx) throw new Error('useIncidents fora do IncidentsProvider');
  return ctx;
}
