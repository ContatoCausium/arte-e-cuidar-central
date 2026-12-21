import type { EventType } from './types';

/**
 * Replay com boneco: só os pontos do corpo em volta do evento, nunca o vídeo.
 * No laboratório o movimento é sintético. O agente da unidade vai mandar o mesmo formato:
 * uma lista de pontos por quadro, em coordenadas de 0 a 1 da imagem.
 * Sem rosto e sem imagem, mas ainda ligado a um quarto e a um horário: é dado pessoal.
 */
export const JOINTS = [
  'head', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'handL', 'handR',
  'hipL', 'hipR', 'kneeL', 'kneeR', 'footL', 'footR',
] as const;
export type Joint = (typeof JOINTS)[number];
export type Point = readonly [number, number];
export type Pose = Record<Joint, Point>;

export interface ReplayClip {
  /** Segundos em relação à detecção (0 = momento do alerta). */
  from: number;
  to: number;
  fps: number;
  frames: Pose[];
  simulated: boolean;
}

/** Janela provisória em volta do alerta. */
export const REPLAY_BEFORE_S = 15;
export const REPLAY_AFTER_S = 15;
const FPS = 10;

export type ReplayKind = 'quarto' | 'corredor' | 'convivencia';
export type ReplayEvent = Extract<EventType, 'fall' | 'person_on_floor' | 'bed_stand' | 'bed_exit' | 'bed_edge' | 'no_motion'>;
export const hasReplay = (t: EventType): t is ReplayEvent =>
  ['fall', 'person_on_floor', 'bed_stand', 'bed_exit', 'bed_edge', 'no_motion'].includes(t);

/** Dimensões da cena desenhada, para escrever as posturas em pixels e guardar de 0 a 1. */
const W = 640;
const H = 360;

const map = (p: Pose, f: (pt: Point, j: Joint) => Point): Pose =>
  Object.fromEntries(JOINTS.map((j) => [j, f(p[j], j)])) as Pose;
const mix = (a: Pose, b: Pose, k: number): Pose =>
  map(a, ([x, y], j) => [x + (b[j][0] - x) * k, y + (b[j][1] - y) * k]);

/** Em pé, com os pés em (x, y). `step` de −1 a 1 abre a passada. */
function stand(x: number, y: number, step = 0, h = 108): Pose {
  const at = (dx: number, up: number): Point => [x + dx, y - up * h];
  return {
    head: at(0, 0.92), shoulderL: at(-13, 0.76), shoulderR: at(13, 0.76),
    elbowL: at(-18 - step * 5, 0.6), elbowR: at(18 - step * 5, 0.6), handL: at(-17 - step * 12, 0.45), handR: at(17 - step * 12, 0.45),
    hipL: at(-7, 0.47), hipR: at(7, 0.47), kneeL: at(-8 + step * 8, 0.25), kneeR: at(8 - step * 8, 0.25),
    footL: at(-8 + step * 13, step > 0 ? 0.03 : 0), footR: at(8 - step * 13, step < 0 ? 0.03 : 0),
  };
}

/** Gira o corpo inteiro em volta dos pés, como numa queda para o lado. */
function tilt(p: Pose, deg: number): Pose {
  const cx = (p.footL[0] + p.footR[0]) / 2;
  const cy = (p.footL[1] + p.footR[1]) / 2;
  const a = (deg * Math.PI) / 180;
  return map(p, ([x, y]) => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)]);
}

const LYING_IN_BED: Pose = {
  head: [256, 199], shoulderL: [284, 201], shoulderR: [281, 215], elbowL: [306, 199], elbowR: [303, 219], handL: [326, 203], handR: [323, 219],
  hipL: [332, 204], hipR: [330, 216], kneeL: [368, 203], kneeR: [366, 218], footL: [402, 206], footR: [400, 220],
};
const seatedOnEdge = (lean = 0): Pose => ({
  head: [408 + lean * 0.4, 184 + lean], shoulderL: [394, 206 + lean * 0.7], shoulderR: [422, 206 + lean * 0.7],
  elbowL: [386, 224 + lean * 0.4], elbowR: [430, 224 + lean * 0.4], handL: [391, 240], handR: [425, 240],
  hipL: [400, 238], hipR: [416, 238], kneeL: [396, 262], kneeR: [420, 262], footL: [396, 290], footR: [420, 290],
});
const SITTING_IN_BED: Pose = {
  head: [318, 160], shoulderL: [306, 182], shoulderR: [330, 182], elbowL: [300, 198], elbowR: [337, 198], handL: [310, 210], handR: [340, 208],
  hipL: [309, 212], hipR: [326, 213], kneeL: [344, 200], kneeR: [350, 210], footL: [374, 214], footR: [376, 222],
};
const seatedOnFloor = (x: number, y: number): Pose => ({
  head: [x, y - 58], shoulderL: [x - 13, y - 38], shoulderR: [x + 12, y - 37], elbowL: [x - 21, y - 20], elbowR: [x + 20, y - 20], handL: [x - 24, y - 2], handR: [x + 32, y - 10],
  hipL: [x - 7, y - 6], hipR: [x + 7, y - 4], kneeL: [x + 30, y - 15], kneeR: [x + 34, y - 3], footL: [x + 60, y - 4], footR: [x + 64, y + 4],
});

type Key = [t: number, pose: Pose];

