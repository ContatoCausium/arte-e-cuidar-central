import { ArrowSquareOut, SignOut, Warning } from '../../components/icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Severity, State } from '../../components/Badges';
import { CameraView, type SceneEvent } from '../../components/CameraView';
import { EVENT_LABEL, SEVERITY_RANK, STATUS_LABEL, TECHNICAL_EVENTS } from '../../domain/catalog';
import { isFinal } from '../../domain/incidentMachine';
import { roomById, unitById, UNITS } from '../../domain/seed';
import type { Incident } from '../../domain/types';
import { fmtClock, fmtWait } from '../../lib/format';
import { useDevices } from '../../state/devices';
import { useIncidents } from '../../state/incidents';
import { useSettings } from '../../state/settings';
import { DeviceFeed } from '../cameras/DeviceFeed';
import { useRegistry } from '../../state/registry';

const LOUD = new Set(['critical', 'high']);

/**
 * Modo TV: tela de parede da Central. Só mostra; as ações continuam na Central,
 * com operador identificado (PRD §6.2). Um alerta crítico ou alto sem responsável
 * ocupa a tela inteira até alguém assumir ou até ser adiado aqui.
 */
export function TvPage() {
  const navigate = useNavigate();
  const { incidents, now, online, injectEvent } = useIncidents();
  const { devices } = useDevices();
  const reg = useRegistry();
  const SLA = useSettings().settings.slaSeconds;
  const [snoozed, setSnoozed] = useState<Record<string, number>>({});
  const [unit, setUnit] = useState('all');
  const mainRef = useRef<HTMLDivElement>(null);

  const open = useMemo(() => incidents.filter((i) => !isFinal(i.status)), [incidents]);
  const byRoom = useMemo(() => {
    const m = new Map<string, Incident>();
    for (const i of open) {
      const cur = m.get(i.roomId);
      if (!cur || SEVERITY_RANK[i.severity] < SEVERITY_RANK[cur.severity]) m.set(i.roomId, i);
    }
    return m;
  }, [open]);
  const alert = useMemo(
    () => open
      .filter((i) => i.status === 'open' && LOUD.has(i.severity) && !TECHNICAL_EVENTS.includes(i.type) && !(snoozed[i.id] > now))
      .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || a.detectedAt - b.detectedAt)[0] ?? null,
    [open, snoozed, now],
  );
  const cams = devices.filter((d) => d.kind === 'CAMERA' && (unit === 'all' || d.unitId === unit));
  const waitingSla = open.filter((i) => i.status === 'open' && SLA !== null && (now - i.detectedAt) / 1000 > SLA).length;
  const unassigned = open.filter((i) => i.status === 'open').length;

  useEffect(() => { mainRef.current?.focus(); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !alert) navigate('/central'); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [alert, navigate]);

  const enterFullscreen = () => { document.documentElement.requestFullscreen?.().catch(() => undefined); };

  return (
    <div className="tv" ref={mainRef} tabIndex={-1}>
      <header className="tv__head">
        <div className="tv__brand">
          <span className="tv__title">Central 24h</span>
          <span className="tv__sub">Modo TV · imagens simuladas</span>
        </div>
        <dl className="tv__figures">
          <div><dt>Abertos</dt><dd className="num">{open.length}</dd></div>
          <div><dt>Sem responsável</dt><dd className="num">{unassigned}</dd></div>
          <div className={waitingSla ? "is-bad" : undefined}><dt>Acima da meta provisória</dt><dd className="num">{SLA === null ? "Sem meta" : waitingSla}</dd></div>
          <div><dt>Câmeras</dt><dd className="num">{cams.filter((d) => d.health === 'online').length}<small>/{cams.length} com imagem</small></dd></div>
        </dl>
        <div className="tv__right">
          {!online && <State tone="bad">Sem conexão</State>}
          <span className="tv__clock num" aria-label="Hora atual">{fmtClock(now)}</span>
          <select className="input input--sm" aria-label="Unidade" value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option value="all">Todas as unidades</option>
            {UNITS.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <button type="button" className="btn btn--quiet btn--sm" onClick={enterFullscreen}>Tela cheia</button>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => navigate('/central')}><SignOut size={16} aria-hidden="true" />Sair</button>
        </div>
      </header>

      <ul className="tv__grid" aria-label="Câmeras">
        {cams.map((d) => {
          const inc = d.envId ? byRoom.get(d.envId) : undefined;
          const env = reg.envs.find((e) => e.id === d.envId);
          return (
            <li key={d.id} className={`tv__tile${inc ? ` tv__tile--${inc.severity}` : ''}`}>
              <DeviceFeed d={d} now={now} size="sm" />
              <div className="tv__meta">
                <span><strong>{env?.name ?? d.code}</strong><span className="small"> · {unitById(d.unitId).name}</span></span>
                {inc
                  ? <span className="tv__inc"><Severity level={inc.severity} /><span className="small">{EVENT_LABEL[inc.type]} · {STATUS_LABEL[inc.status]} · <span className="num">{fmtWait((now - inc.detectedAt) / 1000)}</span></span></span>
                  : <span className="small muted">Sem evento aberto</span>}
              </div>
            </li>
          );
        })}
      </ul>

      <footer className="tv__foot small">
        <span>Esta tela só mostra. Assumir, confirmar e acionar a unidade são feitos na Central, com o operador identificado.</span>
        <button type="button" className="link small" onClick={() => injectEvent('fall')}>Laboratório: simular possível queda</button>
      </footer>

      {alert && <TvAlert inc={alert} now={now} sla={SLA} onOpen={() => navigate('/central', { state: { open: alert.id } })} onSnooze={() => setSnoozed((s) => ({ ...s, [alert.id]: now + 60000 }))} />}
    </div>
  );
}

