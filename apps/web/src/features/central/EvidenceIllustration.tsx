import type { EventType } from '../../domain/types';

/**
 * Planta esquemática do ambiente vista de cima, desenhada como um projeto técnico.
 * Nunca é uma imagem real: marca só a zona onde o modelo simulado viu o evento.
 */
export function EvidenceIllustration({ technical, kind }: { technical: boolean; kind: EventType }) {
  if (technical) {
    return (
      <svg viewBox="0 0 640 340" role="img" aria-label="Sem imagem da câmera: falha técnica simulada" className="plan">
        <rect width="640" height="340" fill="var(--paper)" />
        <g stroke="var(--rule)" strokeWidth="1">
          {Array.from({ length: 16 }, (_, i) => <line key={i} x1={i * 48} y1="0" x2={i * 48 - 160} y2="340" />)}
        </g>
        <text x="320" y="164" textAnchor="middle" className="plan__big">Sem imagem</text>
        <text x="320" y="188" textAnchor="middle" className="plan__label">Último quadro recebido há mais de 60 s</text>
      </svg>
    );
  }
  const z = kind === 'fall' ? { x: 316, y: 206, w: 142, h: 66 } : kind === 'bed_exit' ? { x: 176, y: 118, w: 84, h: 106 } : { x: 116, y: 66, w: 176, h: 128 };
  return (
    <svg viewBox="0 0 640 340" role="img" aria-label="Planta esquemática do ambiente com a zona do evento marcada" className="plan">
      <defs>
        <pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="var(--rule-strong)" /></pattern>
      </defs>
      <rect width="640" height="340" fill="var(--sheet)" />
      <rect width="640" height="340" fill="url(#dots)" opacity=".55" />
      <g fill="none" stroke="var(--ink-2)" strokeWidth="2.5">
        <path d="M48 28h544v284H528M464 312H48z" />
      </g>
      <path d="M464 312a64 64 0 0 1 64-64" fill="none" stroke="var(--ink-3)" strokeWidth="1" strokeDasharray="3 4" />
      <line x1="528" y1="312" x2="528" y2="248" stroke="var(--ink-3)" strokeWidth="1" />
      <g fill="var(--sheet)" stroke="var(--ink-3)" strokeWidth="1.25">
        <rect x="104" y="56" width="204" height="142" rx="3" />
        <rect x="116" y="68" width="50" height="118" rx="2" />
        <rect x="326" y="56" width="58" height="46" rx="2" />
        <rect x="478" y="56" width="92" height="52" rx="2" />
        <circle cx="524" cy="186" r="24" />
      </g>
      <g className="plan__label">
        <text x="206" y="218" textAnchor="middle">Leito</text>
        <text x="355" y="120" textAnchor="middle">Mesa</text>
        <text x="524" y="128" textAnchor="middle">Armário</text>
        <text x="524" y="228" textAnchor="middle">Poltrona</text>
        <text x="496" y="300" textAnchor="middle">Porta</text>
      </g>
      <rect x={z.x} y={z.y} width={z.w} height={z.h} fill="rgba(180,35,24,.06)" stroke="var(--critical)" strokeWidth="1.5" />
      <g stroke="var(--critical)" strokeWidth="3" fill="none">
        <path d={`M${z.x} ${z.y + 12}V${z.y}h12M${z.x + z.w - 12} ${z.y}h12v12M${z.x + z.w} ${z.y + z.h - 12}v12h-12M${z.x + 12} ${z.y + z.h}H${z.x}v-12`} />
      </g>
      <text x={z.x} y={z.y - 8} className="plan__zone">Zona do evento</text>
    </svg>
  );
}
