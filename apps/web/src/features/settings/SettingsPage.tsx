import { ArrowRight, LockSimple } from '../../components/icons';
import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { Drawer, Field } from '../../components/Drawer';
import { State } from '../../components/Badges';
import { canEdit, canSeeUnit, canView } from '../../domain/access';
import { SettingsError, fmtRounds, fmtSla, type Flag, type SettingsAction } from '../../domain/settings';
import { fmtDate, fmtTime } from '../../lib/format';
import { LIVE } from '../../lib/supabase';
import { useUser } from '../../state/auth';
import { useRegistry } from '../../state/registry';
import { useSettings } from '../../state/settings';
import { useToast } from '../registry/useToast';

type Editing =
  | { kind: 'sla' }
  | { kind: 'inactivity' }
  | { kind: 'rounds'; unitId: string; unitName: string }
  | { kind: 'bed_edge'; roomId: string; roomName: string; on: boolean }
  | { kind: 'flag'; flag: Flag };

const ROUND_STATUS = { sem_parametro: 'Sem parâmetro', provisorio: 'Provisório', aprovado: 'Aprovado' } as const;
const RET_STATUS = { a_definir: 'A definir', proposta: 'Proposta', aprovada: 'Aprovada' } as const;

export function SettingsPage() {
  const user = useUser();
  const reg = useRegistry();
  const { settings: s } = useSettings();
  const { toast, show } = useToast();
  const [editing, setEditing] = useState<Editing | null>(null);
  const editable = canEdit(user, 'config');
  const units = reg.units.filter((u) => u.status === 'ativo' && canSeeUnit(user, u.id));
  const rooms = reg.envs.filter((e) => e.kind === 'quarto' && e.status === 'ativo' && units.some((u) => u.id === e.unitId));
  const last = (key: string) => [...s.history].reverse().find((h) => h.key === key);

  return (
    <div className="page settings">
      <header className="page__head">
        <div>
          <h1 className="display">Configurações</h1>
          <p className="page__sub">Parâmetros da rede. Nenhum número aqui é meta validada: cada valor mostra quem definiu, desde quando vale e por quê.</p>
        </div>
      </header>

      <div className="settings__layout">
        <nav className="settings__toc" aria-label="Seções">
          <a href="#cfg-operacao">Operação</a>
          <a href="#cfg-rondas">Rondas</a>
          <a href="#cfg-ia">Detecção</a>
          <a href="#cfg-levantar">Aviso ao levantar</a>
          <a href="#cfg-funcoes">Funcionalidades</a>
          <a href="#cfg-retencao">Retenção</a>
          <a href="#cfg-protocolo">Protocolo</a>
          <a href="#cfg-historico">Histórico</a>
        </nav>

        <div className="settings__body">
          <section id="cfg-operacao" className="sset" aria-labelledby="cfg-operacao-t">
            <h2 id="cfg-operacao-t" className="sset__title">Operação da Central</h2>
            <dl className="params">
              <Param
                label="Meta de reconhecimento" hint="Tempo entre o alerta chegar e alguém assumir. Pinta a espera em atraso na Central."
                value={fmtSla(s.slaSeconds)} status={s.slaSeconds === null ? 'Sem meta' : s.slaStatus === 'aprovado' ? 'Aprovado' : 'Provisório'}
                meta={last('sla')} onEdit={editable ? () => setEditing({ kind: 'sla' }) : undefined}
              />
              <Param
                label="Bloqueio por inatividade" hint="Na Central, a tela bloqueia mas o alerta continua tocando para o posto. Valor de exemplo do PRD."
                value={`${s.inactivityMin} min`} status="Provisório" meta={last('inactivity')} onEdit={editable ? () => setEditing({ kind: 'inactivity' }) : undefined}
              />
            </dl>
          </section>

          <section id="cfg-rondas" className="sset" aria-labelledby="cfg-rondas-t">
            <h2 id="cfg-rondas-t" className="sset__title">Rondas noturnas</h2>
            <p className="small sset__lead">Janela fixa de 23:00 a 06:00. Sem parâmetro, a tela de rondas mostra conformidade N/D em vez de inventar uma regra.</p>
            <dl className="params">
              {units.map((u) => {
                const p = s.rounds[u.id] ?? { expected: null, maxGapMin: null, status: 'sem_parametro' as const };
                return (
                  <Param key={u.id} label={u.name} value={fmtRounds(p)} status={ROUND_STATUS[p.status]} muted={p.status === 'sem_parametro'}
                    meta={last(`rounds:${u.id}`)} onEdit={editable ? () => setEditing({ kind: 'rounds', unitId: u.id, unitName: u.name }) : undefined} />
                );
              })}
            </dl>
          </section>

          <section id="cfg-ia" className="sset" aria-labelledby="cfg-ia-t">
            <h2 id="cfg-ia-t" className="sset__title">Detecção por IA</h2>
            <p className="small sset__lead">Limiares de score, janelas e silêncio ficam nas políticas versionadas, com teste sintético e aprovação por outra pessoa.</p>
            {canView(user, 'deteccoes')
              ? <Link to="/deteccoes" className="sset__link">Abrir políticas de detecção<ArrowRight size={15} aria-hidden="true" /></Link>
              : <p className="small muted">Seu acesso não inclui Detecções.</p>}
          </section>

          <section id="cfg-levantar" className="sset" aria-labelledby="cfg-levantar-t">
            <h2 id="cfg-levantar-t" className="sset__title">Aviso de quem está se levantando</h2>
            <p className="small sset__lead">Avisa quando alguém senta na beira da cama, antes de ficar em pé. Ligue só nos quartos em que a equipe consegue chegar a tempo: alerta demais cansa e deixa de ser visto. Hoje é simulado; falta testar com atores no quarto com câmera.</p>
            <ul className="flags">
              {rooms.map((r) => {
                const on = s.bedEdgeRooms.includes(r.id);
                const name = `${r.name}, ${units.find((u) => u.id === r.unitId)?.name}`;
                return (
                  <li key={r.id} className="flags__item">
                    <div>
                      <p className="flags__label">{r.name}</p>
                      <p className="small muted">{units.find((u) => u.id === r.unitId)?.name}{last(`bed_edge:${r.id}`) ? ` · ${last(`bed_edge:${r.id}`)!.actor}, ${fmtDate(last(`bed_edge:${r.id}`)!.at)}` : ''}</p>
                    </div>
                    <button type="button" role="switch" aria-checked={on} aria-label={`Aviso ao levantar: ${name}`} className="switch" disabled={!editable || LIVE}
                      onClick={() => setEditing({ kind: 'bed_edge', roomId: r.id, roomName: name, on: !on })}><span /></button>
                  </li>
                );
              })}
            </ul>
            {LIVE && <p className="small muted">Neste ambiente, o aviso é ligado por câmera no arquivo do agente da unidade.</p>}
          </section>

          <section id="cfg-funcoes" className="sset" aria-labelledby="cfg-funcoes-t">
            <h2 id="cfg-funcoes-t" className="sset__title">Funcionalidades</h2>
            <ul className="flags">
              {s.flags.map((f) => (
                <li key={f.id} className="flags__item">
                  <div>
                    <p className="flags__label">{f.label}</p>
                    <p className="small muted">{f.hint}</p>
                    {f.locked && <p className="small flags__lock"><LockSimple size={13} aria-hidden="true" />{f.locked}</p>}
                  </div>
                  <button
                    type="button" role="switch" aria-checked={f.on} aria-label={f.label} className="switch"
                    disabled={!editable || (!!f.locked && !f.on)} onClick={() => setEditing({ kind: 'flag', flag: f })}
                  ><span /></button>
                </li>
              ))}
            </ul>
          </section>

          <section id="cfg-retencao" className="sset" aria-labelledby="cfg-retencao-t">
            <h2 id="cfg-retencao-t" className="sset__title">Retenção de dados</h2>
            <p className="small sset__lead">Prazos dependem de aprovação jurídica e de privacidade. Enquanto não houver, nada é apagado automaticamente no laboratório.</p>
            <dl className="params">
              {s.retention.map((r) => (
                <div key={r.id} className="param">
                  <dt className="param__label">{r.label}<span className="small muted block">{r.note}</span></dt>
                  <dd className="param__value num">{r.days === null ? <span className="muted">—</span> : `${r.days} dias`}</dd>
                  <dd className="param__status"><State tone={r.status === 'aprovada' ? 'ok' : r.status === 'proposta' ? 'warn' : 'unknown'}>{RET_STATUS[r.status]}</State></dd>
                  <dd className="param__meta" />
                  <dd className="param__act" />
                </div>
              ))}
            </dl>
          </section>

          <section id="cfg-protocolo" className="sset" aria-labelledby="cfg-protocolo-t">
            <h2 id="cfg-protocolo-t" className="sset__title">Protocolo de atendimento</h2>
            <div className="callout">
              <span>
                <strong>Protocolo {s.protocol.version}, rascunho.</strong> Aguarda aprovação da {s.protocol.owner.toLowerCase()}. Até lá, a Central orienta apenas a acionar a equipe presencial da unidade.
                A Central nunca diagnostica e não chama ambulância.
              </span>
            </div>
          </section>

          <section id="cfg-historico" className="sset" aria-labelledby="cfg-historico-t">
            <h2 id="cfg-historico-t" className="sset__title">Histórico de mudanças</h2>
            <ol className="changes">
              {[...s.history].reverse().map((h, i) => (
                <li key={i}>
                  <span className="changes__when num">{fmtDate(h.at)}<span className="block">{fmtTime(h.at)}</span></span>
                  <span>
                    <strong>{h.label}</strong>: <span className="muted">{h.from}</span> → {h.to}
                    <span className="small block">{h.actor} · {h.reason}{h.validFrom > h.at + 60_000 ? ` · vale a partir de ${fmtDate(h.validFrom)}` : ''}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>

      {editing && <EditDrawer editing={editing} onClose={() => setEditing(null)} onSaved={(m) => { setEditing(null); show(m); }} />}
      {toast}
    </div>
  );
}

function Param({ label, hint, value, status, meta, muted, onEdit }: {
  label: string; hint?: string; value: string; status: string; muted?: boolean;
  meta?: { actor: string; at: number; validFrom: number }; onEdit?: () => void;
}) {
  return (
    <div className="param">
      <dt className="param__label">{label}{hint && <span className="small muted block">{hint}</span>}</dt>
      <dd className={'param__value num' + (muted ? ' muted' : '')}>{value}</dd>
      <dd className="param__status"><State tone={status === 'Aprovado' ? 'ok' : status === 'Provisório' ? 'warn' : 'unknown'}>{status}</State></dd>
      <dd className="param__meta small muted">{meta ? <>{meta.actor}<span className="block">desde {fmtDate(Math.max(meta.validFrom, meta.at))}</span></> : 'Valor inicial'}</dd>
      <dd className="param__act">{onEdit && <button type="button" className="btn btn--quiet btn--sm" onClick={onEdit}>Alterar<span className="sr-only"> {label}</span></button>}</dd>
    </div>
  );
}

function EditDrawer({ editing, onClose, onSaved }: { editing: Editing; onClose: () => void; onSaved: (m: string) => void }) {
  const user = useUser();
  const { settings: s, run } = useSettings();
  const id = useId();
  const today = new Date().toISOString().slice(0, 10);
  const r = editing.kind === 'rounds' ? s.rounds[editing.unitId] : null;
  const [a, setA] = useState(() => editing.kind === 'sla' ? (s.slaSeconds === null ? '' : String(s.slaSeconds / 60).replace('.', ','))
    : editing.kind === 'inactivity' ? String(s.inactivityMin) : editing.kind === 'rounds' ? String(r?.expected ?? '') : '');
  const [b, setB] = useState(() => editing.kind === 'rounds' && r?.maxGapMin ? String(r.maxGapMin) : '');
  const [from, setFrom] = useState(today);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<SettingsError | null>(null);
  const e = (f: string) => err?.field === f ? err.message : undefined;
  const flag = editing.kind === 'flag' ? editing.flag : null;
  const title = editing.kind === 'sla' ? 'Meta de reconhecimento' : editing.kind === 'inactivity' ? 'Bloqueio por inatividade' : editing.kind === 'rounds' ? `Rondas · ${editing.unitName}` : editing.kind === 'bed_edge' ? `${editing.on ? 'Ligar' : 'Desligar'}: ${editing.roomName}` : `${flag!.on ? 'Desligar' : 'Ligar'}: ${flag!.label}`;
  const num = (v: string) => v.trim() === '' ? null : Number(v.replace(',', '.'));

  const save = () => {
    const validFrom = Math.max(Date.now(), new Date(from + 'T00:00:00').getTime());
    let action: SettingsAction;
    if (editing.kind === 'sla') { const m = num(a); action = { type: 'sla', seconds: m === null ? null : Math.round(m * 60), reason, validFrom }; }
    else if (editing.kind === 'inactivity') action = { type: 'inactivity', minutes: Number(a), reason, validFrom };
    else if (editing.kind === 'rounds') action = { type: 'rounds', unitId: editing.unitId, unitName: editing.unitName, expected: num(a), maxGapMin: num(b), reason, validFrom };
    else if (editing.kind === 'bed_edge') action = { type: 'bed_edge', roomId: editing.roomId, roomName: editing.roomName, on: editing.on, reason };
    else action = { type: 'flag', id: flag!.id, on: !flag!.on, reason };
    try {
      run(action, user.name);
      onSaved(`${title.replace(/^(Ligar|Desligar): /, '')}: alteração registrada${validFrom > Date.now() + 60_000 ? ` para valer em ${fmtDate(validFrom)}` : ''}.`);
    } catch (x) {
      if (x instanceof SettingsError) setErr(x); else throw x;
    }
  };

  return (
    <Drawer title={title} kicker="Configurações" onClose={onClose} footer={<><span className="spacer" /><button type="button" className="btn btn--quiet" onClick={onClose}>Cancelar</button><button type="button" className="btn btn--primary" onClick={save}>Registrar alteração</button></>}>
      <div className="form">
        {editing.kind === 'sla' && (
          <Field id={`${id}-a`} label="Minutos até alguém assumir" hint="Deixe vazio para ficar sem meta. Ex.: 3 ou 2,5." error={e('value')}>
            {(p) => <input {...p} className="input input--short" inputMode="decimal" value={a} onChange={(ev) => setA(ev.target.value)} />}
          </Field>
        )}
        {editing.kind === 'inactivity' && (
          <Field id={`${id}-a`} label="Minutos sem uso até bloquear" hint="De 5 a 120." error={e('value')}>
            {(p) => <input {...p} className="input input--short" inputMode="numeric" value={a} onChange={(ev) => setA(ev.target.value)} />}
          </Field>
        )}
        {editing.kind === 'rounds' && (
          <>
            <Field id={`${id}-a`} label="Passagens esperadas por noite" hint="Deixe os dois vazios para ficar sem parâmetro." error={e('expected')}>
              {(p) => <input {...p} className="input input--short" inputMode="numeric" value={a} onChange={(ev) => setA(ev.target.value)} />}
            </Field>
            <Field id={`${id}-b`} label="Maior intervalo aceito, em minutos" error={e('maxGap')}>
              {(p) => <input {...p} className="input input--short" inputMode="numeric" value={b} onChange={(ev) => setB(ev.target.value)} />}
            </Field>
          </>
        )}
        {flag && <p className="muted">{flag.hint}</p>}
        {editing.kind === 'bed_edge' && <p className="muted">{editing.on ? 'A Central passa a receber um alerta quando alguém sentar na beira da cama neste quarto.' : 'Sentar na beira da cama deixa de gerar alerta neste quarto. Queda e saída do leito continuam.'}</p>}
        {editing.kind !== 'flag' && editing.kind !== 'bed_edge' && (
          <Field id={`${id}-f`} label="Vale a partir de" hint="Mudanças futuras ficam no histórico com a data em que passam a valer.">
            {(p) => <input {...p} type="date" className="input input--short" min={today} value={from} onChange={(ev) => setFrom(ev.target.value)} />}
          </Field>
        )}
        <Field id={`${id}-r`} label="Motivo" hint="Vai para o histórico e para a auditoria." error={e('reason') ?? e('flag') ?? (editing.kind === 'bed_edge' ? e('value') : undefined)}>
          {(p) => <textarea {...p} className="input" rows={3} value={reason} onChange={(ev) => setReason(ev.target.value)} />}
        </Field>
        <p className="small muted">Continua marcado como provisório até a aprovação formal.</p>
      </div>
    </Drawer>
  );
}
