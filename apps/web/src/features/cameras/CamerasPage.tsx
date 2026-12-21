import { DownloadSimple, Plus, Wrench } from '../../components/icons';
import { rtspPath } from '../../domain/rtsp';
import { downloadText } from '../../lib/download';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { canEdit, canSeeUnit } from '../../domain/access';
import { HEALTH_LABEL, KIND_LABEL, SOURCE_LABEL, type Health } from '../../domain/devices';
import { fmtAgo, fmtTime } from '../../lib/format';
import { useUser } from '../../state/auth';
import { useDevices } from '../../state/devices';
import { useIncidents } from '../../state/incidents';
import { useRegistry } from '../../state/registry';
import { useToast } from '../registry/useToast';
import { DeviceDrawer } from './DeviceDrawer';
import { DeviceForm } from './DeviceForm';
import { DeviceFeed } from './DeviceFeed';
import { EdgeAgentDialog } from './EdgeAgentDialog';
import { LIVE } from '../../lib/supabase';
import { HealthState, HourStrip } from './health';

type Filter = 'all' | Health | 'maintenance';

export function CamerasPage() {
  const user = useUser();
  const reg = useRegistry();
  const { devices } = useDevices();
  const { now } = useIncidents();
  const { toast, show } = useToast();
  const [kind, setKind] = useState<'cameras' | 'infra'>('cameras');
  const [unit, setUnit] = useState('all');
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [agent, setAgent] = useState(false);
  const [view, setView] = useState<'mosaic' | 'list'>('mosaic');
  /** Arquivo para o notebook da unidade: endereços sem senha; a senha é pedida lá, pelo nome da credencial. */
  const exportEdge = () => {
    const real = devices.filter((d) => d.kind === 'CAMERA' && d.conn && canSeeUnit(user, d.unitId));
    if (!real.length) { show('Nenhuma câmera com conexão cadastrada ainda. Cadastre uma em “Nova câmera”.', 'error'); return; }
    const cameras = real.map((d) => ({
      code: d.code, unit: d.unitId, environment: reg.envs.find((e) => e.id === d.envId)?.name ?? null,
      host: d.conn!.host, port: d.conn!.rtspPort, path: rtspPath({ ...d.conn!, channel: d.channel ?? 1 }),
      credential: d.conn!.credentialRef, fps: d.fpsTarget, zones: d.zones ?? null,
    }));
    downloadText('cameras.json', JSON.stringify({ version: 1, generated_at: new Date().toISOString(), cameras }, null, 2));
    show(`Arquivo com ${cameras.length} câmera${cameras.length > 1 ? 's' : ''} baixado. Copie para a pasta do edge no notebook.`);
  };

  const visible = devices.filter((d) => canSeeUnit(user, d.unitId) && (unit === 'all' || d.unitId === unit));
  const cams = visible.filter((d) => d.kind === 'CAMERA');
  const infra = visible.filter((d) => d.kind !== 'CAMERA');
  const count = (h: Health) => cams.filter((d) => d.health === h).length;
  const inMaint = cams.filter((d) => d.maintenance && d.maintenance.until > now).length;

  const rows = useMemo(() => {
    const base = kind === 'cameras' ? cams : infra;
    const f = base.filter((d) => filter === 'all' || (filter === 'maintenance' ? d.maintenance && d.maintenance.until > now : d.health === filter));
    const rank: Record<Health, number> = { offline: 0, unstable: 1, unknown: 2, online: 3 };
    return f.sort((a, b) => rank[a.health] - rank[b.health] || a.code.localeCompare(b.code));
  }, [kind, cams, infra, filter, now]);

  const units = reg.units.filter((u) => canSeeUnit(user, u.id));
  const env = (id: string | null) => reg.envs.find((e) => e.id === id);
  const unitName = (id: string) => reg.units.find((u) => u.id === id)?.name ?? id;
  const selected = devices.find((d) => d.id === open);

  return (
    <div className="page">
      <header className="page__head">
        <div>
          <h1 className="display">Câmeras</h1>
          <p className="page__sub">Estado calculado pelos sinais do edge: último quadro e heartbeat. Cadastro sozinho não conta como imagem.</p>
        </div>
        <div className="page__filters">
          <label className="sr-only" htmlFor="c-unit">Unidade</label>
          <select id="c-unit" className="input" value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option value="all">Todas as unidades</option>
            {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <Link to="/teste-imagem" className="btn btn--quiet">Testar imagem</Link>
          {LIVE && canEdit(user, 'cameras') && <button className="btn btn--quiet" onClick={() => setAgent(true)}>Agente da unidade</button>}
          {canEdit(user, 'cameras') && <button className="btn btn--secondary" onClick={exportEdge}><DownloadSimple size={16} aria-hidden="true" />Configuração do edge</button>}
          {canEdit(user, 'cameras') && <button className="btn btn--primary" onClick={() => setCreating(true)}><Plus size={16} weight="bold" aria-hidden="true" />Nova câmera</button>}
        </div>
      </header>

      <div className="figures">
        <Fig label="Com imagem" value={count('online')} of={cams.length} active={filter === 'online'} onClick={() => setFilter(filter === 'online' ? 'all' : 'online')} />
        <Fig label="Instáveis" value={count('unstable')} tone="warn" active={filter === 'unstable'} onClick={() => setFilter(filter === 'unstable' ? 'all' : 'unstable')} />
        <Fig label="Sem imagem" value={count('offline')} tone="bad" active={filter === 'offline'} onClick={() => setFilter(filter === 'offline' ? 'all' : 'offline')} />
        <Fig label="Sem dados" value={count('unknown')} note="Sem sinal medido; não é falha confirmada" active={filter === 'unknown'} onClick={() => setFilter(filter === 'unknown' ? 'all' : 'unknown')} />
        <Fig label="Em manutenção" value={inMaint} note="Não esconde o estado real" active={filter === 'maintenance'} onClick={() => setFilter(filter === 'maintenance' ? 'all' : 'maintenance')} />
      </div>

      <section aria-label="Dispositivos">
        <div className="tabs" role="group" aria-label="Tipo">
          <button aria-pressed={kind === 'cameras'} onClick={() => setKind('cameras')}>Câmeras <span className="count">{cams.length}</span></button>
          <button aria-pressed={kind === 'infra'} onClick={() => setKind('infra')}>Gravadores e edge <span className="count">{infra.length}</span></button>
        </div>
        <div className="toolbar toolbar--after-tabs">
          <p className="small">
            {filter === 'all' ? 'Problemas primeiro.' : <>Filtrando: {filter === 'maintenance' ? 'em manutenção' : HEALTH_LABEL[filter as Health].toLowerCase()}. <button className="link" onClick={() => setFilter('all')}>Ver todas</button></>}
          </p>
          <p className="small">Últimas 24 h: <span className="legend-inline"><i className="is-online" />com imagem <i className="is-unstable" />instável <i className="is-offline" />sem imagem <i className="is-none" />sem dado</span></p>
        </div>
        {kind === 'cameras' && (
          <div className="toolbar toolbar--sub">
            <div className="seg seg--sm" role="group" aria-label="Exibição">
              <button type="button" aria-pressed={view === 'mosaic'} onClick={() => setView('mosaic')}>Mosaico</button>
              <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}>Lista</button>
            </div>
            <p className="small">Imagens simuladas. Nenhuma câmera real conectada.</p>
          </div>
        )}
        {rows.length === 0 ? (
          <div className="empty"><p className="section-title">Nada neste filtro</p></div>
        ) : kind === 'cameras' && view === 'mosaic' ? (
          <div className="mosaic">
            {rows.map((d) => (
              <button key={d.id} type="button" className="tile" onClick={() => setOpen(d.id)} aria-label={`${d.code}, ${env(d.envId)?.name}, ${HEALTH_LABEL[d.health]}`}>
                <DeviceFeed d={d} now={now} size="sm" />
                <span className="tile__meta">
                  <span><span className="tile__name">{env(d.envId)?.name}</span><span className="small block">{unitName(d.unitId)} · <span className="id">{d.code}</span></span></span>
                  <span className="tile__state">
                    <HealthState d={d} now={now} />
                    {d.maintenance && d.maintenance.until > now && <span className="maint"><Wrench size={13} aria-hidden="true" />Manutenção</span>}
                  </span>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table table--rows">
              <thead>
                <tr>
                  <th scope="col">{kind === 'cameras' ? 'Câmera' : 'Dispositivo'}</th>
                  <th scope="col">{kind === 'cameras' ? 'Ambiente' : 'Unidade'}</th>
                  <th scope="col">Estado</th>
                  <th scope="col">{kind === 'cameras' ? 'Último quadro' : 'Último heartbeat'}</th>
                  {kind === 'cameras' && <th scope="col" className="r">FPS</th>}
                  <th scope="col">Últimas 24 h</th>
                  <th scope="col">{kind === 'cameras' ? 'Origem' : 'Modelo'}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((d) => (
                  <tr key={d.id} onClick={() => setOpen(d.id)}>
                    <th scope="row">
                      <button className="rowlink rowlink--mono" onClick={(e) => { e.stopPropagation(); setOpen(d.id); }}>{d.code}</button>
                      {d.kind !== 'CAMERA' && <span className="small block">{KIND_LABEL[d.kind]}</span>}
                    </th>
                    <td>{kind === 'cameras' ? <>{env(d.envId)?.name}<span className="small block">{unitName(d.unitId)}</span></> : unitName(d.unitId)}</td>
                    <td>
                      <HealthState d={d} now={now} />
                      {d.maintenance && d.maintenance.until > now && <span className="maint"><Wrench size={13} aria-hidden="true" />Manutenção até {fmtTime(d.maintenance.until)}</span>}
                    </td>
                    <td className="num">{(kind === 'cameras' ? d.lastFrameAt : d.lastHeartbeatAt) ? fmtAgo((kind === 'cameras' ? d.lastFrameAt : d.lastHeartbeatAt)!, now) : <span className="muted">Nunca</span>}</td>
                    {kind === 'cameras' && <td className="r">{d.fps === null ? <span className="muted">—</span> : <span className={d.fps < d.fpsTarget * 0.6 ? 'warn-text' : undefined}>{d.fps.toLocaleString('pt-BR')}</span>}</td>}
                    <td><HourStrip d={d} /></td>
                    <td className="muted">{kind === 'cameras' ? (d.source === 'RECORDER_CHANNEL' ? `${devices.find((x) => x.id === d.recorderId)?.code ?? 'Gravador'} · canal ${d.channel}` : d.source ? SOURCE_LABEL[d.source] : '—') : d.model}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="footnote">Câmera com imagem não significa ambiente seguro. Credenciais de stream ficam guardadas no edge e nunca aparecem nesta tela.</p>
      </section>

      {selected && <DeviceDrawer device={selected} onClose={() => setOpen(null)} onSaved={show} />}
      {creating && <DeviceForm onClose={() => setCreating(false)} onSaved={(m, id) => { setCreating(false); show(m); setOpen(id); }} />}
      {agent && <EdgeAgentDialog units={units} onClose={() => setAgent(false)} />}
      {toast}
    </div>
  );
}

function Fig({ label, value, of, note, tone, active, onClick }: { label: string; value: number; of?: number; note?: string; tone?: 'warn' | 'bad'; active: boolean; onClick: () => void }) {
  return (
    <button type="button" className={'figure figure--btn' + (tone && value ? ` figure--${tone}` : '')} aria-pressed={active} onClick={onClick}>
      <span className="figure__label">{label}</span>
      <span className="figure__value">{value}{of !== undefined && <small>de {of}</small>}</span>
      {note && <span className="figure__note">{note}</span>}
    </button>
  );
}
