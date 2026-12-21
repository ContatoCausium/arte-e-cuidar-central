import { useEffect, useId, useState, type ReactNode } from 'react';

/**
 * Imagem de câmera SIMULADA: cena desenhada em SVG, sem nenhuma pessoa real.
 * Serve para mostrar como a Central vai parecer com vídeo. Banheiro nunca tem cena.
 * Pessoas são manequins abstratos (formas), nunca rostos.
 */
export type SceneKind = 'quarto' | 'corredor' | 'convivencia' | 'outro' | 'banheiro';
export type FeedState = 'live' | 'frozen' | 'nosignal';
export type SceneEvent = 'fall' | 'person_on_floor' | 'bed_stand' | 'bed_exit' | 'bed_edge' | 'no_motion' | null;
const EVENT_ARIA: Record<Exclude<SceneEvent, null>, string> = { fall: 'pessoa caída no chão', person_on_floor: 'pessoa sentada no chão', bed_stand: 'pessoa em pé sobre a cama', bed_exit: 'pessoa em pé ao lado do leito', bed_edge: 'pessoa sentada na beira da cama', no_motion: 'pessoa parada' };

const W = 640;
const H = 360;

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** A cena é espelhada em metade das câmeras para não parecerem todas iguais. */
// eslint-disable-next-line react-refresh/only-export-components
export const sceneMirrored = (code: string, kind: SceneKind) => kind !== 'corredor' && (hash(code) & 1) === 1;
/** Camas da cena desenhada (coordenadas 0–1), para sugerir as zonas iniciais. */
// eslint-disable-next-line react-refresh/only-export-components
export function sceneBeds(code: string, kind: SceneKind): [number, number, number, number][] {
  if (kind !== 'quarto') return [];
  const h = hash(code);
  const beds: [number, number, number, number][] = [[212 / 640, 184 / 360, 230 / 640, 70 / 360]];
  if ((h >> 3) % 3 === 0) beds.push([34 / 640, 260 / 360, 230 / 640, 72 / 360]);
  return sceneMirrored(code, kind) ? beds.map(([x, y, w, hh]) => [1 - x - w, y, w, hh]) : beds;
}

/** Hora local de Brasília (UTC−3) para decidir modo noturno infravermelho. */
const brtHour = (t: number) => new Date(t - 3 * 3_600_000).getUTCHours();
const isNight = (t: number) => { const h = brtHour(t); return h >= 19 || h < 6; };

function useClock(on: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [on]);
  return now;
}

