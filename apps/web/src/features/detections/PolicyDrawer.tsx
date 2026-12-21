import { LockSimple } from '../../components/icons';
import { useId, useState } from 'react';
import { Drawer, Field } from '../../components/Drawer';
import { DET_STATE_LABEL, activeVersion, preview, type Policy, type PolicyVersion } from '../../domain/detections';
import { fmtDate } from '../../lib/format';

const STATUS_LABEL: Record<PolicyVersion['status'], string> = { ativa: 'Vigente', rascunho: 'Rascunho', arquivada: 'Arquivada' };
const fmt2 = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2 });

export function PolicyDrawer({ policy: p, editable, userName, onClose, onChange }: {
  policy: Policy; editable: boolean; userName: string; onClose: () => void; onChange: (p: Policy, msg: string) => void;
}) {
  const v = activeVersion(p);
  const draft = p.versions.find((x) => x.status === 'rascunho');
  const [score, setScore] = useState(0.6);
  const [proposing, setProposing] = useState(false);
  const sid = useId();
  const target = draft ?? v;

  const approve = () => {
    if (!draft) return;
    const at = Date.now();
    onChange({ ...p, versions: p.versions.map((x) => x === draft ? { ...x, status: 'ativa', approver: userName, approvedAt: at } : x.status === 'ativa' ? { ...x, status: 'arquivada' } : x) },
      `${p.name}: v${draft.version} aprovada e vigente. A v${v?.version} fica arquivada para voltar se precisar.`);
  };
  const rollback = (to: PolicyVersion) => {
    const at = Date.now();
    const next = Math.max(...p.versions.map((x) => x.version)) + 1;
    onChange({ ...p, versions: [...p.versions.map((x) => x.status === 'ativa' ? { ...x, status: 'arquivada' as const } : x), { ...to, version: next, status: 'ativa', author: userName, approver: userName, createdAt: at, approvedAt: at, note: `Volta aos parâmetros da v${to.version}` }] },
      `${p.name}: voltou aos parâmetros da v${to.version} como v${next}. Nada foi apagado.`);
  };

  return (
    <Drawer
      title={p.name} kicker={`Política · ${p.scope}`} onClose={onClose}
      footer={p.blocked ? <p className="small">Bloqueada. Só muda com aprovação específica de privacidade.</p> : editable ? (
        <>
          {draft && <span className="small">{draft.author === userName ? 'Você propôs este rascunho: outra pessoa precisa aprovar.' : `Rascunho de ${draft.author}`}</span>}
          <span className="spacer" />
          {draft
            ? <button type="button" className="btn btn--primary" disabled={draft.author === userName} onClick={approve}>Aprovar v{draft.version}</button>
            : <button type="button" className="btn btn--primary" onClick={() => setProposing(true)}>Propor nova versão</button>}
        </>
      ) : <p className="small">Somente leitura para o seu perfil.</p>}
    >
      {p.blocked ? (
        <div className="callout"><LockSimple size={18} aria-hidden="true" /><span>{p.blockedReason}</span></div>
      ) : (
        <>
          {proposing && v && (
            <ProposeForm base={v} onCancel={() => setProposing(false)} onSave={(minScore, note) => {
              const next = Math.max(...p.versions.map((x) => x.version)) + 1;
              onChange({ ...p, versions: [...p.versions, { ...v, version: next, minScore, note, status: 'rascunho', author: userName, approver: null, createdAt: Date.now(), approvedAt: null }] },
                `${p.name}: rascunho v${next} criado. Ele só vale depois que outra pessoa aprovar.`);
              setProposing(false);
            }} />
          )}

          {target && (
            <section className="dsec" aria-labelledby={`${sid}-t`}>
              <div className="dsec__row">
                <h3 id={`${sid}-t`} className="section-title">Teste sintético</h3>
                <span className="small">{draft ? `Contra o rascunho v${draft.version}` : `Contra a v${v?.version}`}. Não gera alerta.</span>
              </div>
              <div className="trial">
                <label htmlFor={`${sid}-s`} className="small">Score de entrada</label>
                <input id={`${sid}-s`} type="range" min={0} max={1} step={0.01} value={score} onChange={(e) => setScore(Number(e.target.value))} />
                <output htmlFor={`${sid}-s`} className="num trial__val">{fmt2(score)}</output>
              </div>
              <p className="trial__result">
                Resultado: <strong>{DET_STATE_LABEL[preview(p, target, score)]}</strong>
                {draft && v && preview(p, v, score) !== preview(p, draft, score) && <span className="small"> · hoje, com a v{v.version}: {DET_STATE_LABEL[preview(p, v, score)].toLowerCase()}</span>}
              </p>
            </section>
          )}

          <section className="dsec" aria-labelledby={`${sid}-v`}>
            <h3 id={`${sid}-v`} className="section-title">Versões</h3>
            <ol className="versions">
              {[...p.versions].sort((a, b) => b.version - a.version).map((x) => (
                <li key={x.version} className={`versions__item is-${x.status}`}>
                  <div className="versions__head">
                    <span className="versions__num num">v{x.version}</span>
                    <span className="versions__status">{STATUS_LABEL[x.status]}</span>
                    <span className="spacer" />
                    {editable && x.status === 'arquivada' && !draft && <button type="button" className="btn btn--quiet btn--sm" onClick={() => rollback(x)}>Voltar para esta</button>}
                  </div>
                  <p className="versions__note">{x.note}</p>
                  <dl className="versions__params small">
                    <div><dt>Limiar</dt><dd className="num">{fmt2(x.minScore)}</dd></div>
                    <div><dt>Janela</dt><dd className="num">{x.window}</dd></div>
                    <div><dt>Silêncio</dt><dd className="num">{x.cooldownMin} min</dd></div>
                  </dl>
                  <p className="small muted">Proposta por {x.author} em {fmtDate(x.createdAt)}{x.approver ? ` · aprovada por ${x.approver}${x.approvedAt ? ` em ${fmtDate(x.approvedAt)}` : ''}` : ' · aguardando aprovação'}</p>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </Drawer>
  );
}

function ProposeForm({ base, onCancel, onSave }: { base: PolicyVersion; onCancel: () => void; onSave: (minScore: number, note: string) => void }) {
  const [min, setMin] = useState(String(base.minScore).replace('.', ','));
  const [note, setNote] = useState('');
  const [err, setErr] = useState<{ min?: string; note?: string }>({});
  const id = useId();
  return (
    <form className="subform" onSubmit={(e) => {
      e.preventDefault();
      const n = Number(min.replace(',', '.'));
      const next: typeof err = {};
      if (!(n > 0 && n < 1)) next.min = 'Use um valor entre 0 e 1, por exemplo 0,6.';
      else if (n === base.minScore) next.min = 'Igual à versão vigente.';
      if (note.trim().length < 10) next.note = 'Explique o motivo em pelo menos 10 caracteres.';
      setErr(next);
      if (!next.min && !next.note) onSave(n, note.trim());
    }}>
      <p className="section-title">Nova versão a partir da v{base.version}</p>
      <Field id={`${id}-m`} label="Limiar do score" hint={`Vigente: ${fmt2(base.minScore)}. Valor provisório, ainda sem validação em campo.`} error={err.min}>
        {(a) => <input {...a} className="input" inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} />}
      </Field>
      <Field id={`${id}-n`} label="Motivo" error={err.note}>
        {(a) => <textarea {...a} className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      <div className="subform__actions">
        <button type="button" className="btn btn--quiet" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="btn btn--primary btn--sm">Salvar rascunho</button>
      </div>
    </form>
  );
}
