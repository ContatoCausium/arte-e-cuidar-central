import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { applyAction, TransitionError } from '../domain/incidentMachine';
import { CURRENT_OPERATOR } from '../domain/seed';
import { initialIncidents, rng, synthIncident } from '../domain/simulator';
import type { ActionKind, EventType, Incident } from '../domain/types';
import { LIVE, db } from '../lib/supabase';
import { toIncident, type EventRow, type IncidentRow } from '../live/mappers';
import { useAuth } from './auth';
import { useRegistry } from './registry';
import { useSettings } from './settings';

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
  return LIVE ? <LiveIncidentsProvider>{children}</LiveIncidentsProvider> : <LabIncidentsProvider>{children}</LabIncidentsProvider>;
}

function LabIncidentsProvider({ children }: { children: ReactNode }) {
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
  const { bedEdgeRooms } = useSettings().settings;
  const edgeRooms = useRef(bedEdgeRooms);
  edgeRooms.current = bedEdgeRooms;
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
        const inc = synthIncident(rand.current, at, undefined, edgeRooms.current);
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
    const inc = synthIncident(rand.current, at, type, edgeRooms.current);
    if (onlineRef.current) dispatch({ t: 'add', inc, at }); else buffer.current.push(inc);
  }, []);

  const value = useMemo(
    () => ({ incidents: state.incidents, lastSync: state.lastSync, now, operator: CURRENT_OPERATOR, simulationOn, setSimulationOn, act, markSeen, injectEvent, online, setOnline, backfilled, handovers, handover }),
    [state, now, simulationOn, act, markSeen, injectEvent, online, setOnline, backfilled, handovers, handover],
  );
  return <IncidentsContext.Provider value={value}>{children}</IncidentsContext.Provider>;
}

/**
 * Central no modo real: fila do banco com tempo real. Toda mudança de estado passa por act_on_incident,
 * que confere permissão e versão e grava a linha do tempo na mesma transação.
 */
function LiveIncidentsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { envs } = useRegistry();
  const [rows, setRows] = useState<IncidentRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [seen, setSeen] = useState<Set<string>>(() => new Set());
  const [now, setNow] = useState(() => Date.now());
  const [lastSync, setLastSync] = useState(() => Date.now());
  const [online, setOnlineState] = useState(true);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const load = useCallback(async () => {
    const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const inc = await db().from('incidents').select('*').gte('detected_at', since).order('detected_at', { ascending: false }).limit(300);
    const list = (inc.data ?? []) as IncidentRow[];
    const ev = list.length ? await db().from('incident_events').select('*').in('incident_id', list.map((i) => i.id)).order('at') : { data: [] };
    setRows(list);
    setEvents((ev.data ?? []) as EventRow[]);
    setLastSync(Date.now());
  }, []);

  useEffect(() => {
    if (!user) { setRows([]); setEvents([]); return; }
    void load();
    const ch = db().channel('central')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'incidents' }, (p) => {
        const r = p.new as IncidentRow;
        if (!r?.id) return;
        setRows((cur) => (cur.some((x) => x.id === r.id) ? cur.map((x) => (x.id === r.id ? r : x)) : [r, ...cur]));
        setLastSync(Date.now());
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'incident_events' }, (p) => {
        const e = p.new as EventRow;
        setEvents((cur) => (cur.some((x) => x.id === e.id) ? cur : [...cur, e]));
      })
      .subscribe((status) => {
        const ok = status === 'SUBSCRIBED';
        setOnlineState(ok);
        // Ao reconectar, busca de novo tudo o que pode ter chegado durante a queda.
        if (ok) void load();
      });
    return () => { void db().removeChannel(ch); };
  }, [user, load]);

  const me = useMemo(() => ({ id: user?.id ?? '', name: user?.name ?? 'Você' }), [user]);
  const incidents = useMemo(() => {
    const byInc = new Map<string, EventRow[]>();
    for (const e of events) byInc.set(e.incident_id, [...(byInc.get(e.incident_id) ?? []), e]);
    return rows.map((r) => toIncident(r, byInc.get(r.id) ?? [], me, seen.has(r.id) || r.status !== 'open'));
  }, [rows, events, me, seen]);

  const act = useCallback<Ctx['act']>((id, action, note) => {
    const inc = rowsRef.current.find((i) => i.id === id);
    if (!inc) return { ok: false, error: 'Incidente não encontrado.' };
    if (action === 'reassign') return { ok: false, error: 'No ambiente real, a troca de responsável ainda não está disponível.' };
    if ((action === 'note' || action === 'escalate' || action === 'call') && !note?.trim()) return { ok: false, error: 'Escreva a nota antes de registrar.' };
    void db().rpc('act_on_incident', { p_id: id, p_action: action, p_expected_version: inc.version, p_note: note ?? null }).then(({ data, error }) => {
      if (error) { console.error(error.message); void load(); return; }
      if (data) setRows((cur) => cur.map((x) => (x.id === id ? (data as IncidentRow) : x)));
    });
    return { ok: true };
  }, [load]);

  const markSeen = useCallback((id: string) => setSeen((s) => (s.has(id) ? s : new Set(s).add(id))), []);

  // "Gerar" na Central cria um alerta de teste, sempre marcado como simulado, num ambiente que não é banheiro.
  const injectEvent = useCallback((type: EventType = 'fall') => {
    const env = envs.find((e) => e.kind !== 'banheiro' && e.status === 'ativo' && (e.kind === 'quarto' || !['fall', 'bed_exit', 'bed_stand', 'bed_edge'].includes(type)))
      ?? envs.find((e) => e.kind !== 'banheiro');
    if (!env) return;
    void db().rpc('create_test_incident', { p_environment: env.id, p_type: type }).then(({ error }) => { if (error) console.error(error.message); });
  }, [envs]);

  const noop = useCallback(() => {}, []);
  const handover = useCallback<Ctx['handover']>(() => ({ ok: false, error: 'No ambiente real, a passagem de turno ainda não está disponível.' }), []);
  const value = useMemo(
    () => ({ incidents, lastSync, now, operator: me.name, simulationOn: false, setSimulationOn: noop, act, markSeen, injectEvent, online, setOnline: noop, backfilled: 0, handovers: [], handover }),
    [incidents, lastSync, now, me.name, noop, act, markSeen, injectEvent, online, handover],
  );
  return <IncidentsContext.Provider value={value}>{children}</IncidentsContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useIncidents() {
  const ctx = useContext(IncidentsContext);
  if (!ctx) throw new Error('useIncidents fora do IncidentsProvider');
  return ctx;
}