const pad = (n: number) => String(n).padStart(2, '0');
function stamp(t: number) {
  const d = new Date(t - 3 * 3_600_000);
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

export function CameraView({ code, kind, state = 'live', at, event = null, score, label, size = 'md', note, replay }: {
  code: string;
  kind: SceneKind;
  state?: FeedState;
  /** Horário do quadro. Sem valor, mostra o relógio ao vivo. */
  at?: number;
  event?: SceneEvent;
  /** Mostra a caixa do modelo em volta da pessoa, com o score. */
  score?: number;
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  note?: string;
  /** Boneco do replay, em coordenadas da cena (640 × 360), no lugar da pessoa desenhada. */
  replay?: ReactNode;
}) {
  const live = state === 'live' && at === undefined;
  const now = useClock(live);
  const t = at ?? now;
  const night = isNight(t);
  const uid = useId().replace(/:/g, '');
  const h = hash(code);
  const mirror = sceneMirrored(code, kind);
  const sleeping = night && kind === 'quarto' && !event && !replay;
  const aria = kind === 'banheiro'
    ? 'Banheiro: sem câmera por privacidade'
    : `${replay ? 'Replay com boneco' : 'Imagem simulada'} da câmera ${code}${state === 'frozen' ? ', último quadro antes de perder a imagem' : state === 'nosignal' ? ', sem sinal' : ''}${event ? `, ${EVENT_ARIA[event]}` : ''}`;

  if (kind === 'banheiro') {
    return (
      <div className={`cam cam--${size} cam--blocked`} role="img" aria-label={aria}>
        <div className="cam__msg"><strong>Sem câmera</strong><span>Banheiro bloqueado por privacidade</span></div>
      </div>
    );
  }

  return (
    <div className={`cam cam--${size}${night ? ' is-night' : ''} is-${state}`} role="img" aria-label={aria}>
      {state === 'nosignal' ? (
        <svg viewBox={`0 0 ${W} ${H}`} className="cam__svg" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
          <filter id={`n${uid}`}><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={h % 50} /><feColorMatrix type="saturate" values="0" /></filter>
          <rect width={W} height={H} fill="#1b1d1c" />
          <rect width={W} height={H} filter={`url(#n${uid})`} opacity=".35" />
        </svg>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} className="cam__svg" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
          <defs>
            <radialGradient id={`v${uid}`} cx="50%" cy="48%" r="70%">
              <stop offset="55%" stopColor="#000" stopOpacity="0" />
              <stop offset="100%" stopColor="#000" stopOpacity={night ? 0.7 : 0.45} />
            </radialGradient>
            <linearGradient id={`l${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fff" stopOpacity={night ? 0.04 : 0.12} />
              <stop offset="100%" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
            <filter id={`g${uid}`}><feTurbulence type="fractalNoise" baseFrequency="1.2" numOctaves="1" seed={h % 97} /><feColorMatrix type="saturate" values="0" /></filter>
          </defs>
          <g transform={mirror ? `translate(${W} 0) scale(-1 1)` : undefined}>
            {kind === 'corredor' ? <Corridor night={night} /> : kind === 'convivencia' ? <Lounge night={night} h={h} /> : <Room night={night} h={h} sleeping={sleeping} />}
            {!event && !replay && state === 'live' && !night && <Ambient kind={kind} h={h} />}
            {event && <Figure event={event} kind={kind} />}
            {replay && <><rect width={W} height={H} fill="#101815" opacity=".5" />{replay}</>}
            {event && score !== undefined && <ModelBox event={event} kind={kind} score={score} mirror={mirror} />}
          </g>
          <rect width={W} height={H} fill={`url(#l${uid})`} />
          <rect width={W} height={H} fill={`url(#v${uid})`} />
          <rect width={W} height={H} filter={`url(#g${uid})`} opacity={night ? 0.22 : 0.12} className="cam__grain" />
        </svg>
      )}

      <div className="cam__hud" aria-hidden="true">
        <span className="cam__tl">
          {state === 'live' && <span className={live ? 'cam__rec' : 'cam__rec is-still'} />}
          {code}{night && state !== 'nosignal' ? ' · IR' : ''}
        </span>
        <span className="cam__tr">{stamp(t)}</span>
        {label && <span className="cam__bl">{label}</span>}
        <span className="cam__br">SIMULAÇÃO</span>
      </div>
      {state === 'frozen' && <div className="cam__msg"><strong>Sem imagem</strong><span>{note ?? 'Último quadro recebido'}</span></div>}
      {state === 'nosignal' && <div className="cam__msg"><strong>Sem sinal medido</strong><span>{note ?? 'A câmera ainda não enviou quadros'}</span></div>}
    </div>
  );
}

/* ---------- Cenas. Coordenadas em um quarto visto do canto do teto. ---------- */

function pal(night: boolean) {
  return night
    ? { ceil: '#2a2e2c', back: '#4a504c', side: '#3b403d', floor: '#2f3431', line: '#262a28', bed: '#8d958f', sheet: '#a6ada7', blanket: '#68716b', wood: '#3c3f3b', woodTop: '#4b4f4a', win: '#1c201e', winLight: '#323833', metal: '#7c837e', fig: '#c9cfca', figShade: '#9aa29c', soft: '#5d655f', plant: '#454d47' }
    : { ceil: '#e9e4da', back: '#d9d2c4', side: '#c9c1b2', floor: '#a9997f', line: '#9a8a71', bed: '#ece8e0', sheet: '#f6f3ee', blanket: '#86a1a6', wood: '#7b6650', woodTop: '#927a61', win: '#dfe9ec', winLight: '#f4f7f6', metal: '#a7acab', fig: '#5f6a75', figShade: '#4b5560', soft: '#8b7f9c', plant: '#6f8a62' };
}

function Box({ c }: { c: ReturnType<typeof pal> }) {
  return (
    <>
      <polygon points="0,0 640,0 560,44 150,44" fill={c.ceil} />
      <polygon points="150,44 560,44 560,196 150,196" fill={c.back} />
      <polygon points="0,0 150,44 150,196 0,360" fill={c.side} />
      <polygon points="560,44 640,0 640,360 560,196" fill={c.side} opacity=".92" />
      <polygon points="150,196 560,196 640,360 0,360" fill={c.floor} />
      <g stroke={c.line} strokeWidth="1" opacity=".55">
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={150 + 410 * f} y1="196" x2={640 * f} y2="360" />)}
        <line x1="75" y1="278" x2="600" y2="278" />
        <line x1="112" y1="235" x2="580" y2="235" />
      </g>
      <line x1="150" y1="196" x2="560" y2="196" stroke={c.line} strokeWidth="2" />
    </>
  );
}

