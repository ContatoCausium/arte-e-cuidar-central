import { ArrowsClockwise, Television, Bell, BellSlash, CloudSlash, Keyboard, Phone, ShieldCheck, UserSwitch } from '../../components/icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Severity } from '../../components/Badges';
import { EVENT_HINT, EVENT_LABEL, SEVERITY_LABEL, SEVERITY_RANK, STATUS_LABEL, TECHNICAL_EVENTS } from '../../domain/catalog';
import { ACTION_LABEL, ACTION_ORDER, IRREVERSIBLE, canApply, isFinal } from '../../domain/incidentMachine';
import { UNITS, roomById, unitById } from '../../domain/seed';
import { LIVE } from '../../lib/supabase';
import type { ActionKind, EventType, Incident, Severity as Sev } from '../../domain/types';
import { fmtClock, fmtScore, fmtTime, fmtWait, shortId } from '../../lib/format';
import { useSettings } from '../../state/settings';
import { useIncidents } from '../../state/incidents';
import { CameraView, type SceneEvent } from '../../components/CameraView';
import { useCentralShortcuts } from './useCentralShortcuts';
import { CallDialog, HandoverDialog, ReassignDialog } from './CentralDialogs';
import { Replay } from '../../components/Replay';
import { canView } from '../../domain/access';
import { needsReview } from '../../domain/falls';
import { hasReplay } from '../../domain/replay';
import { useUser } from '../../state/auth';
import { Link, useLocation, useNavigate } from 'react-router-dom';

type Scope = 'open' | 'mine' | 'all';

/** Próximo passo e alternativas para cada estado: só mostra o que faz sentido agora. */
const TECH_NOTE: Partial<Record<Incident['type'], string>> = {
  camera_offline: 'Câmera sem imagem desde este quadro',
  camera_unstable: 'Imagem intermitente: quadros chegando com falha',
  low_quality: 'Imagem escura ou obstruída',
  gateway_offline: 'Gateway da unidade sem contato: cobertura desconhecida',
  service_degraded: 'Recebimento de eventos atrasado',
};

function nextSteps(inc: Incident, me: string): { primary?: ActionKind; secondary: ActionKind[] } {
  if (isFinal(inc.status)) return { secondary: [] };
  if (inc.status === 'open') return { primary: 'assign', secondary: [] };
  if (inc.assignee !== me) return { secondary: [] };
  if (inc.status === 'assigned') return { primary: 'confirm', secondary: ['false_alarm', 'escalate'] };
  if (inc.status === 'confirmed') return { primary: 'escalate', secondary: ['resolve'] };
  if (!inc.timeline.some((t) => t.kind === 'arrive')) return { primary: 'arrive', secondary: ['resolve'] };
  return { primary: 'resolve', secondary: [] };
}

