import { Copy, Warning } from '../../components/icons';
import { useEffect, useId, useRef, useState } from 'react';

export interface Credential { id: string; name: string; scope: string; prefix: string; createdAt: number; expiresAt: number; lastUsedAt: number | null; revoked: boolean }

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
/** Segredo de laboratório. Só existe em memória e some quando o diálogo fecha. */
function labSecret() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return 'aec_lab_' + Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

export function CredentialDialog({ onClose, onCreate }: { onClose: () => void; onCreate: (c: Credential) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('u-leste');
  const [days, setDays] = useState(90);
  const [err, setErr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) { if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', ''); }
  }, []);

  return (
    <dialog ref={ref} className="modal" aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <h2 id={id} className="title">{secret ? 'Copie o segredo agora' : 'Nova credencial do edge'}</h2>
      {secret ? (
        <>
          <p className="muted">Ele não aparece de novo. Se perder, revogue esta credencial e crie outra.</p>
          <div className="secret">
            <code className="id">{secret}</code>
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => { void navigator.clipboard?.writeText(secret).then(() => setCopied(true), () => setCopied(false)); }}>
              <Copy size={15} aria-hidden="true" />{copied ? 'Copiado' : 'Copiar'}
            </button>
          </div>
          <p className="small secret__warn"><Warning size={14} aria-hidden="true" />Valor de laboratório. Não cole em chat, e-mail ou captura de tela.</p>
          <div className="modal__actions"><button type="button" className="btn btn--primary" onClick={onClose}>Já guardei</button></div>
        </>
      ) : (
        <form className="form" noValidate onSubmit={(e) => {
          e.preventDefault();
          if (name.trim().length < 3) return setErr('Dê um nome para saber de onde vem, por exemplo "Edge Unidade Leste".');
          const s = labSecret();
          onCreate({ id: `crd-${Date.now()}`, name: name.trim(), scope: `Enviar detecções · ${unit}`, prefix: s.slice(0, 12), createdAt: Date.now(), expiresAt: Date.now() + days * 864e5, lastUsedAt: null, revoked: false });
          setSecret(s);
        }}>
          <div className="field">
            <label htmlFor={`${id}-n`}>Nome</label>
            <input id={`${id}-n`} className="input" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!err} aria-describedby={err ? `${id}-e` : undefined} autoFocus />
            {err && <p className="field__error" id={`${id}-e`}>{err}</p>}
          </div>
          <div className="field">
            <label htmlFor={`${id}-u`}>Unidade</label>
            <select id={`${id}-u`} className="input" value={unit} onChange={(e) => setUnit(e.target.value)}>
              <option value="u-norte">Unidade Norte</option><option value="u-sul">Unidade Sul</option><option value="u-leste">Unidade Leste</option><option value="u-oeste">Unidade Oeste</option>
            </select>
            <p className="field__hint">A credencial só envia detecções desta unidade. Não lê nada.</p>
          </div>
          <div className="field">
            <label htmlFor={`${id}-v`}>Validade</label>
            <select id={`${id}-v`} className="input" value={days} onChange={(e) => setDays(Number(e.target.value))}>
              <option value={30}>30 dias</option><option value={90}>90 dias</option><option value={180}>180 dias</option>
            </select>
            <p className="field__hint">Depois disso o edge para de enviar. Troque antes de vencer.</p>
          </div>
          <div className="modal__actions">
            <button type="button" className="btn btn--secondary" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn--primary">Gerar segredo</button>
          </div>
        </form>
      )}
    </dialog>
  );
}