function Window({ c, x = 380, night }: { c: ReturnType<typeof pal>; x?: number; night: boolean }) {
  return (
    <g>
      <rect x={x} y="68" width="130" height="86" fill={c.win} stroke={c.wood} strokeWidth="4" />
      <line x1={x + 65} y1="68" x2={x + 65} y2="154" stroke={c.wood} strokeWidth="3" />
      <line x1={x} y1="111" x2={x + 130} y2="111" stroke={c.wood} strokeWidth="3" />
      {!night && <polygon points={`${x},154 ${x + 130},154 ${x + 190},300 ${x - 40},300`} fill={c.winLight} opacity=".16" />}
      <rect x={x - 14} y="60" width="18" height="102" fill={c.soft} opacity=".55" />
      <rect x={x + 126} y="60" width="18" height="102" fill={c.soft} opacity=".55" />
    </g>
  );
}

function Bed({ c, x, y, sleeping }: { c: ReturnType<typeof pal>; x: number; y: number; sleeping: boolean }) {
  // Cama encostada na parede do fundo, cabeceira à esquerda.
  return (
    <g>
      <rect x={x - 8} y={y - 64} width="14" height="84" rx="3" fill={c.wood} />
      <polygon points={`${x},${y} ${x + 190},${y} ${x + 214},${y + 46} ${x - 10},${y + 46}`} fill={c.bed} />
      <polygon points={`${x - 10},${y + 46} ${x + 214},${y + 46} ${x + 214},${y + 66} ${x - 10},${y + 66}`} fill={c.metal} />
      <ellipse cx={x + 30} cy={y + 16} rx="26" ry="11" fill={c.sheet} />
      <polygon points={`${x + 62},${y + 2} ${x + 190},${y + 2} ${x + 214},${y + 46} ${x + 56},${y + 46}`} fill={c.blanket} />
      {sleeping && (
        <g>
          <circle cx={x + 32} cy={y + 12} r="10" fill={c.figShade} />
          <path d={`M${x + 58},${y + 30} q40,-26 110,-8 l16,24 h-130 z`} fill={c.blanket} stroke={c.figShade} strokeOpacity=".35" />
        </g>
      )}
      <line x1={x - 4} y1={y + 66} x2={x - 4} y2={y + 80} stroke={c.metal} strokeWidth="4" />
      <line x1={x + 208} y1={y + 66} x2={x + 208} y2={y + 80} stroke={c.metal} strokeWidth="4" />
    </g>
  );
}