function TvAlert({ inc, now, sla, onOpen, onSnooze }: { inc: Incident; now: number; sla: number | null; onOpen: () => void; onSnooze: () => void }) {
  const room = roomById(inc.roomId);
  const wait = (now - inc.detectedAt) / 1000;
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => { btn.current?.focus(); }, [inc.id]);
  return (
    <div className={`tv-alert tv-alert--${inc.severity}`} role="alertdialog" aria-modal="true" aria-labelledby="tv-alert-title" aria-describedby="tv-alert-desc">
      <div className="tv-alert__band"><Warning size={22} weight="fill" aria-hidden="true" /><Severity level={inc.severity} /><span>Sem responsável</span><span className="tv-alert__lab">Laboratório · evento simulado</span></div>
      <div className="tv-alert__body">
        <CameraView code={room.cameraCode} kind={room.kind} at={inc.detectedAt} event={inc.type as SceneEvent} score={inc.score ?? undefined} size="lg" label={room.name} />
        <div className="tv-alert__text">
          <h1 id="tv-alert-title" className="tv-alert__title">{EVENT_LABEL[inc.type]}</h1>
          <p id="tv-alert-desc" className="tv-alert__place">{room.name}<span> · {unitById(room.unitId).name}</span></p>
          <dl className="tv-alert__facts">
            <div><dt>Aguardando</dt><dd className={`num${sla !== null && wait > sla ? ' t-bad' : ''}`}>{fmtWait(wait)}</dd></div>
            <div><dt>Detectado às</dt><dd className="num">{fmtClock(inc.detectedAt)}</dd></div>
            <div><dt>Telefone da unidade</dt><dd className="num">{room.unitPhone}</dd></div>
          </dl>
          <p className="small tv-alert__note">Imagem simulada. Confira a imagem na Central antes de confirmar.</p>
          <div className="tv-alert__actions">
            <button ref={btn} type="button" className="btn btn--primary btn--lg" onClick={onOpen}><ArrowSquareOut size={18} aria-hidden="true" />Abrir na Central</button>
            <button type="button" className="btn btn--quiet" onClick={onSnooze}>Voltar ao mosaico por 1 min</button>
          </div>
        </div>
      </div>
    </div>
  );
}
