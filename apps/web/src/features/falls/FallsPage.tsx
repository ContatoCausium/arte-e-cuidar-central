import { DownloadSimple, Plus } from '../../components/icons';
import { useId, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { State } from '../../components/Badges';
import { Drawer, Field } from '../../components/Drawer';
import { canEditRegistry, canSeeUnit } from '../../domain/access';
import { EVENT_LABEL } from '../../domain/catalog';
import { FallError, INJURY_LABEL, REPEAT_DAYS, missing, notificationDue, pendingReviews, repeatsOf, type FallCommand, type FallReview } from '../../domain/falls';
import type { Incident } from '../../domain/types';
import { fromLocalInput, toLocalInput } from '../../lib/datetime';
import { downloadCsv } from '../../lib/download';
import { fmtAgo, fmtDate, fmtDateTime, fmtTime } from '../../lib/format';
import { LIVE } from '../../lib/supabase';
import { useUser } from '../../state/auth';
import { useFalls } from '../../state/falls';
import { useIncidents } from '../../state/incidents';
import { useRegistry } from '../../state/registry';
import { useToast } from '../registry/useToast';
import { FallDrawer } from './FallDrawer';

const STATUS: Record<FallReview['status'], { label: string; tone: 'ok' | 'warn' | 'unknown' }> = {
  em_revisao: { label: 'Em revisão', tone: 'warn' }, concluida: { label: 'Concluída', tone: 'ok' }, descartada: { label: 'Não foi queda', tone: 'unknown' },
};

export function FallsPage() {
  const user = useUser();
  const reg = useRegistry();
  const { incidents, now } = useIncidents();
  const { falls: every, run } = useFalls();
  const { toast, show } = useToast();
  const location = useLocation();
  const [unit, setUnit] = useState('all');
  const [openId, setOpenId] = useState<string | null>(() => (location.state as { fall?: string } | null)?.fall ?? null);
  const [adding, setAdding] = useState(false);

  // No ambiente real a revisão ainda não tem onde ser guardada: mostra a pendência e não finge salvar.
  const can = (unitId: string) => !LIVE && canEditRegistry(user, unitId);
  const units = reg.units.filter((u) => canSeeUnit(user, u.id));
  const inScope = (unitId: string) => canSeeUnit(user, unitId) && (unit === 'all' || unit === unitId);
  const all = every.filter((f) => canSeeUnit(user, f.unitId));
  const falls = all.filter((f) => inScope(f.unitId)).sort((a, b) => b.occurredAt - a.occurredAt);
  const pending = pendingReviews(incidents.filter((i) => inScope(i.unitId)), every);
  const envName = (id: string) => reg.envs.find((e) => e.id === id)?.name ?? 'Ambiente não identificado';
  const unitName = (id: string) => reg.units.find((u) => u.id === id)?.name ?? 'Unidade';
  const actions = falls.filter((f) => f.status !== 'descartada').flatMap((f) => f.actions.filter((a) => !a.doneAt).map((a) => ({ fall: f, action: a }))).sort((a, b) => a.action.due - b.action.due);
  const late = actions.filter((x) => x.action.due < now).length;
  const due = falls.filter(notificationDue);
  const repeated = new Set(falls.filter((f) => f.status !== 'descartada' && now - f.occurredAt <= REPEAT_DAYS * 864e5 && repeatsOf(f, all).environment.length).map((f) => f.envId));
  const reviewing = falls.filter((f) => f.status === 'em_revisao').length;
  const selected = all.find((f) => f.id === openId);

  const exec = (c: FallCommand) => run(c, user.name);
  const start = (c: Omit<Extract<FallCommand, { type: 'start' }>, 'type'>) => {
    const next = exec({ type: 'start', ...c });
    setOpenId(next[next.length - 1].id);
  };
  const startFrom = (i: Incident) => {
    try { start({ incidentId: i.id, unitId: i.unitId, envId: i.roomId, occurredAt: i.detectedAt, simulated: i.simulated }); }
    catch (x) { if (x instanceof FallError) show(x.message, 'error'); else throw x; }
  };
  const exportCsv = () => {
    downloadCsv(`quedas-${new Date(now).toISOString().slice(0, 10)}.csv`,
      ['registro', 'quando', 'unidade', 'ambiente', 'situacao', 'lesao', 'notificada_em', 'contribuiu', 'no_ambiente', 'acoes', 'acoes_em_aberto', 'simulado'],
      falls.map((f) => [f.id, fmtDateTime(f.occurredAt), unitName(f.unitId), envName(f.envId), STATUS[f.status].label, INJURY_LABEL[f.injury], f.notification ? fmtDateTime(f.notification.at) : '',
        f.causes.join(', '), f.environment.join(', '), f.actions.map((a) => a.text).join(' | '), f.actions.filter((a) => !a.doneAt).length, f.simulated ? 'sim' : 'nao']));
    show('Lista de quedas baixada, sem nome de residente.');
  };

  return (
    <div className="page">
      <header className="page__head">
        <div>
          <h1 className="display">Quedas e revisões</h1>
          <p className="page__sub">Depois de cada queda, a equipe da casa registra o que viu e combina o que muda.</p>
        </div>
        <div className="page__filters">
          <label className="sr-only" htmlFor="q-unit">Unidade</label>
          <select id="q-unit" className="input" value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option value="all">Todas as unidades</option>
            {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <button type="button" className="btn btn--secondary" disabled={!falls.length} onClick={exportCsv}><DownloadSimple size={16} aria-hidden="true" />Baixar CSV</button>
          {units.some((u) => can(u.id)) && <button type="button" className="btn btn--primary" onClick={() => setAdding(true)}><Plus size={16} weight="bold" aria-hidden="true" />Registrar queda</button>}
        </div>
      </header>

      {LIVE && <p className="callout">As quedas confirmadas na Central aparecem aqui, mas a revisão ainda não é guardada no banco deste ambiente. Por isso o registro está desligado.</p>}

      <dl className="figures figures--4">
        <Fig label="Esperando revisão" value={pending.length} note={reviewing ? `${reviewing} já em revisão` : 'Nenhuma em revisão'} tone={pending.length ? 'warn' : undefined} />
        <Fig label="Lesão sem notificação" value={due.length} note="A casa notifica a vigilância" tone={due.length ? 'bad' : undefined} />
        <Fig label="Ações em aberto" value={actions.length} note={late ? `${late} fora do prazo` : 'Todas no prazo'} tone={late ? 'warn' : undefined} />
        <Fig label="Ambientes com repetição" value={repeated.size} note={`Últimos ${REPEAT_DAYS} dias, janela provisória`} />
      </dl>

      {pending.length > 0 && (
        <section aria-labelledby="q-pend">
          <div className="block__head"><h2 id="q-pend" className="section-title">Esperando revisão</h2><p>Alertas confirmados na Central ou levados à unidade</p></div>
          <ul className="rows">
            {pending.map((i) => (
              <li key={i.id}>
                <span><strong>{EVENT_LABEL[i.type]} em {envName(i.roomId)}</strong><span className="small block">{unitName(i.unitId)} · {fmtTime(i.detectedAt)}, {fmtAgo(i.detectedAt, now)}</span></span>
                {can(i.unitId) && <button type="button" className="btn btn--secondary btn--sm" onClick={() => startFrom(i)}>Abrir revisão<span className="sr-only"> de {envName(i.roomId)}</span></button>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {actions.length > 0 && (
        <section aria-labelledby="q-act">
          <div className="block__head"><h2 id="q-act" className="section-title">Ações combinadas, em aberto</h2><p>Prazo mais próximo primeiro</p></div>
          <ul className="rows">
            {actions.map(({ fall, action }) => (
              <li key={action.id}>
                <span><strong>{action.text}</strong><span className="small block">{action.owner} · {unitName(fall.unitId)}, {envName(fall.envId)}</span></span>
                <span className="rows__end">
                  <span className={action.due < now ? 'warn-text num' : 'small num'}>{action.due < now ? 'Venceu em ' : 'Até '}{fmtDate(action.due)}</span>
                  {can(fall.unitId) && <button type="button" className="btn btn--secondary btn--sm" onClick={() => { exec({ type: 'action.done', id: fall.id, actionId: action.id }); show('Ação marcada como feita.'); }}>Feita<span className="sr-only">: {action.text}</span></button>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="q-all">
        <div className="block__head"><h2 id="q-all" className="section-title">Todas as quedas registradas</h2><p>{falls.length} no filtro</p></div>
        {falls.length === 0 ? <div className="empty"><p className="section-title">Nenhuma queda registrada</p><p className="small">Isso não quer dizer que nenhuma aconteceu.</p></div> : (
          <div className="table-wrap">
            <table className="table table--rows">
              <thead><tr><th scope="col">Quando</th><th scope="col">Ambiente</th><th scope="col">Lesão</th><th scope="col">O que pode ter contribuído</th><th scope="col">Repetição</th><th scope="col">Revisão</th></tr></thead>
              <tbody>
                {falls.map((f) => {
                  const rep = repeatsOf(f, all).environment.length;
                  const need = f.status === 'em_revisao' ? missing(f).length : 0;
                  return (
                    <tr key={f.id} onClick={() => setOpenId(f.id)} className={f.status === 'descartada' ? 'is-muted' : undefined}>
                      <th scope="row" className="nowrap"><button type="button" className="rowlink num" onClick={(e) => { e.stopPropagation(); setOpenId(f.id); }}>{fmtDate(f.occurredAt)}</button><span className="small block num">{fmtTime(f.occurredAt)} · <span className="id id--inline">{f.id}</span></span></th>
                      <td>{envName(f.envId)}<span className="small block">{unitName(f.unitId)}</span></td>
                      <td className="nowrap">{INJURY_LABEL[f.injury]}{f.injury === 'com_lesao' && <span className={'block small' + (f.notification ? '' : ' warn-text')}>{f.notification ? 'Notificada' : 'Falta notificar'}</span>}</td>
                      <td>{f.causes.join(', ') || <span className="muted">Sem dados</span>}</td>
                      <td className="nowrap">{rep ? `${rep + 1}ª no ambiente` : <span className="muted">—</span>}</td>
                      <td><State tone={STATUS[f.status].tone}>{STATUS[f.status].label}</State>{need > 0 && <span className="small block">{need} {need === 1 ? 'item falta' : 'itens faltam'}</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="footnote">Aqui entram as quedas que a Central viu e as que a casa registrou. Banheiros não têm câmera: sem o registro da equipe, a queda não aparece.</p>
      </section>

      {selected && <FallDrawer key={selected.id} fall={selected} all={all} editable={can(selected.unitId)} run={exec} onClose={() => setOpenId(null)} onMsg={show} />}
      {adding && <NewFall unitIds={units.filter((u) => can(u.id)).map((u) => u.id)} onClose={() => setAdding(false)} onSave={(c) => { start(c); setAdding(false); }} />}
      {toast}
    </div>
  );
}

function Fig({ label, value, note, tone }: { label: string; value: number; note: string; tone?: 'warn' | 'bad' }) {
  return (
    <div className={'figure' + (tone ? ` figure--${tone}` : '')}>
      <dt className="figure__label">{label}</dt>
      <dd className="figure__value">{value}</dd>
      <dd className="figure__note">{note}</dd>
    </div>
  );
}

/** Queda que a câmera não viu: banheiro, pátio ou câmera sem imagem. */
function NewFall({ unitIds, onClose, onSave }: { unitIds: string[]; onClose: () => void; onSave: (c: { incidentId: null; unitId: string; envId: string; occurredAt: number; simulated: boolean }) => void }) {
  const reg = useRegistry();
  const id = useId();
  const [unitId, setUnitId] = useState(unitIds[0]);
  const [envId, setEnvId] = useState('');
  const [when, setWhen] = useState(() => toLocalInput(Date.now()));
  const [err, setErr] = useState<FallError | null>(null);
  const envs = reg.envs.filter((e) => e.unitId === unitId && e.status === 'ativo');
  const save = () => {
    try { onSave({ incidentId: null, unitId, envId, occurredAt: fromLocalInput(when), simulated: !LIVE }); }
    catch (x) { if (x instanceof FallError) setErr(x); else throw x; }
  };
  return (
    <Drawer title="Registrar queda" kicker="Sem alerta de câmera" onClose={onClose}
      footer={<><span className="spacer" /><button type="button" className="btn btn--quiet" onClick={onClose}>Cancelar</button><button type="button" className="btn btn--primary" onClick={save}>Registrar e revisar</button></>}>
      <div className="form">
        <Field id={`${id}-u`} label="Unidade">
          {(p) => <select {...p} className="input" value={unitId} onChange={(e) => { setUnitId(e.target.value); setEnvId(''); }}>{unitIds.map((u) => <option key={u} value={u}>{reg.units.find((x) => x.id === u)?.name}</option>)}</select>}
        </Field>
        <Field id={`${id}-e`} label="Ambiente" error={err?.field === 'env' ? err.message : undefined}>
          {(p) => <select {...p} className="input" value={envId} onChange={(e) => setEnvId(e.target.value)}><option value="">Escolha</option>{envs.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}
        </Field>
        <Field id={`${id}-w`} label="Quando aconteceu" hint="Se ninguém viu, use a hora em que a pessoa foi encontrada." error={err?.field === 'when' ? err.message : undefined}>
          {(p) => <input {...p} type="datetime-local" className="input" value={when} max={toLocalInput(Date.now())} onChange={(e) => setWhen(e.target.value)} />}
        </Field>
      </div>
    </Drawer>
  );
}