function Room({ night, h, sleeping }: { night: boolean; h: number; sleeping: boolean }) {
  const c = pal(night);
  const twoBeds = (h >> 3) % 3 === 0;
  return (
    <g>
      <Box c={c} />
      <Window c={c} night={night} />
      {/* porta na parede da direita */}
      <polygon points="584,86 622,66 622,262 584,226" fill={c.wood} opacity=".8" />
      <circle cx="590" cy="160" r="3" fill={c.metal} />
      {/* criado-mudo e cadeira */}
      <rect x="168" y="160" width="40" height="44" fill={c.wood} />
      <rect x="168" y="156" width="40" height="6" fill={c.woodTop} />
      <Bed c={c} x={222} y={186} sleeping={sleeping} />
      {twoBeds && <Bed c={c} x={44} y={262} sleeping={sleeping && (h & 4) === 4} />}
      {!twoBeds && (
        <g>
          <rect x="470" y="236" width="56" height="12" rx="3" fill={c.soft} />
          <rect x="474" y="196" width="48" height="42" rx="6" fill={c.soft} opacity=".85" />
          <line x1="476" y1="248" x2="476" y2="272" stroke={c.wood} strokeWidth="4" />
          <line x1="520" y1="248" x2="520" y2="272" stroke={c.wood} strokeWidth="4" />
        </g>
      )}
      {/* luz de vigília */}
      {night && <circle cx="188" cy="150" r="18" fill="#fff" opacity=".06" />}
    </g>
  );
}

function Lounge({ night, h }: { night: boolean; h: number }) {
  const c = pal(night);
  return (
    <g>
      <Box c={c} />
      <Window c={c} x={200} night={night} />
      {/* TV na parede da direita */}
      <polygon points="574,92 612,76 612,150 574,160" fill="#1a1c1b" />
      {/* sofá encostado no fundo */}
      <rect x="350" y="150" width="170" height="40" rx="8" fill={c.soft} />
      <rect x="342" y="172" width="186" height="34" rx="8" fill={c.soft} opacity=".9" />
      <rect x="342" y="166" width="16" height="40" rx="6" fill={c.figShade} opacity=".25" />
      <rect x="512" y="166" width="16" height="40" rx="6" fill={c.figShade} opacity=".25" />
      {/* poltronas */}
      <g>
        <rect x="70" y="236" width="80" height="54" rx="10" fill={c.soft} opacity=".95" />
        <rect x="76" y="210" width="68" height="34" rx="8" fill={c.soft} />
      </g>
      {(h & 2) === 2 && (
        <g>
          <rect x="470" y="262" width="84" height="56" rx="10" fill={c.soft} opacity=".95" />
          <rect x="476" y="234" width="72" height="34" rx="8" fill={c.soft} />
        </g>
      )}
      {/* mesa de centro e planta */}
      <polygon points="260,252 400,252 418,282 242,282" fill={c.woodTop} />
      <rect x="244" y="282" width="172" height="8" fill={c.wood} />
      <rect x="176" y="168" width="22" height="30" rx="3" fill={c.wood} />
      <ellipse cx="187" cy="150" rx="22" ry="26" fill={c.plant} />
    </g>
  );
}

function Corridor({ night }: { night: boolean }) {
  const c = pal(night);
  const doors = [0.12, 0.42, 0.68];
  // Ponto de fuga no centro: fundo estreito, paredes longas.
  const L = (f: number, y: number) => [260 * f, y + (90 - y) * f] as const;
  return (
    <g>
      <polygon points="0,0 640,0 380,90 260,90" fill={c.ceil} />
      <polygon points="260,90 380,90 380,190 260,190" fill={c.back} />
      <polygon points="0,0 260,90 260,190 0,360" fill={c.side} />
      <polygon points="380,90 640,0 640,360 380,190" fill={c.side} opacity=".92" />
      <polygon points="260,190 380,190 640,360 0,360" fill={c.floor} />
      <g stroke={c.line} strokeWidth="1" opacity=".5">
        <line x1="320" y1="190" x2="320" y2="360" />
        <line x1="210" y1="223" x2="430" y2="223" />
        <line x1="140" y1="269" x2="500" y2="269" />
      </g>
      {/* luminárias */}
      {[0.2, 0.5, 0.75].map((f) => (
        <rect key={f} x={320 - 70 * (1 - f)} y={4 + 80 * f} width={140 * (1 - f)} height={10 * (1 - f) + 3} fill="#fff" opacity={night ? 0.18 : 0.75} />
      ))}
      {/* portas nas paredes laterais */}
      {doors.map((f) => {
        const [x1, y1] = L(f, 70);
        const [x2, y2] = L(f + 0.14, 70);
        const bottom1 = 360 - (360 - 190) * f - 22 * (1 - f);
        const bottom2 = 360 - (360 - 190) * (f + 0.14) - 22 * (1 - f - 0.14);
        return (
          <g key={f}>
            <polygon points={`${x1},${y1} ${x2},${y2} ${x2},${bottom2} ${x1},${bottom1}`} fill={c.wood} opacity=".75" />
            <polygon points={`${640 - x1},${y1} ${640 - x2},${y2} ${640 - x2},${bottom2} ${640 - x1},${bottom1}`} fill={c.wood} opacity=".75" />
          </g>
        );
      })}
      {/* corrimão */}
      <line x1="0" y1="250" x2="260" y2="166" stroke={c.metal} strokeWidth="4" />
      <line x1="640" y1="250" x2="380" y2="166" stroke={c.metal} strokeWidth="4" />
    </g>
  );
}

