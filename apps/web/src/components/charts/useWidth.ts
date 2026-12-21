import { useLayoutEffect, useRef, useState } from 'react';

/** Mede a largura real do contêiner para o SVG desenhar em 1:1 (texto do eixo não escala). */
export function useWidth<T extends HTMLElement>(fallback = 880) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(320, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}
