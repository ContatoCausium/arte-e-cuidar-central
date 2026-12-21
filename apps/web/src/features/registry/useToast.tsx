import { useCallback, useEffect, useState } from 'react';

/** Toast curto com aria-live. */
export function useToast() {
  const [msg, setMsg] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 3200);
    return () => clearTimeout(t);
  }, [msg]);
  const show = useCallback((text: string, tone: 'ok' | 'error' = 'ok') => setMsg({ text, tone }), []);
  const toast = (
    <div className="toast-region" aria-live="polite">
      {msg && <div className={`toast toast--${msg.tone}`}>{msg.text}</div>}
    </div>
  );
  return { toast, show };
}
