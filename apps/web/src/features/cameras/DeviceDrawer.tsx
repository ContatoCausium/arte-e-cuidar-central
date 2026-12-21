import { rtspPreview } from '../../domain/rtsp';
import { CameraSlash, LockSimple, Wrench } from '../../components/icons';
import { useId, useState } from 'react';
import { Drawer, Field } from '../../components/Drawer';
import { canEdit } from '../../domain/access';
import { HEALTH_LABEL, KIND_LABEL, SOURCE_LABEL, availability, openEpisode, type Device } from '../../domain/devices';
import { currentPlacement } from '../../domain/registry';
import { fmtAgo, fmtDate, fmtDateTime, fmtDuration, fmtTime } from '../../lib/format';
import { useUser } from '../../state/auth';
import { useDevices } from '../../state/devices';
import { useIncidents } from '../../state/incidents';
import { useRegistry } from '../../state/registry';
import { DeviceFeed } from './DeviceFeed';
import { ZoneEditor } from './ZoneEditor';
import type { SceneKind } from '../../components/CameraView';
import { HealthState, HourStrip } from './health';

const HOUR = 3_600_000;

export function DeviceDrawer({ device: d, onClose, onSaved }: { device: Device; onClose: () => void; onSaved: (m: string) => void }) {
  const user = useUser();
  const reg = useRegistry();
  const { devices, setMaintenance, log, setZones } = useDevices();
  const { now, injectEvent } = useIncidents();
  const [planning, setPlanning] = useState(false);
  const env = reg.envs.find((e) => e.id === d.envId);
  const unit = reg.units.find((u) => u.id === d.unitId);
  const people = reg.residents.filter((r) => r.status === 'ativo' && currentPlacement(r)?.envId === d.envId);
  const ep = openEpisode(d);
  const a = availability(d);
  const editable = canEdit(user, 'cameras');
  const recorder = devices.find((x) => x.id === d.recorderId);
  const attached = d.kind !== 'CAMERA' ? devices.filter((x) => x.recorderId === d.id) : [];
  const maintOn = d.maintenance && d.maintenance.until > now;

  return (
    <Drawer
      title={d.code} kicker={`${KIND_LABEL[d.kind]} · ${unit?.name}`} onClose={onClose}
      footer={editable ? (
        <>
          {d.kind === 'CAMERA' && (
            <button type="button" className="btn btn--secondary" onClick={() => {
              injectEvent('camera_unstable');
              log(d.id, 'Teste simulado: alerta técnico enviado à Central', user.name);
              onSaved('Alerta técnico simulado enviado para a Central 24h.');
            }}>Teste simulado</button>
          )}
          <span className="spacer" />
          {maintOn
            ? <button type="button" className="btn btn--secondary" onClick={() => { setMaintenance(d.id, null, user.name); onSaved('Manutenção encerrada.'); }}>Encerrar manutenção</button>
            : <button type="button" className="btn btn--primary" onClick={() => setPlanning(true)}><Wrench size={16} aria-hidden="true" />Programar manutenção</button>}
        </>
      ) : <p className="small">Somente leitura para o seu perfil.</p>}
    >
      <div className="dev-head">
        <HealthState d={d} now={now} />
        {maintOn && <span className="maint"><Wrench size={13} aria-hidden="true" />Manutenção até {fmtTime(d.maintenance!.until)} · {d.maintenance!.owner}</span>}
      </div>

      {d.kind === 'CAMERA' && <DeviceFeed d={d} now={now} size="lg" label={`${env?.name ?? ''} · ${unit?.name ?? ''}`} />}

      {d.kind === 'CAMERA' && (d.health === 'offline' || d.health === 'unknown') && (
        <div className="callout callout--warn">
          <CameraSlash size={18} aria-hidden="true" />
          <span>
            <strong>Cobertura visual indisponível neste ambiente</strong>{ep ? ` desde ${fmtTime(ep.start)}` : ''}.
            {' '}{env?.name} · {people.length ? `${people.length} residente${people.length > 1 ? 's' : ''} vinculado${people.length > 1 ? 's' : ''}` : 'nenhum residente vinculado'}. Siga a rotina presencial da unidade.
          </span>
        </div>
      )}

      {planning && <MaintenanceForm onCancel={() => setPlanning(false)} onSave={(m) => { setMaintenance(d.id, m, user.name); setPlanning(false); onSaved('Manutenção programada.'); }} />}

      <section className="dsec" aria-label="Últimas 24 horas">
        <div className="dsec__row">
          <h3 className="section-title">Últimas 24 horas</h3>
          <span className="small">{a === null ? 'Disponibilidade N/D' : `${Math.round(a * 100)}% das horas medidas com imagem`}</span>
        </div>
        <HourStrip d={d} large />
        <div className="hours__axis small" aria-hidden="true"><span>{fmtTime(now - 24 * HOUR)}</span><span>{fmtTime(now - 12 * HOUR)}</span><span>agora</span></div>
      </section>

      {d.kind === 'CAMERA' && (
        <dl className="facts facts--3">
          <div><dt>Último quadro</dt><dd>{d.lastFrameAt ? fmtAgo(d.lastFrameAt, now) : 'Nunca'}</dd></div>
          <div><dt>FPS</dt><dd className="num">{d.fps === null ? '—' : `${d.fps.toLocaleString('pt-BR')} de ${d.fpsTarget}`}</dd></div>
          <div><dt>Quadros perdidos</dt><dd className="num">{d.droppedPct === null ? '—' : `${d.droppedPct.toLocaleString('pt-BR')}%`}</dd></div>
          <div><dt>Taxa</dt><dd className="num">{d.bitrateKbps === null ? '—' : `${(d.bitrateKbps / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} Mbps`}</dd></div>
          <div><dt>Heartbeat</dt><dd>{d.lastHeartbeatAt ? fmtAgo(d.lastHeartbeatAt, now) : 'Nunca'}</dd></div>
          <div><dt>Ambiente</dt><dd>{env?.name ?? '—'}</dd></div>
        </dl>
      )}

      {d.kind === 'CAMERA' && env && env.kind !== 'banheiro' && (
        <section className="dsec" aria-labelledby="zn-t">
          <h3 id="zn-t" className="section-title">Zonas da imagem</h3>
          <ZoneEditor key={d.id} d={d} kind={env.kind as SceneKind} editable={editable} onSave={(z) => { setZones(d.id, z, user.name); onSaved('Zonas salvas. As próximas detecções já usam as áreas novas.'); }} />
        </section>
      )}

      <section className="dsec" aria-labelledby="ep-t">
        <h3 id="ep-t" className="section-title">Episódios</h3>
        {d.episodes.length === 0 ? <p className="small">Nenhuma indisponibilidade registrada no período.</p> : (
          <ol className="periods">
            {[...d.episodes].sort((x, y) => y.start - x.start).map((e, i) => (
              <li key={i} className={e.end === null ? 'is-current' : undefined}>
                <span className="periods__where">{HEALTH_LABEL[e.state]}{e.end === null ? ', em curso' : ''}</span>
                <span className="periods__when num">{fmtDateTime(e.start)} · {fmtDuration((e.end ?? now) - e.start)}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {attached.length > 0 && (
        <section className="dsec" aria-labelledby="ch-t">
          <h3 id="ch-t" className="section-title">Canais</h3>
          <ol className="periods">
            {attached.sort((x, y) => (x.channel ?? 0) - (y.channel ?? 0)).map((c) => (
              <li key={c.id}><span className="periods__where">Canal {c.channel} · <span className="id">{c.code}</span></span><span className="periods__when">{HEALTH_LABEL[c.health]}</span></li>
            ))}
          </ol>
        </section>
      )}

      <section className="dsec" aria-labelledby="cfg-t">
        <h3 id="cfg-t" className="section-title">Configuração</h3>
        <dl className="kv kv--rows">
          <div><dt>Fabricante e modelo</dt><dd>{d.vendor} · {d.model}</dd></div>
          <div><dt>Firmware</dt><dd>{d.firmware}</dd></div>
          {d.kind === 'CAMERA' && <div><dt>Origem</dt><dd>{d.source ? SOURCE_LABEL[d.source] : '—'}{recorder ? ` · ${recorder.code}, canal ${d.channel}` : ''}</dd></div>}
          {d.kind === 'CAMERA' && <div><dt>Vídeo</dt><dd>{d.codec} · {d.resolution} · {d.fpsTarget} fps</dd></div>}
          <div><dt>Instalação</dt><dd>{d.installedAt ? fmtDate(d.installedAt) : 'Não informada'}</dd></div>
          {d.conn && <div><dt>Endereço do vídeo</dt><dd><code className="rtsp__url">{rtspPreview({ ...d.conn, channel: d.channel ?? 1 })}</code></dd></div>}
          {d.conn && <div><dt>Credencial no edge</dt><dd className="id">{d.conn.credentialRef}</dd></div>}
          <div><dt>Usuário e senha</dt><dd className="locked"><LockSimple size={14} weight="fill" aria-hidden="true" />Só no notebook da unidade</dd></div>
        </dl>
      </section>

      <section className="dsec" aria-labelledby="dh-t">
        <h3 id="dh-t" className="section-title">Histórico</h3>
        <ol className="log">
          {[...d.history].reverse().map((h, i) => <li key={i}><span>{h.text}</span><span className="small">{h.actor} · {fmtDateTime(h.at)}</span></li>)}
        </ol>
      </section>
    </Drawer>
  );
}

function MaintenanceForm({ onCancel, onSave }: { onCancel: () => void; onSave: (m: { from: number; until: number; owner: string; reason: string }) => void }) {
  const f = useId();
  const [hours, setHours] = useState(2);
  const [owner, setOwner] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  return (
    <form className="subform" noValidate onSubmit={(e) => {
      e.preventDefault();
      const errs: Record<string, string> = {};
      if (!owner.trim()) errs.owner = 'Informe quem é o responsável.';
      if (!reason.trim()) errs.reason = 'Informe o motivo.';
      setErrors(errs);
      if (Object.keys(errs).length) return;
      const now = Date.now();
      onSave({ from: now, until: now + hours * HOUR, owner: owner.trim(), reason: reason.trim() });
    }}>
      <p className="section-title">Programar manutenção</p>
      <p className="small">A janela aparece para a equipe. Se a câmera ficar sem imagem, o estado real continua visível.</p>
      <div className="form__row">
        <Field id={`${f}-h`} label="Duração">
          {(a) => <select {...a} className="input" value={hours} onChange={(e) => setHours(Number(e.target.value))}>{[1, 2, 4, 8, 24].map((h) => <option key={h} value={h}>{h} h</option>)}</select>}
        </Field>
        <Field id={`${f}-o`} label="Responsável" error={errors.owner}>
          {(a) => <input {...a} className="input" value={owner} onChange={(e) => setOwner(e.target.value)} />}
        </Field>
      </div>
      <Field id={`${f}-r`} label="Motivo" error={errors.reason}>
        {(a) => <input {...a} className="input" value={reason} onChange={(e) => setReason(e.target.value)} />}
      </Field>
      <div className="subform__actions">
        <button type="button" className="btn btn--quiet" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="btn btn--primary btn--sm">Programar</button>
      </div>
    </form>
  );
}