export function CentralPage() {
  const { slaSeconds: SLA, bedEdgeRooms } = useSettings().settings;
  const [simType, setSimType] = useState<EventType>('fall');
  const { incidents, now, operator, lastSync, simulationOn, setSimulationOn, act, markSeen, injectEvent, online, setOnline, backfilled, handovers, handover } = useIncidents();
  const user = useUser();
  const supervises = ['owner', 'admin', 'supervisor'].includes(user.role);
  const [calling, setCalling] = useState(false);
  const [reassigning, setReassigning] = useState(false);
  const [handing, setHanding] = useState(false);
  const [offlineSince, setOfflineSince] = useState<number | null>(null);
  const [showBackfill, setShowBackfill] = useState(false);
  const [scope, setScope] = useState<Scope>('open');
  const [sev, setSev] = useState<Sev | 'all'>('all');
  const [unit, setUnit] = useState('all');
  const [query, setQuery] = useState('');
  const location = useLocation();
  const navigate = useNavigate();
  const [selectedId, setSelectedId] = useState<string | null>(() => (location.state as { open?: string } | null)?.open ?? null);
  const [sound, setSound] = useState(true);
  const [confirm, setConfirm] = useState<ActionKind | null>(null);
  const [help, setHelp] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);

  const counts = useMemo(
    () => ({
      open: incidents.filter((i) => !isFinal(i.status)).length,
      mine: incidents.filter((i) => i.assignee === operator && !isFinal(i.status)).length,
      all: incidents.length,
    }),
    [incidents, operator],
  );

  const queue = useMemo(() => {
    const q = query.trim().toLowerCase();
    return incidents
      .filter((i) => (scope === 'open' ? !isFinal(i.status) : scope === 'mine' ? i.assignee === operator : true))
      .filter((i) => sev === 'all' || i.severity === sev)
      .filter((i) => unit === 'all' || i.unitId === unit)
      .filter((i) => {
        if (!q) return true;
        const r = roomById(i.roomId);
        return [EVENT_LABEL[i.type], r.name, unitById(i.unitId).name, r.cameraCode, i.id].join(' ').toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const fa = isFinal(a.status) ? 1 : 0;
        const fb = isFinal(b.status) ? 1 : 0;
        return fa - fb || SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || a.detectedAt - b.detectedAt;
      });
  }, [incidents, scope, sev, unit, query, operator]);

  const selected = incidents.find((i) => i.id === selectedId) ?? queue[0] ?? null;

  useEffect(() => {
    if (selected && !selected.seen) markSeen(selected.id);
  }, [selected, markSeen]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const longestWait = incidents.filter((i) => i.status === 'open').reduce((m, i) => Math.max(m, (now - i.detectedAt) / 1000), 0);
  const stale = now - lastSync > 90_000;

  function run(action: ActionKind, note?: string) {
    if (!selected) return;
    const check = canApply(selected, action, operator);
    if (!check.ok) {
      setToast({ text: check.reason, tone: 'error' });
      return;
    }
    if (action === 'escalate' && !note) {
      setCalling(true);
      return;
    }
    if (IRREVERSIBLE.includes(action) && confirm !== action) {
      setConfirm(action);
      return;
    }
    const res = act(selected.id, action, note);
    setConfirm(null);
    setCalling(false);
    setToast(res.ok ? { text: `${ACTION_LABEL[action]} — registrado na linha do tempo.`, tone: 'ok' } : { text: res.error, tone: 'error' });
  }

  function move(delta: number) {
    if (!queue.length) return;
    const idx = Math.max(0, queue.findIndex((i) => i.id === selected?.id));
    const next = queue[Math.min(queue.length - 1, Math.max(0, idx + delta))];
    setSelectedId(next.id);
    document.getElementById(`qi-${next.id}`)?.focus();
  }

  useCentralShortcuts({
    enabled: !confirm && !help && !calling && !reassigning && !handing,
    onAction: (n) => run(ACTION_ORDER[n - 1]),
    onMove: move,
    onNote: () => noteRef.current?.focus(),
    onHelp: () => setHelp(true),
  });

  return (
    <div className="central">
      <header className="central__top">
        <h1 className="central__title">Central 24h</h1>
        <p className="central__status">
          <span className={'pulse' + (stale || !online ? ' pulse--warn' : '')} aria-hidden="true" />
          {!online ? 'Sem conexão' : stale ? 'Fila sem atualização' : 'Operando'} · {operator}, turno da noite
        </p>
        <dl className="central__figures">
          <div><dt>Abertos</dt><dd className="num">{counts.open}</dd></div>
          <div><dt>Maior espera</dt><dd className={'num' + (SLA !== null && longestWait > SLA ? ' is-late' : '')}>{fmtWait(longestWait)}</dd></div>
          <div><dt>Meta provisória</dt><dd className="num">{SLA === null ? 'Sem meta' : fmtWait(SLA)}</dd></div>
          <div><dt>Brasília</dt><dd className="num">{fmtClock(now)}</dd></div>
        </dl>
        <div className="central__tools">
          <button className="btn btn--quiet" onClick={() => setSound((s) => !s)} aria-pressed={!sound} title={sound ? 'Som ligado' : 'Som desligado'}>
            {sound ? <Bell size={18} aria-hidden="true" /> : <BellSlash size={18} aria-hidden="true" />}
            <span className="btn__label">{sound ? 'Som ligado' : 'Som desligado'}</span>
          </button>
          <button className="btn btn--quiet" onClick={() => setHanding(true)} title="Passar turno"><UserSwitch size={18} aria-hidden="true" /><span className="btn__label">Passar turno</span></button>
          <button className="btn btn--quiet" onClick={() => navigate('/tv')} title="Modo TV"><Television size={18} aria-hidden="true" /><span className="btn__label">Modo TV</span></button>
          <button className="btn btn--quiet" onClick={() => setHelp(true)} aria-label="Atalhos de teclado" title="Atalhos (?)">
            <Keyboard size={18} aria-hidden="true" />
          </button>
        </div>
      </header>

      {!online && (
        <p className="central__notice central__notice--bad" role="alert">
          <CloudSlash size={16} aria-hidden="true" />
          <span><strong>Sem conexão com a Central desde {fmtClock(offlineSince ?? now)}.</strong> Tentando reconectar. Alertas novos aparecem quando a conexão voltar; enquanto isso, siga o contato telefônico com as unidades.</span>
        </p>
      )}
      {online && showBackfill && (
        <p className="central__notice" role="status">
          <ArrowsClockwise size={16} aria-hidden="true" />
          Conexão restabelecida. {backfilled === 0 ? 'Nenhum alerta chegou durante a queda.' : `${backfilled} alerta${backfilled > 1 ? 's chegaram' : ' chegou'} durante a queda e já ${backfilled > 1 ? 'estão' : 'está'} na fila.`}
          <button className="link" onClick={() => setShowBackfill(false)}>Ok</button>
        </p>
      )}
      {!sound && (
        <p className="central__notice" role="status">
          <BellSlash size={16} aria-hidden="true" /> Som desligado. Novos alertas continuam aparecendo na fila.
          <button className="link" onClick={() => setSound(true)}>Ligar som</button>
        </p>
      )}

      <div className="central__grid">
        <section className="queue" aria-label="Fila de alertas">
          <div className="queue__head">
            <div className="tabs" role="group" aria-label="Escopo da fila">
              {(['open', 'mine', 'all'] as Scope[]).map((s) => (
                <button key={s} aria-pressed={scope === s} onClick={() => setScope(s)}>
                  {{ open: 'Abertos', mine: 'Meus', all: 'Todos' }[s]} <span className="count">{counts[s]}</span>
                </button>
              ))}
            </div>
            <div className="queue__filters">
              <label className="sr-only" htmlFor="f-sev">Severidade</label>
              <select id="f-sev" className="input" value={sev} onChange={(e) => setSev(e.target.value as Sev | 'all')}>
                <option value="all">Toda severidade</option>
                {(['critical', 'high', 'medium', 'low'] as Sev[]).map((s) => <option key={s} value={s}>{SEVERITY_LABEL[s]}</option>)}
              </select>
              <label className="sr-only" htmlFor="f-unit">Unidade</label>
              <select id="f-unit" className="input" value={unit} onChange={(e) => setUnit(e.target.value)}>
                <option value="all">Todas as unidades</option>
                {UNITS.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
              <label className="sr-only" htmlFor="f-q">Buscar</label>
              <input id="f-q" className="input queue__search" placeholder="Buscar ambiente, câmera ou ID" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
          </div>

          {queue.length === 0 ? (
            <div className="queue__empty">
              <p className="section-title">Nenhum alerta {scope === 'open' ? 'aberto' : 'neste filtro'}.</p>
              <p className="small">Novos eventos entram aqui automaticamente.</p>
            </div>
          ) : (
            <ul className="queue__list" role="listbox" aria-label="Alertas">
              {queue.map((i) => (
                <QueueRow key={i.id} inc={i} now={now} me={operator} selected={i.id === selected?.id} onSelect={() => setSelectedId(i.id)} />
              ))}
            </ul>
          )}
          <p className="queue__sync small">Atualizado às {fmtClock(lastSync)}</p>
        </section>

        <section className="case" aria-label="Alerta selecionado">
          {selected ? (
            <Case key={selected.id} inc={selected} now={now} me={operator} onRun={run} noteRef={noteRef} onReassign={supervises && !isFinal(selected.status) ? () => setReassigning(true) : undefined} />
          ) : (
            <div className="queue__empty"><p className="section-title">Selecione um alerta na fila.</p></div>
          )}
        </section>

        <aside className="context" aria-label="Contexto">
          {selected && <Context inc={selected} />}
          <div className="context__lab">
            <p className="small">
              {LIVE ? 'Alerta de teste: entra na fila marcado como teste, para treinar sem câmera.' : `Simulador ${simulationOn ? 'ligado: um evento sintético a cada 40–75 s.' : 'pausado.'}`}
            </p>
            <div className="context__lab-row">
              <label className="sr-only" htmlFor="sim-type">Tipo de evento simulado</label>
              <select id="sim-type" className="input input--sm" value={simType} onChange={(e) => setSimType(e.target.value as EventType)}>
                {(Object.keys(EVENT_LABEL) as EventType[]).map((t) => <option key={t} value={t} disabled={!LIVE && t === 'bed_edge' && !bedEdgeRooms.length}>{EVENT_LABEL[t]}</option>)}
              </select>
              <button className="link" onClick={() => injectEvent(simType)}>Gerar</button>
              {!LIVE && <button className="link" onClick={() => setSimulationOn(!simulationOn)}>{simulationOn ? 'Pausar' : 'Retomar'}</button>}
            </div>
            {!LIVE && <div className="context__lab-row">
              <button className="link" onClick={() => {
                if (online) { setOfflineSince(Date.now()); setOnline(false); setShowBackfill(false); }
                else { setOnline(true); setShowBackfill(true); }
              }}>{online ? 'Simular queda de conexão' : 'Reconectar'}</button>
            </div>}
          </div>
        </aside>
      </div>

      {confirm && selected && (
        <ConfirmDialog action={confirm} inc={selected} onCancel={() => setConfirm(null)} onConfirm={() => run(confirm)} />
      )}
      {help && <HelpDialog onClose={() => setHelp(false)} />}
      {calling && selected && (
        <CallDialog
          inc={selected} onClose={() => setCalling(false)}
          onAnswered={(note) => run('escalate', note)}
          onNoAnswer={(note) => {
            const res = act(selected.id, 'call', note);
            setCalling(false);
            setToast(res.ok ? { text: 'Tentativa sem resposta registrada. Tente de novo ou use outro contato.', tone: 'ok' } : { text: res.error, tone: 'error' });
          }}
        />
      )}
      {reassigning && selected && (
        <ReassignDialog inc={selected} onClose={() => setReassigning(false)} onSave={(to, reason) => {
          const res = act(selected.id, 'reassign', reason, to);
          if (!res.ok) return res.error;
          setReassigning(false);
          setToast({ text: `Alerta agora com ${to}.`, tone: 'ok' });
          return null;
        }} />
      )}
      {handing && (
        <HandoverDialog incidents={incidents} me={operator} last={handovers[0]} onClose={() => setHanding(false)} onSave={(to, note) => {
          const res = handover(to, note);
          if (!res.ok) return res.error;
          setHanding(false);
          setToast({ text: `Turno passado para ${to}. ${res.moved} alerta${res.moved === 1 ? '' : 's'} mudaram de responsável.`, tone: 'ok' });
          return null;
        }} />
      )}
      <div className="toast-region" aria-live="polite">
        {toast && <div className={`toast toast--${toast.tone}`}>{toast.text}</div>}
      </div>
    </div>
  );
}

function QueueRow({ inc, now, me, selected, onSelect }: { inc: Incident; now: number; me: string; selected: boolean; onSelect: () => void }) {
  const SLA = useSettings().settings.slaSeconds;
  const room = roomById(inc.roomId);
  const wait = (now - inc.detectedAt) / 1000;
  const late = inc.status === 'open' && SLA !== null && wait > SLA;
  const final = isFinal(inc.status);
  const who = inc.assignee ? (inc.assignee === me ? 'Com você' : inc.assignee) : 'Sem responsável';
  return (
    <li
      id={`qi-${inc.id}`}
      role="option"
      aria-selected={selected}
      tabIndex={selected ? 0 : -1}
      className={'qrow' + (final ? ' is-final' : '')}
      onClick={onSelect}
      onFocus={onSelect}
    >
      <span className="qrow__sev"><Severity level={inc.severity} hideLabel /></span>
      <span className="qrow__main">
        <span className="qrow__title">
          {EVENT_LABEL[inc.type]}
          {!inc.seen && <span className="qrow__new">novo</span>}
        </span>
        <span className="qrow__meta">{unitById(inc.unitId).name} · {room.name}</span>
      </span>
      <span className="qrow__side">
        <span className={'qrow__wait num' + (late ? ' is-late' : '')}>{final ? fmtTime(inc.detectedAt) : fmtWait(wait)}</span>
        <span className="qrow__who">{final ? STATUS_LABEL[inc.status] : who}</span>
      </span>
    </li>
  );
}

function Case({ inc, now, me, onRun, noteRef, onReassign }: {
  onReassign?: () => void;
  inc: Incident; now: number; me: string;
  onRun: (a: ActionKind, note?: string) => void;
  noteRef: React.RefObject<HTMLTextAreaElement | null>;
}) {
  const room = roomById(inc.roomId);
  const [note, setNote] = useState('');
  const technical = TECHNICAL_EVENTS.includes(inc.type);
  const user = useUser();
  const [view, setView] = useState<'frame' | 'replay'>('frame');
  // Alerta real ainda não traz os pontos do corpo: sem dado, sem replay.
  const replay = inc.simulated && hasReplay(inc.type) ? inc.type : null;
  const steps = nextSteps(inc, me);
  const validation = inc.status === 'open' || inc.status === 'assigned' ? 'Pendente' : inc.status === 'false_alarm' ? 'Descartado' : 'Confirmado';
  const key = (a: ActionKind) => ACTION_ORDER.indexOf(a as (typeof ACTION_ORDER)[number]) + 1;
  return (
    <div className="case__inner">
      <div className="case__kicker">
        <Severity level={inc.severity} />
        <span className="case__dot" aria-hidden="true">·</span>
        <span>{STATUS_LABEL[inc.status]}{inc.assignee ? ` · ${inc.assignee === me ? 'com você' : inc.assignee}` : ''}</span>
        <span className="id case__id">{shortId(inc.id)}</span>
      </div>
      <h2 className="case__title">{EVENT_LABEL[inc.type]}</h2>
      <p className="case__hint">{EVENT_HINT[inc.type]}</p>
      <p className="case__where">
        {room.name}, {unitById(inc.unitId).name} — detectado às {fmtTime(inc.detectedAt)}, há {fmtWait((now - inc.detectedAt) / 1000)}
      </p>

      {replay && (
        <div className="seg seg--sm case__views" role="group" aria-label="Evidência">
          <button type="button" aria-pressed={view === 'frame'} onClick={() => setView('frame')}>Momento do alerta</button>
          <button type="button" aria-pressed={view === 'replay'} onClick={() => setView('replay')}>Replay com boneco</button>
        </div>
      )}
      <figure className="case__media">
        {replay && view === 'replay'
          ? <Replay event={replay} kind={room.kind} code={room.cameraCode} label={room.name} detectedAt={inc.detectedAt} now={now} />
          : technical
          ? <CameraView code={room.cameraCode} kind={room.kind} state={inc.type === 'gateway_offline' || inc.type === 'service_degraded' ? 'nosignal' : 'frozen'} at={inc.detectedAt} size="lg" label={room.name} note={TECH_NOTE[inc.type]} />
          : <CameraView code={room.cameraCode} kind={room.kind} at={inc.detectedAt} event={inc.type as SceneEvent} score={inc.score ?? undefined} size="lg" label={room.name} />}
        <figcaption>
          <span>{replay && view === 'replay' ? 'Só os pontos do corpo, 15 s antes e depois. Movimento simulado, sem vídeo e sem rosto' : inc.simulated ? 'Quadro do momento da detecção. Imagem simulada, sem pessoas reais' : 'Ilustração do tipo de evento. O agente da unidade não envia imagens nesta demonstração'}</span>
          <span className="id">{room.cameraCode} · {fmtClock(inc.detectedAt)}</span>
        </figcaption>
      </figure>

      <dl className="case__facts">
        <div><dt>Origem</dt><dd>{inc.model}</dd></div>
        <div><dt>Score</dt><dd className="num">{inc.score === null ? '—' : fmtScore(inc.score)}</dd></div>
        <div><dt>Validação humana</dt><dd>{validation}</dd></div>
      </dl>

      <div className="case__actions" role="toolbar" aria-label="Ações do alerta">
        {steps.primary && (
          <button className={`btn btn--lg ${steps.primary === 'confirm' ? 'btn--danger' : 'btn--primary'}`} onClick={() => onRun(steps.primary!)}>
            {ACTION_LABEL[steps.primary]}
            <kbd className="kbd-on-dark">{key(steps.primary)}</kbd>
          </button>
        )}
        {steps.secondary.map((a) => (
          <button key={a} className="btn btn--lg btn--secondary" onClick={() => onRun(a)}>
            {ACTION_LABEL[a]} <kbd>{key(a)}</kbd>
          </button>
        ))}
        {!steps.primary && !isFinal(inc.status) && inc.assignee !== me && (
          <p className="case__locked">Em atendimento por {inc.assignee}. Você pode acompanhar e registrar notas.</p>
        )}
        {isFinal(inc.status) && <p className="case__locked">Encerrado como {STATUS_LABEL[inc.status].toLowerCase()}.</p>}
        {needsReview(inc) && canView(user, 'cadastro') && <Link to="/quedas" className="link">Revisão da queda</Link>}
        {onReassign && inc.assignee && <button type="button" className="btn btn--quiet case__reassign" onClick={onReassign}><UserSwitch size={16} aria-hidden="true" />Trocar responsável</button>}
      </div>

      {!isFinal(inc.status) && (
        <form
          className="case__note"
          onSubmit={(e) => {
            e.preventDefault();
            if (!note.trim()) return;
            onRun('note', note);
            setNote('');
          }}
        >
          <label htmlFor="note" className="eyebrow">Nota do operador <kbd>N</kbd></label>
          <div className="case__note-row">
            <textarea id="note" ref={noteRef} className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="O que foi verificado e com quem falou" />
            <button className="btn btn--secondary" disabled={!note.trim()}>Registrar</button>
          </div>
        </form>
      )}
    </div>
  );
}

function Context({ inc }: { inc: Incident }) {
  const room = roomById(inc.roomId);
  const unit = unitById(inc.unitId);
  return (
    <>
      <p className="context__human"><ShieldCheck size={16} weight="fill" aria-hidden="true" /> Validação humana obrigatória antes de acionar a unidade.</p>
      <section className="context__block">
        <h3 className="eyebrow">Local</h3>
        <dl className="kv">
          <div><dt>Unidade</dt><dd>{unit.name}</dd></div>
          <div><dt>Ambiente</dt><dd>{room.name}</dd></div>
          <div><dt>Câmera</dt><dd className="id">{room.cameraCode}</dd></div>
        </dl>
      </section>
      <section className="context__block">
        <h3 className="eyebrow">Residentes autorizados do ambiente</h3>
        {room.authorizedResidents.length ? (
          <ul className="context__list">{room.authorizedResidents.map((r) => <li key={r}>{r}</li>)}</ul>
        ) : (
          <p className="muted">Área comum, sem residente vinculado.</p>
        )}
        <p className="small">O evento pertence ao ambiente até alguém confirmar quem está envolvido.</p>
      </section>
      <section className="context__block">
        <h3 className="eyebrow">Contato da unidade</h3>
        <a className="context__phone" href={`tel:${room.unitPhone.replace(/\D/g, '')}`}>
          <Phone size={16} aria-hidden="true" /> Enfermagem <span className="num">{room.unitPhone}</span>
        </a>
      </section>
      <section className="context__block">
        <h3 className="eyebrow">Linha do tempo</h3>
        <ol className="tl">
          {inc.timeline.map((t, i) => (
            <li key={i} className={`tl__item tl__item--${t.kind}`}>
              <time className="num">{fmtTime(t.at)}</time>
              <div>
                <strong>{t.text}</strong>
                <span>{t.note ? `“${t.note}”` : t.actor}</span>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    const prev = document.activeElement as HTMLElement | null;
    if (typeof d.showModal === 'function') d.showModal();
    else d.setAttribute('open', '');
    return () => {
      if (typeof d.close === 'function') d.close();
      prev?.focus();
    };
  }, []);
  return (
    <dialog ref={ref} className="modal" aria-labelledby="modal-title" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <h2 id="modal-title" className="title">{title}</h2>
      {children}
    </dialog>
  );
}

function ConfirmDialog({ action, inc, onCancel, onConfirm }: { action: ActionKind; inc: Incident; onCancel: () => void; onConfirm: () => void }) {
  const text = action === 'false_alarm'
    ? 'O alerta será encerrado como falso alerta. A decisão fica na auditoria e não pode ser desfeita.'
    : 'O incidente será encerrado como resolvido. Se ainda não registrou uma nota, registre antes.';
  return (
    <Modal title={`${ACTION_LABEL[action]}?`} onClose={onCancel}>
      <p className="muted">{EVENT_LABEL[inc.type]}, {roomById(inc.roomId).name}. {text}</p>
      <div className="modal__actions">
        <button className="btn btn--secondary" onClick={onCancel} autoFocus>Cancelar</button>
        <button className="btn btn--primary" onClick={onConfirm}>{ACTION_LABEL[action]}</button>
      </div>
    </Modal>
  );
}

function HelpDialog({ onClose }: { onClose: () => void }) {
  const rows: [string, string][] = [
    ['1', 'Assumir'], ['2', 'Confirmar evento'], ['3', 'Falso alerta'], ['4', 'Acionar unidade'], ['5', 'Resolver'], ['6', 'Equipe chegou'],
    ['J  ↓', 'Próximo alerta'], ['K  ↑', 'Alerta anterior'], ['N', 'Escrever nota'], ['?', 'Esta ajuda'], ['Esc', 'Fechar'],
  ];
  return (
    <Modal title="Atalhos de teclado" onClose={onClose}>
      <table className="shortcuts"><tbody>{rows.map(([k, v]) => <tr key={k}><td><kbd>{k}</kbd></td><td>{v}</td></tr>)}</tbody></table>
      <p className="small">Os atalhos ficam desligados enquanto você digita.</p>
      <div className="modal__actions"><button className="btn btn--primary" onClick={onClose} autoFocus>Fechar</button></div>
    </Modal>
  );
}