/** Caminhada de A a B: uma passada a cada meio segundo. */
function walk(t0: number, t1: number, a: Point, b: Point): Key[] {
  const n = Math.max(2, Math.round((t1 - t0) / 0.5));
  return Array.from({ length: n + 1 }, (_, i) => {
    const k = i / n;
    const step = i === 0 || i === n ? 0 : i % 2 ? 1 : -1;
    return [t0 + (t1 - t0) * k, stand(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, step)] as Key;
  });
}

const SPOT: Record<ReplayKind, Point> = { quarto: [300, 314], corredor: [310, 312], convivencia: [196, 334] };

function script(event: ReplayEvent, kind: ReplayKind): Key[] {
  const [x, y] = SPOT[kind];
  switch (event) {
    case 'fall': {
      const before: Key[] = kind === 'quarto'
        ? [[-15, seatedOnEdge()], [-9, seatedOnEdge(6)], [-7.5, stand(408, 304)], ...walk(-7, -1.6, [408, 304], [x, y])]
        : [[-15, stand(x + 60, y - 20)], ...walk(-6, -1.6, [x + 60, y - 20], [x, y])];
      const up = stand(x, y);
      const down = tilt(up, 85);
      // Depois da queda o corpo fica no chão; só um braço se mexe, para não parecer imagem parada.
      const arm = (dx: number, dy: number): Pose => ({ ...down, elbowR: [down.elbowR[0] + dx / 2, down.elbowR[1] + dy / 2], handR: [down.handR[0] + dx, down.handR[1] + dy] });
      return [...before, [-1.2, tilt(up, 8)], [-0.8, tilt(up, 28)], [-0.5, tilt(up, 56)], [-0.3, down], [0, down], [3, arm(0, 0)], [4.5, arm(14, -8)], [6, arm(4, 2)], [10, arm(4, 2)], [11.5, arm(18, -6)], [15, arm(8, 0)]];
    }
    case 'person_on_floor': {
      const low = seatedOnFloor(x, y);
      return [...walk(-15, -9, [x + 90, y - 24], [x, y]), [-8, mix(stand(x, y), low, 0.35)], [-6.5, low], [0, low], [5, { ...low, handR: [low.handR[0] + 10, low.handR[1] - 12] }], [8, low], [15, low]];
    }
    case 'bed_edge':
      return [[-15, LYING_IN_BED], [-7, LYING_IN_BED], [-5, mix(LYING_IN_BED, seatedOnEdge(), 0.55)], [-3.2, seatedOnEdge()], [0, seatedOnEdge(3)], [5, seatedOnEdge(10)], [9, seatedOnEdge(2)], [12, seatedOnEdge(12)], [15, seatedOnEdge(8)]];
    case 'bed_exit':
      return [[-15, LYING_IN_BED], [-11, LYING_IN_BED], [-9, mix(LYING_IN_BED, seatedOnEdge(), 0.55)], [-7.4, seatedOnEdge()], [-3, seatedOnEdge(8)], [-1.4, stand(410, 306)], [0.6, stand(410, 306)], ...walk(1, 8, [410, 306], [556, 292]), [15, stand(556, 292)]];
    case 'bed_stand': {
      const on = (dx: number) => stand(336 + dx, 218, 0, 104);
      return [[-15, SITTING_IN_BED], [-6, SITTING_IN_BED], [-4.6, mix(SITTING_IN_BED, on(0), 0.4)], [-3.2, on(0)], [0, on(3)], [4, on(-4)], [8, on(4)], [12, on(-2)], [15, on(2)]];
    }
    case 'no_motion': {
      const [px, py]: Point = kind === 'quarto' ? [453, 310] : kind === 'corredor' ? [322, 300] : [121, 284];
      return [[-15, stand(px, py)], [15, stand(px, py)]];
    }
  }
}

const ease = (k: number) => k * k * (3 - 2 * k);
const round = (v: number) => Math.round(v * 1e4) / 1e4;

/** Movimento sintético para um alerta de laboratório. Mesma entrada, mesmo replay. */
export function simulatedClip(event: ReplayEvent, kind: ReplayKind): ReplayClip {
  const keys = script(event, kind);
  const frames: Pose[] = [];
  let i = 0;
  for (let f = 0; f <= (REPLAY_BEFORE_S + REPLAY_AFTER_S) * FPS; f++) {
    const t = -REPLAY_BEFORE_S + f / FPS;
    while (i < keys.length - 2 && t >= keys[i + 1][0]) i++;
    const [ta, a] = keys[i];
    const [tb, b] = keys[i + 1];
    const k = Math.min(1, Math.max(0, (t - ta) / (tb - ta || 1)));
    frames.push(map(mix(a, b, ease(k)), ([x, y]) => [round(x / W), round(y / H)]));
  }
  return { from: -REPLAY_BEFORE_S, to: REPLAY_AFTER_S, fps: FPS, frames, simulated: true };
}

/** Postura no instante t, interpolada entre os dois quadros vizinhos e presa às pontas do trecho. */
export function poseAt(clip: ReplayClip, t: number): Pose {
  const f = Math.min(clip.frames.length - 1, Math.max(0, (t - clip.from) * clip.fps));
  const i = Math.floor(f);
  const next = clip.frames[Math.min(clip.frames.length - 1, i + 1)];
  return mix(clip.frames[i], next, f - i);
}

/** Até onde o replay já existe: os segundos depois do alerta só aparecem quando acontecem. */
export const availableUntil = (clip: ReplayClip, detectedAt: number, now: number) =>
  Math.min(clip.to, Math.max(0, Math.floor((now - detectedAt) / 1000)));
