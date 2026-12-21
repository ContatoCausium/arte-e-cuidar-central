import { useEffect, useRef } from 'react';

interface Opts {
  enabled: boolean;
  onAction: (n: number) => void;
  onMove: (delta: number) => void;
  onNote: () => void;
  onHelp: () => void;
}

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

/** Atalhos da Central. Ignora teclas dentro de campos e modais e não repete com a tecla presa. */
export function useCentralShortcuts(opts: Opts) {
  const ref = useRef(opts);
  ref.current = opts;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const o = ref.current;
      if (!o.enabled || e.repeat || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (/^[1-5]$/.test(e.key)) o.onAction(Number(e.key));
      else if (e.key === 'j' || e.key === 'J' || e.key === 'ArrowDown') o.onMove(1);
      else if (e.key === 'k' || e.key === 'K' || e.key === 'ArrowUp') o.onMove(-1);
      else if (e.key === 'n' || e.key === 'N') o.onNote();
      else if (e.key === '?') o.onHelp();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
