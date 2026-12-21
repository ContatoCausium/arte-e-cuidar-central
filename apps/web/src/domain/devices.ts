import { hostError, type VendorPreset } from './rtsp';
import { ROOMS, UNITS } from './seed';
import { rng } from './simulator';

/**
 * Dispositivos e saúde de câmeras (PRD §6.6). Tudo sintético.
 * Estado é calculado a partir de sinais (heartbeat, último quadro); cadastro nunca vira "online".
 * Manutenção é intenção administrativa e não esconde indisponibilidade.
 */

export type DeviceKind = 'CAMERA' | 'DVR' | 'NVR' | 'EDGE';
export type Health = 'online' | 'unstable' | 'offline' | 'unknown';
export type Source = 'DIRECT_IP' | 'RECORDER_CHANNEL';

export interface Episode { state: Exclude<Health, 'online'>; start: number; end: number | null }
export interface Maintenance { from: number; until: number; owner: string; reason: string }

export interface Device {
  id: string;
  code: string;
  kind: DeviceKind;
  unitId: string;
  envId: string | null;
  vendor: string;
  model: string;
  firmware: string;
  source: Source | null;
  recorderId: string | null;
  channel: number | null;
  codec: string;
  resolution: string;
  fpsTarget: number;
  health: Health;
  lastFrameAt: number | null;
  lastHeartbeatAt: number | null;
  fps: number | null;
  bitrateKbps: number | null;
  droppedPct: number | null;
  /** 24 horas mais recentes, da mais antiga para a atual. null = sem dado medido naquela hora. */
  hours: (Health | null)[];
  episodes: Episode[];
  maintenance: Maintenance | null;
  installedAt: number | null;
  history: { at: number; actor: string; text: string }[];
  /** Conexão na rede da unidade, sem senha. Ausente nos dados de laboratório. */
  conn?: { preset: VendorPreset; host: string; rtspPort: number; stream: 'main' | 'sub'; credentialRef: string; customPath?: string };
  /** Zonas desenhadas sobre a imagem (0–1). Ausente = ainda não revisadas. */
  zones?: Zone[];
}

export type ZoneKind = 'cama' | 'piso' | 'porta' | 'exclusao';
export interface Zone { id: string; kind: ZoneKind; label: string; rect: [number, number, number, number] }
export const ZONE_LABEL: Record<ZoneKind, string> = { cama: 'Cama', piso: 'Área de piso', porta: 'Porta', exclusao: 'Área ignorada' };
export const ZONE_HINT: Record<ZoneKind, string> = {
  cama: 'Usada para saída do leito e pessoa em pé sobre o leito.',
  piso: 'Usada para pessoa no chão e possível queda.',
  porta: 'Usada para contar passagens de ronda.',
  exclusao: 'O modelo ignora o que acontece aqui (ex.: TV, janela, espelho).',
};

export const HEALTH_LABEL: Record<Health, string> = {
  online: 'Com imagem', unstable: 'Instável', offline: 'Sem imagem', unknown: 'Sem dados',
};
export const KIND_LABEL: Record<DeviceKind, string> = { CAMERA: 'Câmera', DVR: 'Gravador DVR', NVR: 'Gravador NVR', EDGE: 'Edge' };
export const SOURCE_LABEL: Record<Source, string> = { DIRECT_IP: 'IP direto', RECORDER_CHANNEL: 'Canal do gravador' };

const MIN = 60_000;
const HOUR = 60 * MIN;

/** Disponibilidade só sobre horas medidas; horas sem dado ficam fora do denominador. */
export function availability(d: Device) {
  const measured = d.hours.filter((h): h is Health => h !== null);
  if (!measured.length) return null;
  return measured.filter((h) => h === 'online').length / measured.length;
}

export const openEpisode = (d: Device) => d.episodes.find((e) => e.end === null) ?? null;

