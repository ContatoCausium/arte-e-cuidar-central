import { Check, Copy, WarningOctagon } from '../../components/icons';
import { useId, useState } from 'react';
import { Drawer, Field, ReasonDialog } from '../../components/Drawer';
import {
  CAUSES, ENVIRONMENT, FallError, INJURY_LABEL, REPEAT_DAYS, missing, repeatsOf,
  type FallCommand, type FallReview, type Injury,
} from '../../domain/falls';
import { endOfDay, fromLocalInput, toLocalInput } from '../../lib/datetime';
import { fmtDate, fmtDateTime } from '../../lib/format';
import { useRegistry } from '../../state/registry';

export type RunFall = (c: FallCommand) => void;

/** Texto pronto para colar no canal da vigilância. Só fatos registrados por pessoas. */
function summary(f: FallReview, unit: string, env: string) {
  return [
    'Queda com lesão em instituição de longa permanência',
    f.simulated ? '(REGISTRO SIMULADO, SEM VALOR LEGAL)' : '',
    `Unidade: ${unit}`, `Ambiente: ${env}`, `Quando: ${fmtDateTime(f.occurredAt)}`,
    `Residente: ${f.resident || 'não identificado no sistema'}`, `Lesão informada por: ${f.injuryBy}`,
    `O que pode ter contribuído: ${f.causes.join(', ') || 'em revisão'}`,
    `Ações combinadas: ${f.actions.map((a) => a.text).join('; ') || 'em revisão'}`,
    `Registro interno: ${f.id}`,
  ].filter(Boolean).join('\n');
}

