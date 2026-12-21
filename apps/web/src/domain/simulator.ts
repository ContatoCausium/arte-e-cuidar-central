import { EVENT_SEVERITY, TECHNICAL_EVENTS } from './catalog';
import { BED_EDGE_DEFAULT, ROOMS } from './seed';
import type { EventType, Incident } from './types';

/** Gerador determinístico (mulberry32) para que a simulação seja reproduzível em testes. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WEIGHTED: EventType[] = ['fall', 'fall', 'person_on_floor', 'bed_stand', 'bed_exit', 'bed_exit', 'bed_edge', 'no_motion', 'camera_unstable', 'camera_offline', 'low_quality', 'gateway_offline'];

const MODEL: Partial<Record<EventType, string>> = {
  gateway_offline: 'Monitor do gateway (simulado)',
  service_degraded: 'Monitor da plataforma (simulado)',
};
let counter = 400;

export function nextIncidentId() {
  counter += 1;
  return `INC-2026-${String(counter).padStart(5, '0')}`;
}

/** `edgeRooms`: quartos com o aviso de quem está se levantando ligado (Configurações). */
export function synthIncident(rand: () => number, at: number, type?: EventType, edgeRooms: string[] = BED_EDGE_DEFAULT): Incident {
  let t = type ?? WEIGHTED[Math.floor(rand() * WEIGHTED.length)];
  const edgePool = ROOMS.filter((r) => r.kind === 'quarto' && edgeRooms.includes(r.id));
  // Aviso desligado em todos os quartos: a mesma pessoa só aparece quando sai do leito.
  if (t === 'bed_edge' && !edgePool.length) t = 'bed_exit';
  const technical = TECHNICAL_EVENTS.includes(t);
  const candidates = t === 'bed_edge' ? edgePool : ROOMS.filter((r) => (['bed_exit', 'bed_stand', 'fall'].includes(t) ? r.kind === 'quarto' : true));
  const room = candidates[Math.floor(rand() * candidates.length)];
  const score = technical ? null : Math.round((0.62 + rand() * 0.33) * 100) / 100;
  return {
    id: nextIncidentId(),
    type: t,
    severity: EVENT_SEVERITY[t],
    status: 'open',
    roomId: room.id,
    unitId: room.unitId,
    detectedAt: at,
    assignee: null,
    seen: false,
    score,
    model: MODEL[t] ?? (technical ? 'Monitor de saúde da câmera (simulado)' : 'Modelo de visão — POC (simulado)'),
    simulated: true,
    version: 1,
    timeline: [
      { at, kind: 'detected', actor: 'Sistema', text: technical ? 'Falha técnica detectada' : 'Evento detectado pelo modelo' },
      { at: at + 1500, kind: 'shown', actor: 'Sistema', text: 'Alerta exibido na Central' },
    ],
  };
}

/** Estado inicial: alguns alertas em andamento, como num plantão real. */
export function initialIncidents(now: number): Incident[] {
  const r = rng(7);
  const mk = (type: EventType, agoSec: number, patch: Partial<Incident> = {}) => ({ ...synthIncident(r, now - agoSec * 1000, type), ...patch });
  return [
    mk('fall', 277),
    mk('bed_exit', 72, {
      status: 'assigned',
      assignee: 'Marina S.',
      seen: true,
      version: 2,
    }),
    mk('no_motion', 140, { seen: true }),
    mk('camera_unstable', 20),
  ].map((inc) =>
    inc.assignee
      ? { ...inc, timeline: [...inc.timeline, { at: inc.detectedAt + 30000, kind: 'assign' as const, actor: inc.assignee, text: `Assumido por ${inc.assignee}` }] }
      : inc,
  );
}