export function seedDevices(now = Date.now()): Device[] {
  const r = rng(20261221);
  const out: Device[] = [];
  const recorders: Record<string, string> = {};

  for (const u of UNITS) {
    const isNvr = u.id === 'u-leste';
    const rec: Device = {
      id: `rec-${u.code.toLowerCase()}`, code: `${isNvr ? 'nvr' : 'dvr'}_${u.code.toLowerCase()}_01`, kind: isNvr ? 'NVR' : 'DVR',
      unitId: u.id, envId: null, vendor: 'Intelbras', model: isNvr ? 'NVD 1416 (a confirmar em campo)' : 'MHDX 1216 (a confirmar em campo)',
      firmware: 'a levantar', source: null, recorderId: null, channel: null, codec: 'H.264', resolution: '—', fpsTarget: 0,
      health: 'online', lastFrameAt: null, lastHeartbeatAt: now - 20_000, fps: null, bitrateKbps: null, droppedPct: null,
      hours: Array.from({ length: 24 }, () => 'online' as Health), episodes: [], maintenance: null, installedAt: null,
      history: [{ at: now - 90 * 24 * HOUR, actor: 'Sistema', text: 'Cadastrado (semente de laboratório)' }],
    };
    out.push(rec);
    recorders[u.id] = rec.id;
    out.push({
      ...rec, id: `edge-${u.code.toLowerCase()}`, code: `edge_${u.code.toLowerCase()}_01`, kind: 'EDGE', vendor: 'Mini PC (laboratório)',
      model: 'Edge de inferência', firmware: 'agente 0.3.0', codec: '—',
    });
  }

  let ch = 0;
  for (const room of ROOMS) {
    ch += 1;
    const direct = room.unitId === 'u-leste';
    const hours: (Health | null)[] = Array.from({ length: 24 }, () => (r() < 0.06 ? 'unstable' : 'online'));
    const d: Device = {
      id: `dev-${room.cameraCode}`, code: room.cameraCode, kind: 'CAMERA', unitId: room.unitId, envId: room.id,
      vendor: 'Intelbras', model: direct ? 'VIP 1130 D G2 (a confirmar)' : 'Câmera HD analógica (a confirmar)', firmware: direct ? 'a levantar' : '—',
      source: direct ? 'DIRECT_IP' : 'RECORDER_CHANNEL', recorderId: direct ? null : recorders[room.unitId], channel: direct ? null : ((ch % 8) + 1),
      codec: 'H.264', resolution: direct ? '1280×720' : '1920×1080', fpsTarget: 15,
      health: 'online', lastFrameAt: now - Math.round(r() * 4000), lastHeartbeatAt: now - Math.round(r() * 15000),
      fps: 14 + Math.round(r() * 10) / 10, bitrateKbps: 1400 + Math.round(r() * 900), droppedPct: Math.round(r() * 8) / 10,
      hours, episodes: [], maintenance: null, installedAt: now - (100 + Math.round(r() * 40)) * 24 * HOUR,
      history: [{ at: now - 90 * 24 * HOUR, actor: 'Sistema', text: 'Cadastrada (semente de laboratório)' }],
    };
    out.push(d);
  }

  const cam = (code: string) => out.find((d) => d.code === code)!;

  // Corredor B, Sul: instável agora (combina com o alerta técnico da Central).
  const cb = cam('cam_us_cb');
  Object.assign(cb, { health: 'unstable', fps: 6.2, droppedPct: 18.4, bitrateKbps: 620, lastFrameAt: now - 9000 });
  cb.hours.splice(20, 4, 'online', 'unstable', 'unstable', 'unstable');
  cb.episodes.push({ state: 'unstable', start: now - 2 * HOUR - 11 * MIN, end: null }, { state: 'unstable', start: now - 19 * HOUR, end: now - 18 * HOUR - 40 * MIN });

  // Quarto 9, Leste: sem imagem há 42 min.
  const q9 = cam('cam_ul_09');
  Object.assign(q9, { health: 'offline', fps: null, bitrateKbps: null, droppedPct: null, lastFrameAt: now - 42 * MIN, lastHeartbeatAt: now - 41 * MIN });
  q9.hours[23] = 'offline';
  q9.episodes.push({ state: 'offline', start: now - 42 * MIN, end: null }, { state: 'offline', start: now - 26 * HOUR, end: now - 25 * HOUR - 32 * MIN });

  // Convivência, Oeste: em manutenção programada, e sem sinal medido desde então.
  const cv = cam('cam_uo_cv1');
  Object.assign(cv, { health: 'unknown', fps: null, bitrateKbps: null, droppedPct: null, lastFrameAt: now - 5 * HOUR, lastHeartbeatAt: null });
  cv.hours.splice(19, 5, null, null, null, null, null);
  cv.episodes.push({ state: 'unknown', start: now - 5 * HOUR, end: null });
  cv.maintenance = { from: now - 5 * HOUR, until: now + 3 * HOUR, owner: 'TI da rede (sintético)', reason: 'Troca de cabo e reposicionamento' };

  return out;
}

