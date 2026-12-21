import { useEffect, useId, useRef, useState } from 'react';
import { db } from '../../lib/supabase';
import type { RegUnit } from '../../domain/registry';

/**
 * Cria a chave do agente da unidade (notebook com o programa do edge).
 * A chave aparece uma única vez: o banco guarda só a impressão digital (hash) dela.
 */
export function EdgeAgentDialog({ units, onClose }: { units: RegUnit[]; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [unit, setUnit] = useState(units[0]?.id ?? '');
  const [name, setName] = useState('Notebook do quarto de teste');
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const d = ref.current!;
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    return () => { if (typeof d.close === 'function') d.close(); };
  }, []);

  async function create() {
    if (!unit) return setErr('Escolha a unidade.');
    if (name.trim().length < 3) return setErr('Dê um nome que identifique o computador.');
    setBusy(true); setErr(null);
    const { data, error } = await db().rpc('create_edge_agent', { p_unit: unit, p_name: name.trim() });
    setBusy(false);
    if (error) return setErr(error.message);
    setToken(data as string);
  }

  return (
    <dialog ref={ref} className="modal" aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <h2 id={id} className="title">Agente da unidade</h2>
      {!token ? (
        <>
          <p className="muted">Gera a chave que o notebook da unidade usa para enviar o estado das câmeras e os alertas. Cada computador tem a sua.</p>
          <div className="field">
            <label htmlFor={`${id}-u`}>Unidade</label>
            <select id={`${id}-u`} className="input" value={unit} onChange={(e) => setUnit(e.target.value)}>
              {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor={`${id}-n`}>Nome do computador</label>
            <input id={`${id}-n`} className="input" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!err} aria-describedby={err ? `${id}-e` : undefined} />
            {err && <p className="field__error" id={`${id}-e`}>{err}</p>}
          </div>
          <div className="modal__actions">
            <button type="button" className="btn btn--quiet" onClick={onClose}>Cancelar</button>
            <button type="button" className="btn btn--primary" disabled={busy} onClick={create}>{busy ? 'Gerando…' : 'Gerar chave'}</button>
          </div>
        </>
      ) : (
        <>
          <p className="muted">Copie agora e cole no notebook com <code>aec-edge token</code>. Ela não aparece de novo; se perder, gere outra.</p>
          <div className="rtsp"><code className="rtsp__url">{token}</code></div>
          <p className="small">Não mande esta chave por e-mail ou grupo. Ela só serve para enviar dados desta unidade.</p>
          <div className="modal__actions">
            <button type="button" className="btn btn--secondary" onClick={() => { void navigator.clipboard?.writeText(token).then(() => setCopied(true)); }}>{copied ? 'Copiada' : 'Copiar chave'}</button>
            <button type="button" className="btn btn--primary" onClick={onClose}>Pronto</button>
          </div>
        </>
      )}
    </dialog>
  );
}