/** Onde fica a pessoa em cada evento (para desenhar e para a caixa do modelo). */
function spot(event: Exclude<SceneEvent, null>, kind: SceneKind) {
  if (kind === 'corredor') return event === 'fall' ? { x: 250, y: 280, w: 150, h: 46 } : { x: 300, y: 190, w: 44, h: 110 };
  if (event === 'fall') return { x: 250, y: 286, w: 160, h: 46 };
  if (event === 'person_on_floor') return { x: 300, y: 262, w: 70, h: 64 };
  if (event === 'bed_stand') return { x: 336, y: 108, w: 44, h: 112 };
  if (event === 'bed_exit') return { x: 392, y: 212, w: 46, h: 112 };
  if (event === 'bed_edge') return { x: 380, y: 196, w: 58, h: 96 };
  return kind === 'convivencia' ? { x: 96, y: 196, w: 50, h: 86 } : { x: 430, y: 206, w: 46, h: 104 };
}

function Figure({ event, kind }: { event: Exclude<SceneEvent, null>; kind: SceneKind }) {
  const s = spot(event, kind);
  const fill = 'var(--cam-fig, #5f6a75)';
  if (event === 'fall') {
    // deitada no chão: corpo horizontal, cabeça à direita, braço solto
    return (
      <g className="cam__fig">
        <ellipse cx={s.x + s.w / 2} cy={s.y + s.h - 4} rx={s.w / 2 + 6} ry="8" fill="#000" opacity=".18" />
        <rect x={s.x + 8} y={s.y + 14} width={s.w - 42} height="24" rx="12" fill={fill} />
        <circle cx={s.x + s.w - 20} cy={s.y + 24} r="14" fill={fill} />
        <rect x={s.x + 40} y={s.y + 32} width="46" height="10" rx="5" fill={fill} transform={`rotate(18 ${s.x + 40} ${s.y + 32})`} />
      </g>
    );
  }
  if (event === 'person_on_floor') {
    // sentada no chão, encostada, pernas estendidas
    return (
      <g className="cam__fig">
        <ellipse cx={s.x + 38} cy={s.y + s.h - 2} rx="44" ry="7" fill="#000" opacity=".18" />
        <circle cx={s.x + 16} cy={s.y + 12} r="12" fill={fill} />
        <rect x={s.x + 2} y={s.y + 24} width="28" height="34" rx="12" fill={fill} />
        <rect x={s.x + 20} y={s.y + 48} width={s.w - 18} height="12" rx="6" fill={fill} />
      </g>
    );
  }
  if (event === 'bed_stand') {
    // em pé sobre o colchão
    return (
      <g className="cam__fig">
        <circle cx={s.x + s.w / 2} cy={s.y + 12} r="11" fill={fill} />
        <rect x={s.x + s.w / 2 - 15} y={s.y + 25} width="30" height="48" rx="13" fill={fill} />
        <rect x={s.x + s.w / 2 - 13} y={s.y + 66} width="11" height={s.h - 66} rx="5" fill={fill} />
        <rect x={s.x + s.w / 2 + 2} y={s.y + 66} width="11" height={s.h - 66} rx="5" fill={fill} />
      </g>
    );
  }
  if (event === 'bed_edge') {
    // sentada na beira da cama, pernas para fora
    return (
      <g className="cam__fig">
        <circle cx={s.x + 28} cy={s.y + 14} r="13" fill={fill} />
        <rect x={s.x + 12} y={s.y + 28} width="34" height="44" rx="14" fill={fill} />
        <rect x={s.x + 18} y={s.y + 64} width="12" height="32" rx="6" fill={fill} />
        <rect x={s.x + 32} y={s.y + 64} width="12" height="32" rx="6" fill={fill} />
      </g>
    );
  }
  // em pé: parada, ou já fora do leito
  return (
    <g className="cam__fig">
      <ellipse cx={s.x + s.w / 2} cy={s.y + s.h} rx={s.w / 2} ry="5" fill="#000" opacity=".18" />
      <circle cx={s.x + s.w / 2} cy={s.y + 12} r="11" fill={fill} />
      <rect x={s.x + s.w / 2 - 15} y={s.y + 25} width="30" height="46" rx="13" fill={fill} />
      <rect x={s.x + s.w / 2 - 13} y={s.y + 64} width="11" height={s.h - 64} rx="5" fill={fill} />
      <rect x={s.x + s.w / 2 + 2} y={s.y + 64} width="11" height={s.h - 64} rx="5" fill={fill} />
    </g>
  );
}

