import { Phone, PhoneSlash } from '../../components/icons';
import { useEffect, useId, useRef, useState } from 'react';
import { EVENT_LABEL } from '../../domain/catalog';
import { isFinal } from '../../domain/incidentMachine';
import { OPERATORS, roomById, unitById } from '../../domain/seed';
import type { Incident } from '../../domain/types';
import { fmtClock, shortId } from '../../lib/format';
import type { Handover } from '../../state/incidents';

function useModal(onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    const prev = document.activeElement as HTMLElement | null;
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    return () => { if (typeof d.close === 'function') d.close(); prev?.focus(); };
  }, []);
  return { ref, onCancel: (e: React.SyntheticEvent) => { e.preventDefault(); onClose(); } };
}

/**
 * Acionar a unidade = registrar a ligação que a operadora fez de verdade.
 * Botão sozinho não marca "unidade acionada" (PRD §5).
 */
export function CallDialog({ inc, onClose, onAnswered, onNoAnswer }: {
  inc: Incident; onClose: () => void; onAnswered: (note: string) => void; onNoAnswer: (note: string) => void;
}) {
  const m = useModal(onClose);
  const id = useId();
  const room = roomById(inc.roomId);
  const [who, setWho] = useState('');
  const [detail, setDetail] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const attempts = inc.timeline.filter((t) => t.kind === 'call');
  const target = `Enfermagem ${unitById(inc.unitId).name} ${room.unitPhone}`;
  return (
    <dialog ref={m.ref} className="modal modal--wide" aria-labelledby={id} onCancel={m.onCancel}>
      <h2 id={id} className="title">Acionar a unidade</h2>
      <p className="muted">{EVENT_LABEL[inc.type]}, {room.name}. Ligue pelo telefone de sempre: o registro aqui não substitui a ligação.</p>
      <a className="callcard" href={`tel:${room.unitPhone.replace(/\D/g, '')}`}>
        <Phone size={20} aria-hidden="true" />
        <span><strong>Enfermagem · {unitById(inc.unitId).name}</strong><span className="block num">{room.unitPhone}</span></span>
      </a>
      {attempts.length > 0 && (
        <p className="small callcard__tries"><PhoneSlash size={14} aria-hidden="true" />{attempts.length} tentativa{attempts.length > 1 ? 's' : ''} sem resposta, a última às {fmtClock(attempts[attempts.length - 1].at)}</p>
      )}
      <div className="field">
        <label htmlFor={`${id}-w`}>Com quem falou</label>
        <input id={`${id}-w`} className="input" value={who} onChange={(e) => setWho(e.target.value)} placeholder="Ex.: técnica de plantão, Ana" aria-invalid={!!err} aria-describedby={err ? `${id}-e` : `${id}-h`} autoFocus />
        {err ? <p className="field__error" id={`${id}-e`}>{err}</p> : <p className="field__hint" id={`${id}-h`}>Não escreva diagnóstico nem dado clínico.</p>}
      </div>
      <div className="field">
        <label htmlFor={`${id}-d`}>O que foi combinado <span className="field__opt">· opcional</span></label>
        <input id={`${id}-d`} className="input" value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="Ex.: vai até o quarto agora" />
      </div>
      <div className="modal__actions modal__actions--split">
        <button type="button" className="btn btn--secondary" onClick={() => onNoAnswer(`Ligou para ${target}, sem resposta`)}>Não atendeu</button>
        <span className="spacer" />
        <button type="button" className="btn btn--quiet" onClick={onClose}>Cancelar</button>
        <button type="button" className="btn btn--primary" onClick={() => {
          if (who.trim().length < 2) return setErr('Informe com quem falou para registrar o acionamento.');
          onAnswered(`Falou com ${who.trim()} (${target})${detail.trim() ? `. ${detail.trim()}` : ''}`);
        }}>Falei com a unidade</button>
      </div>
    </dialog>
  );
}

