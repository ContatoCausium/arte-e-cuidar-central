import { X } from '@phosphor-icons/react';
import { useEffect, useId, useRef, useState } from 'react';

/** jsdom não implementa showModal: abre sem modal para os testes. */
function openDialog(d: HTMLDialogElement) {
  if (typeof d.showModal === 'function') d.showModal();
  else d.setAttribute('open', '');
}

/** Painel lateral modal: foco preso, ESC fecha, foco volta para quem abriu. */
export function Drawer({ title, kicker, children, footer, onClose }: {
  title: string;
  kicker?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    const opener = document.activeElement as HTMLElement | null;
    if (d && !d.open) openDialog(d);
    return () => opener?.focus?.();
  }, []);
  return (
    <dialog
      ref={ref} className="drawer" aria-labelledby={id}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
    >
      <div className="drawer__panel">
        <header className="drawer__head">
          <div>
            {kicker && <div className="eyebrow">{kicker}</div>}
            <h2 id={id} className="drawer__title">{title}</h2>
          </div>
          <button type="button" className="btn btn--quiet btn--icon" onClick={onClose} aria-label="Fechar"><X size={18} aria-hidden="true" /></button>
        </header>
        <div className="drawer__body">{children}</div>
        {footer && <footer className="drawer__foot">{footer}</footer>}
      </div>
    </dialog>
  );
}

/** Confirmação com motivo obrigatório (desativar). */
export function ReasonDialog({ title, body, confirmLabel, error, onCancel, onConfirm }: {
  title: string;
  body: React.ReactNode;
  confirmLabel: string;
  error?: string | null;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [reason, setReason] = useState('');
  const [local, setLocal] = useState<string | null>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) openDialog(d);
  }, []);
  const msg = local ?? error;
  return (
    <dialog ref={ref} className="modal" aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onCancel(); }}>
      <h2 id={id} className="title">{title}</h2>
      <div className="muted">{body}</div>
      <form
        className="field" noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!reason.trim()) return setLocal('Informe o motivo.');
          setLocal(null);
          onConfirm(reason);
        }}
      >
        <label htmlFor={`${id}-r`}>Motivo</label>
        <input id={`${id}-r`} className="input" value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={!!msg} aria-describedby={msg ? `${id}-e` : undefined} autoFocus />
        {msg && <p className="field__error" id={`${id}-e`}>{msg}</p>}
        <div className="modal__actions">
          <button type="button" className="btn btn--secondary" onClick={onCancel}>Cancelar</button>
          <button type="submit" className="btn btn--danger">{confirmLabel}</button>
        </div>
      </form>
    </dialog>
  );
}

/** Campo com rótulo acima, dica e erro inline ligados por aria-describedby. */
export function Field({ id, label, hint, error, optional, children }: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  children: (a11y: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => React.ReactNode;
}) {
  const desc = error ? `${id}-e` : hint ? `${id}-h` : undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{label}{optional && <span className="field__opt"> · opcional</span>}</label>
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': desc })}
      {hint && !error && <p className="field__hint" id={`${id}-h`}>{hint}</p>}
      {error && <p className="field__error" id={`${id}-e`}>{error}</p>}
    </div>
  );
}