function ModelBox({ event, kind, score, mirror }: { event: Exclude<SceneEvent, null>; kind: SceneKind; score: number; mirror: boolean }) {
  const s = spot(event, kind);
  const pad = 8;
  const label = score.toLocaleString('pt-BR', { minimumFractionDigits: 2 });
  return (
    <g>
      <rect x={s.x - pad} y={s.y - pad} width={s.w + pad * 2} height={s.h + pad * 2} fill="none" stroke="#f2c46b" strokeWidth="2.5" />
      <g transform={mirror ? `translate(${2 * (s.x - pad) + 46} 0) scale(-1 1)` : undefined}>
        <rect x={s.x - pad - 1.25} y={s.y - pad - 20} width="46" height="20" fill="#f2c46b" />
        <text x={s.x - pad + 6} y={s.y - pad - 6} fontFamily="IBM Plex Mono, monospace" fontSize="12" fill="#1d1d1b">{label}</text>
      </g>
    </g>
  );
}

/** Movimento de rotina durante o dia, para a cena não parecer vazia. Sempre manequim, nunca rosto. */
function Ambient({ kind, h }: { kind: SceneKind; h: number }) {
  const fill = 'var(--cam-fig, #5f6a75)';
  const seated = (x: number, y: number) => (
    <g key={`${x}-${y}`} className="cam__fig">
      <circle cx={x} cy={y} r="11" fill={fill} />
      <rect x={x - 14} y={y + 12} width="28" height="34" rx="12" fill={fill} />
      <rect x={x - 12} y={y + 40} width="26" height="11" rx="5" fill={fill} />
    </g>
  );
  if (kind === 'convivencia') return <>{seated(400, 134)}{(h & 8) === 8 && seated(468, 134)}{(h & 2) === 2 && seated(512, 220)}</>;
  if (kind === 'quarto' && (h >> 3) % 3 !== 0 && (h & 16) === 16) return seated(498, 180);
  if (kind === 'corredor' && (h & 4) === 4) {
    return (
      <g className="cam__fig">
        <circle cx="352" cy="150" r="6" fill={fill} />
        <rect x="345" y="157" width="14" height="22" rx="6" fill={fill} />
        <rect x="346" y="176" width="5" height="16" rx="2" fill={fill} />
        <rect x="353" y="176" width="5" height="16" rx="2" fill={fill} />
      </g>
    );
  }
  return null;
}