export function ReassignDialog({ inc, onClose, onSave }: { inc: Incident; onClose: () => void; onSave: (to: string, reason: string) => string | null }) {
  const m = useModal(onClose);
  const id = useId();
  const options = OPERATORS.filter((o) => o !== inc.assignee);
  const [to, setTo] = useState(options[0]);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string | null>(null);
  return (
    <dialog ref={m.ref} className="modal" aria-labelledby={id} onCancel={m.onCancel}>
      <h2 id={id} className="title">Trocar responsável</h2>
      <p className="muted">Hoje com {inc.assignee ?? 'ninguém'}. A troca fica na linha do tempo com o motivo.</p>
      <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); if (reason.trim().length < 5) return setErr('Informe o motivo.'); setErr(onSave(to, reason)); }}>
        <div className="field">
          <label htmlFor={`${id}-t`}>Quem assume</label>
          <select id={`${id}-t`} className="input" value={to} onChange={(e) => setTo(e.target.value)}>
            {options.map((o) => <option key={o} value={o}>{o === 'Você' ? 'Você (supervisão)' : o}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-r`}>Motivo</label>
          <input id={`${id}-r`} className="input" value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={!!err} aria-describedby={err ? `${id}-e` : undefined} />
          {err && <p className="field__error" id={`${id}-e`}>{err}</p>}
        </div>
        <div className="modal__actions">
          <button type="button" className="btn btn--secondary" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn btn--primary">Trocar</button>
        </div>
      </form>
    </dialog>
  );
}

export function HandoverDialog({ incidents, me, last, onClose, onSave }: {
  incidents: Incident[]; me: string; last: Handover | undefined; onClose: () => void; onSave: (to: string, note: string) => string | null;
}) {
  const m = useModal(onClose);
  const id = useId();
  const options = OPERATORS.filter((o) => o !== me);
  const [to, setTo] = useState(options[0]);
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const open = incidents.filter((i) => !isFinal(i.status));
  const mine = open.filter((i) => i.assignee === me);
  const unowned = open.filter((i) => !i.assignee);
  return (
    <dialog ref={m.ref} className="modal modal--wide" aria-labelledby={id} onCancel={m.onCancel}>
      <h2 id={id} className="title">Passar o turno</h2>
      <dl className="handover__figs">
        <div><dt>Abertos na fila</dt><dd className="num">{open.length}</dd></div>
        <div><dt>Com você</dt><dd className="num">{mine.length}</dd></div>
        <div><dt>Sem responsável</dt><dd className={'num' + (unowned.some((i) => i.severity === 'critical') ? ' is-late' : '')}>{unowned.length}</dd></div>
      </dl>
      {mine.length > 0 && (
        <ul className="handover__list small">
          {mine.map((i) => <li key={i.id}><span className="id">{shortId(i.id)}</span> {EVENT_LABEL[i.type]}, {roomById(i.roomId).name}</li>)}
        </ul>
      )}
      <p className="small muted">Os alertas com você passam para quem recebe o turno. Alertas sem responsável continuam na fila para quem estiver no posto.</p>
      <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); setErr(onSave(to, note)); }}>
        <div className="field">
          <label htmlFor={`${id}-t`}>Quem recebe</label>
          <select id={`${id}-t`} className="input" value={to} onChange={(e) => setTo(e.target.value)}>{options.map((o) => <option key={o}>{o}</option>)}</select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-n`}>Resumo do turno</label>
          <textarea id={`${id}-n`} className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="O que está em andamento, o que ficou combinado com as unidades, câmeras com problema" aria-invalid={!!err} aria-describedby={err ? `${id}-e` : undefined} />
          {err && <p className="field__error" id={`${id}-e`}>{err}</p>}
        </div>
        {last && <p className="small muted">Último turno: {last.from} passou para {last.to} às {fmtClock(last.at)}.</p>}
        <div className="modal__actions">
          <button type="button" className="btn btn--secondary" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn btn--primary">Passar turno</button>
        </div>
      </form>
    </dialog>
  );
}