export interface DeviceInput {
  code: string; unitId: string; envId: string; vendor: string; model: string; firmware: string;
  source: Source; recorderId: string | null; channel: number | null; codec: string; resolution: string; fpsTarget: number;
  conn?: Device['conn'];
}

export function validateDevice(devices: Device[], input: DeviceInput, envKind: string | undefined) {
  const e: Record<string, string> = {};
  if (!/^cam_[a-z0-9_]{2,24}$/.test(input.code)) e.code = 'Use o formato cam_un_14.';
  else if (devices.some((d) => d.code === input.code)) e.code = 'Já existe um dispositivo com este código.';
  if (!input.envId) e.envId = 'Escolha o ambiente.';
  else if (envKind === 'banheiro') e.envId = 'Câmera em banheiro está bloqueada até aprovação específica de privacidade.';
  if (!input.vendor.trim()) e.vendor = 'Informe o fabricante.';
  if (!input.model.trim()) e.model = 'Informe o modelo.';
  if (input.source === 'RECORDER_CHANNEL') {
    if (!input.recorderId && !input.conn) e.recorderId = 'Escolha o gravador.';
    if (!input.channel || input.channel < 1 || input.channel > 64) e.channel = 'Canal de 1 a 64.';
    else if (input.recorderId && devices.some((d) => d.recorderId === input.recorderId && d.channel === input.channel)) e.channel = 'Este canal já está em uso no gravador.';
  }
  if (!(input.fpsTarget >= 1 && input.fpsTarget <= 30)) e.fpsTarget = 'FPS de 1 a 30.';
  if (input.conn) {
    const he = hostError(input.conn.host);
    if (he) e.host = he;
    if (!(input.conn.rtspPort >= 1 && input.conn.rtspPort <= 65535)) e.rtspPort = 'Porta de 1 a 65535 (padrão 554).';
    if (!/^[a-z0-9_]{3,40}$/.test(input.conn.credentialRef)) e.credentialRef = 'Use letras minúsculas, números e _ (ex.: gravador_norte).';
    if (input.conn.preset === 'outro' && !(input.conn.customPath ?? '').trim()) e.customPath = 'Informe o caminho do stream.';
  }
  return e;
}

export function createDevice(input: DeviceInput, actor: string, at: number): Device {
  return {
    id: `dev-${input.code}-${at.toString(36)}`, kind: 'CAMERA', ...input, vendor: input.vendor.trim(), model: input.model.trim(), firmware: input.firmware.trim(),
    recorderId: input.source === 'RECORDER_CHANNEL' ? input.recorderId : null, channel: input.source === 'RECORDER_CHANNEL' ? input.channel : null,
    // Recém-cadastrada: sem nenhum sinal recebido ainda. Não é "online".
    health: 'unknown', lastFrameAt: null, lastHeartbeatAt: null, fps: null, bitrateKbps: null, droppedPct: null,
    hours: Array.from({ length: 24 }, () => null), episodes: [], maintenance: null, installedAt: at,
    history: [{ at, actor, text: 'Cadastrada; aguardando primeiro sinal do edge' }],
  };
}
