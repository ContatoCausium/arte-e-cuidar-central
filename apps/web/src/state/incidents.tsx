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
  act: (id: string, action: ActionKind, note?: string, target?: string) => { ok: true } | { ok: false; error: string };
  /** Conexão com o servidor de tempo real (simulada no laboratório). */
  online: boolean;
  setOnline: (v: boolean) => void;
  /** Eventos que chegaram durante a queda e entraram na volta. */
  backfilled: number;
  handovers: Handover[];
  handover: (to: string, note: string) => { ok: true; moved: number } | { ok: false; error: string };
  markSeen: (id: string) => void;
  injectEvent: (type?: EventType) => void;
}

export interface Handover { at: number; from: string; to: string; note: string; open: number; moved: string[] }

const IncidentsContext = createContext<Ctx | null>(null);

export function IncidentsProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, () => {
    const now = Date.now();
    return { incidents: initialIncidents(now), lastSync: now };
  });
  const [now, setNow] = useState(() => Date.now());
  const [simulationOn, setSimulationOn] = useState(true);
  const [online, setOnlineState] = useState(true);
  const [backfilled, setBackfilled] = useState(0);
  const [handovers, setHandovers] = useState<Handover[]>([]);
  const buffer = useRef<Incident[]>([]);
  const onlineRef = useRef(true);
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
        const inc = synthIncident(rand.current, at);
        // Sem conexão, o evento existe no servidor mas não chega à tela até reconectar.
        if (onlineRef.current) dispatch({ t: 'add', inc, at }); else buffer.current.push(inc);
        schedule();
      }, 40000 + rand.current() * 35000);
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [simulationOn]);

  const setOnline = useCallback((v: boolean) => {
    onlineRef.current = v;
    setOnlineState(v);
    if (v) {
      const missed = buffer.current;
      buffer.current = [];
      setBackfilled(missed.length);
      const at = Date.now();
      missed.forEach((inc) => dispatch({ t: 'add', inc, at }));
    } else setBackfilled(0);
  }, []);

  const handover = useCallback<Ctx['handover']>((to, note) => {
    if (!note.trim()) return { ok: false, error: 'Escreva o resumo do turno.' };
    if (to === CURRENT_OPERATOR) return { ok: false, error: 'Escolha outra pessoa para receber o turno.' };
    const at = Date.now();
    const mine = stateRef.current.incidents.filter((i) => i.assignee === CURRENT_OPERATOR && i.status !== 'false_alarm' && i.status !== 'resolved');
    for (const inc of mine) {
      const next = applyAction(inc, 'reassign', CURRENT_OPERATOR, { at, note: `Passagem de turno: ${note.trim()}`, expectedVersion: inc.version, target: to });
      dispatch({ t: 'replace', inc: next, at });
    }
    const open = stateRef.current.incidents.filter((i) => i.status !== 'false_alarm' && i.status !== 'resolved').length;
    setHandovers((h) => [{ at, from: CURRENT_OPERATOR, to, note: note.trim(), open, moved: mine.map((i) => i.id) }, ...h]);
    return { ok: true, moved: mine.length };
  }, []);

  const act = useCallback<Ctx['act']>((id, action, note, target) => {
    if (!onlineRef.current) return { ok: false, error: 'Sem conexão com a Central. A ação não foi registrada; tente de novo ao reconectar.' };
    const inc = stateRef.current.incidents.find((i) => i.id === id);
    if (!inc) return { ok: false, error: 'Incidente não encontrado.' };
    try {
      const at = Date.now();
      const next = applyAction(inc, action, CURRENT_OPERATOR, { at, note, expectedVersion: inc.version, target });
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
    const inc = synthIncident(rand.current, at, type);
    if (onlineRef.current) dispatch({ t: 'add', inc, at }); else buffer.current.push(inc);
  }, []);

  const value = useMemo(
    () => ({ incidents: state.incidents, lastSync: state.lastSync, now, operator: CURRENT_OPERATOR, simulationOn, setSimulationOn, act, markSeen, injectEvent, online, setOnline, backfilled, handovers, handover }),
    [state, now, simulationOn, act, markSeen, injectEvent, online, setOnline, backfilled, handovers, handover],
  );
  return <IncidentsContext.Provider value={value}>{children}</IncidentsContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useIncidents() {
  const ctx = useContext(IncidentsContext);
  if (!ctx) throw new Error('useIncidents fora do IncidentsProvider');
  return ctx;
}