export function FallDrawer({ fall: f, all, editable, run, onClose, onMsg }: {
  fall: FallReview; all: FallReview[]; editable: boolean; run: RunFall; onClose: () => void; onMsg: (m: string, tone?: 'ok' | 'error') => void;
}) {
  const reg = useRegistry();
  const id = useId();
  const open = f.status === 'em_revisao';
  const edit = editable && open;
  const unit = reg.units.find((u) => u.id === f.unitId)?.name ?? f.unitId;
  const env = reg.envs.find((e) => e.id === f.envId)?.name ?? f.envId;
  const residents = reg.residents.filter((r) => r.unitId === f.unitId && r.status === 'ativo');
  const here = residents.filter((r) => r.placements.some((p) => p.to === null && p.envId === f.envId));
  const others = residents.filter((r) => !here.includes(r));

  const [resident, setResident] = useState(f.resident);
  const [causes, setCauses] = useState(f.causes);
  const [environment, setEnvironment] = useState(f.environment);
  const [note, setNote] = useState(f.note);
  const [injury, setInjury] = useState<Injury>(f.injury);
  const [injuryBy, setInjuryBy] = useState(f.injuryBy);
  const [notifiedAt, setNotifiedAt] = useState(() => toLocalInput(Date.now()));
  const [protocol, setProtocol] = useState('');
  const [text, setText] = useState('');
  const [owner, setOwner] = useState('');
  const [due, setDue] = useState('');
  const [discarding, setDiscarding] = useState(false);
  const [err, setErr] = useState<FallError | null>(null);
  const e = (field: string) => (err?.field === field ? err.message : undefined);

  const attempt = (msg: string, ...cmds: FallCommand[]) => {
    try {
      cmds.forEach(run);
      setErr(null);
      onMsg(msg);
      return true;
    } catch (x) {
      if (!(x instanceof FallError)) throw x;
      setErr(x);
      return false;
    }
  };
  const draft = { ...f, resident, causes, environment, note };
  const dirty = resident !== f.resident || note.trim() !== f.note || causes.join() !== f.causes.join() || environment.join() !== f.environment.join();
  const save = (): FallCommand => ({ type: 'save', id: f.id, resident, causes, environment, note });
  const rep = repeatsOf(draft, all);
  const need = missing(draft);
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const checks = (legend: string, items: readonly string[], value: string[], set: (v: string[]) => void, error?: string) => (
    <fieldset className="field" disabled={!edit}>
      <legend>{legend}</legend>
      <div className="checks checks--flush">
        {items.map((c) => <label key={c} className="check"><input type="checkbox" checked={value.includes(c)} onChange={() => set(toggle(value, c))} />{c}</label>)}
      </div>
      {error && <p className="field__error">{error}</p>}
    </fieldset>
  );

  return (
    <Drawer
      title={`Queda em ${env}`} kicker={`${unit} · ${fmtDateTime(f.occurredAt)}`} onClose={onClose}
      footer={edit ? (
        <>
          {f.injury !== 'com_lesao' && <button type="button" className="btn btn--quiet" onClick={() => setDiscarding(true)}>Não foi queda</button>}
          <span className="spacer" />
          <button type="button" className="btn btn--secondary" disabled={!dirty} onClick={() => attempt('Rascunho salvo.', save())}>Salvar</button>
          <button type="button" className="btn btn--primary" disabled={need.length > 0 || dirty} onClick={() => attempt('Revisão concluída. As ações em aberto continuam na lista.', { type: 'conclude', id: f.id })}>Concluir revisão</button>
        </>
      ) : <p className="small">{f.status === 'concluida' ? 'Revisão concluída.' : f.status === 'descartada' ? 'Descartada: não foi queda.' : 'Somente leitura para o seu perfil.'}</p>}
    >
      <p className="small muted">Para entender o que aconteceu e evitar a próxima. Não procure culpados e não escreva diagnóstico.</p>

      {(rep.environment.length > 0 || rep.resident.length > 0) && (
        <section className="dsec" aria-labelledby={`${id}-rep`}>
          <h3 id={`${id}-rep`} className="section-title">Já aconteceu antes</h3>
          <ul className="log">
            {[...new Set([...rep.environment, ...rep.resident])].sort((a, b) => b.occurredAt - a.occurredAt).map((o) => (
              <li key={o.id}>
                <span>{fmtDate(o.occurredAt)} · {rep.environment.includes(o) ? 'neste ambiente' : 'em outro ambiente'}{rep.resident.includes(o) ? ', mesma pessoa' : ''}</span>
                <span className="small">{o.causes.join(', ') || 'Sem causa registrada'}{o.actions.length ? ` · ${o.actions.filter((a) => !a.doneAt).length} de ${o.actions.length} ações em aberto` : ''}</span>
              </li>
            ))}
          </ul>
          <p className="small muted">Últimos {REPEAT_DAYS} dias, janela provisória.</p>
        </section>
      )}

      <section className="dsec" aria-labelledby={`${id}-inj`}>
        <h3 id={`${id}-inj`} className="section-title">Houve lesão?</h3>
        <p className="small muted">Quem responde é alguém da casa que viu a pessoa. A câmera e o sistema não avaliam isso.</p>
        <div className="form">
          <div className="choice__opts" role="radiogroup" aria-labelledby={`${id}-inj`}>
            {(Object.keys(INJURY_LABEL) as Injury[]).map((v) => (
              <label key={v} className="choice__opt"><input type="radio" name={`${id}-i`} checked={injury === v} disabled={!editable || f.status === 'descartada'} onChange={() => setInjury(v)} />{INJURY_LABEL[v]}</label>
            ))}
          </div>
          {injury !== 'nao_informada' && (
            <Field id={`${id}-by`} label="Quem avaliou" hint="Função ou primeiro nome." error={e('injuryBy')}>
              {(p) => <input {...p} className="input" value={injuryBy} disabled={!editable} onChange={(ev) => setInjuryBy(ev.target.value)} placeholder="Ex.: enfermeira do dia" />}
            </Field>
          )}
          {editable && (injury !== f.injury || (injury !== 'nao_informada' && injuryBy.trim() !== f.injuryBy)) && (
            <div><button type="button" className="btn btn--secondary btn--sm" onClick={() => attempt('Informação sobre lesão registrada.', { type: 'injury', id: f.id, value: injury, informedBy: injury === 'nao_informada' ? '' : injuryBy })}>Registrar</button></div>
          )}
        </div>
      </section>

      {f.injury === 'com_lesao' && (
        <section className="dsec" aria-labelledby={`${id}-not`}>
          <h3 id={`${id}-not`} className="section-title">Notificação à vigilância sanitária</h3>
          {f.notification ? (
            <dl className="facts">
              <div><dt>Notificada em</dt><dd className="num">{fmtDateTime(f.notification.at)}</dd></div>
              <div><dt>Registrado por</dt><dd>{f.notification.by}</dd></div>
              <div><dt>Canal ou protocolo</dt><dd>{f.notification.detail}</dd></div>
            </dl>
          ) : (
            <>
              <p className="fall-due"><WarningOctagon size={16} weight="fill" aria-hidden="true" /><span><strong>Falta notificar.</strong> A RDC 502/2021, artigo 55, pede notificação imediata de queda com lesão. O sistema não envia: a casa notifica e registra aqui.</span></p>
              <div>
                <button type="button" className="btn btn--secondary btn--sm" onClick={() => {
                  if (!navigator.clipboard) return onMsg('Este navegador não deixou copiar.', 'error');
                  navigator.clipboard.writeText(summary(f, unit, env)).then(() => onMsg('Resumo copiado.'), () => onMsg('Este navegador não deixou copiar.', 'error'));
                }}><Copy size={15} aria-hidden="true" />Copiar resumo</button>
              </div>
              {editable && (
                <div className="form">
                  <div className="form__row">
                    <Field id={`${id}-nat`} label="Notificada em" error={e('notifyAt')}>
                      {(p) => <input {...p} type="datetime-local" className="input" value={notifiedAt} onChange={(ev) => setNotifiedAt(ev.target.value)} />}
                    </Field>
                    <Field id={`${id}-pro`} label="Canal ou protocolo" error={e('notify')}>
                      {(p) => <input {...p} className="input" value={protocol} onChange={(ev) => setProtocol(ev.target.value)} />}
                    </Field>
                  </div>
                  <div><button type="button" className="btn btn--secondary btn--sm" onClick={() => attempt('Notificação registrada.', { type: 'notify', id: f.id, notifiedAt: fromLocalInput(notifiedAt), detail: protocol })}>Registrar notificação</button></div>
                </div>
              )}
            </>
          )}
        </section>
      )}

      <section className="dsec" aria-labelledby={`${id}-rev`}>
        <h3 id={`${id}-rev`} className="section-title">O que a equipe viu</h3>
        <div className="form">
          <Field id={`${id}-res`} label="Quem caiu" hint="Só preencha se alguém da casa confirmou.">
            {(p) => (
              <select {...p} className="input" value={resident} disabled={!edit} onChange={(ev) => setResident(ev.target.value)}>
                <option value="">Não identificado</option>
                {here.length > 0 && <optgroup label="Deste ambiente">{here.map((r) => <option key={r.id} value={r.name}>{r.name}</option>)}</optgroup>}
                {others.length > 0 && <optgroup label="Outros da unidade">{others.map((r) => <option key={r.id} value={r.name}>{r.name}</option>)}</optgroup>}
              </select>
            )}
          </Field>
          {checks('O que pode ter contribuído', CAUSES, causes, setCauses)}
          {checks('No ambiente havia', ENVIRONMENT, environment, setEnvironment, e('environment'))}
          <Field id={`${id}-n`} label="Observação" optional hint="Sem diagnóstico nem dado clínico.">
            {(p) => <textarea {...p} className="input" rows={2} value={note} disabled={!edit} onChange={(ev) => setNote(ev.target.value)} />}
          </Field>
        </div>
      </section>

      <section className="dsec" aria-labelledby={`${id}-act`}>
        <h3 id={`${id}-act`} className="section-title">O que vai mudar</h3>
        {f.actions.length > 0 && (
          <ul className="log">
            {f.actions.map((a) => (
              <li key={a.id}>
                <span className="dsec__row">
                  <span>{a.text}</span>
                  {a.doneAt ? <span className="verdict verdict--ok"><Check size={14} aria-hidden="true" />Feita</span>
                    : editable && <button type="button" className="link" onClick={() => attempt('Ação marcada como feita.', { type: 'action.done', id: f.id, actionId: a.id })}>Marcar como feita<span className="sr-only">: {a.text}</span></button>}
                </span>
                <span className="small">{a.owner} · {a.doneAt ? `feita em ${fmtDate(a.doneAt)}` : `até ${fmtDate(a.due)}`}</span>
              </li>
            ))}
          </ul>
        )}
        {edit && (
          <div className="form">
            <Field id={`${id}-at`} label="Nova ação" error={e('action')}>
              {(p) => <input {...p} className="input" value={text} onChange={(ev) => setText(ev.target.value)} placeholder="Ex.: instalar luz de vigília perto da cama" />}
            </Field>
            <div className="form__row">
              <Field id={`${id}-ao`} label="Quem cuida" error={e('owner')}>
                {(p) => <input {...p} className="input" value={owner} onChange={(ev) => setOwner(ev.target.value)} />}
              </Field>
              <Field id={`${id}-ad`} label="Prazo" error={e('due')}>
                {(p) => <input {...p} type="date" className="input" value={due} onChange={(ev) => setDue(ev.target.value)} />}
              </Field>
            </div>
            <div><button type="button" className="btn btn--secondary btn--sm" onClick={() => {
              if (attempt('Ação adicionada.', { type: 'action.add', id: f.id, text, owner, due: endOfDay(due) })) { setText(''); setOwner(''); setDue(''); }
            }}>Adicionar ação</button></div>
          </div>
        )}
        {edit && (need.length > 0 || dirty) && <p className="small">{need.length > 0 ? `Para concluir, falta ${need.join(', ')}.` : 'Salve antes de concluir.'}</p>}
      </section>

      <section className="dsec" aria-labelledby={`${id}-h`}>
        <h3 id={`${id}-h`} className="section-title">Histórico</h3>
        <ol className="log">{[...f.history].reverse().map((h, i) => <li key={i}><span>{h.text}</span><span className="small">{h.actor} · {fmtDateTime(h.at)}</span></li>)}</ol>
      </section>

      {discarding && (
        <ReasonDialog
          title="Não foi queda?" confirmLabel="Descartar registro" error={e('reason') ?? e('conclude')}
          body="O registro sai das contas, mas continua no histórico e na auditoria. Não dá para reabrir."
          onCancel={() => { setDiscarding(false); setErr(null); }}
          onConfirm={(reason) => { if (attempt('Registro descartado.', { type: 'discard', id: f.id, reason })) setDiscarding(false); }}
        />
      )}
    </Drawer>
  );
}
