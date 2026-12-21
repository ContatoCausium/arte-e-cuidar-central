import { ROLE_PRESET, type Access, type Module, type Role, type User } from '../domain/access';
import type { Device } from '../domain/devices';
import type { VendorPreset } from '../domain/rtsp';
import type { EnvKind, PrivacyGate, RegEnv, RegUnit } from '../domain/registry';
import type { ActionKind, EventType, Incident, IncidentStatus, Room, Severity, TimelineEntry, Unit } from '../domain/types';

/** Conversão entre as linhas do banco e os tipos da interface. Nada aqui fala com a rede. */

export interface MembershipRow {
  user_id: string; organization_id: string; role: string; display_name: string;
  unit_ids: string[] | null; modules: Record<string, string>; status: string;
}
export interface UnitRow { id: string; code: string; name: string; address: string; phone: string; status: string; created_at: string }
export interface EnvRow { id: string; unit_id: string; name: string; kind: EnvKind; beds: number; privacy: PrivacyGate; status: string }
export interface DeviceRow {
  id: string; unit_id: string; environment_id: string | null; code: string; kind: Device['kind']; vendor: string; model: string;
  source: Device['source']; host: string | null; rtsp_port: number | null; recorder_id: string | null; channel: number | null;
  stream: 'main' | 'sub'; rtsp_path: string | null; credential_ref: string | null; fps_target: number; zones: Device['zones'] | null;
  health: Device['health']; last_frame_at: string | null; last_heartbeat_at: string | null; fps: number | null; created_at: string;
}
export interface IncidentRow {
  id: string; unit_id: string; environment_id: string | null; device_id: string | null; type: EventType; severity: Severity;
  status: IncidentStatus; assignee: string | null; detected_at: string; score: number | null; model: string; simulated: boolean; version: number;
}
export interface EventRow { id: number; incident_id: string; at: string; actor: string | null; actor_name: string; action: string; note: string | null }

const ROLE: Record<string, Role> = { owner: 'owner', admin: 'admin', gestor: 'gestor', supervisor: 'supervisor', operator: 'operador', auditor: 'auditor' };
const ACCESS: Record<string, Access> = { edit: 'editar', view: 'ver' };

export function toUser(m: MembershipRow, email: string): User {
  const role = ROLE[m.role] ?? 'operador';
  const modules = role === 'owner'
    ? ROLE_PRESET.owner.modules
    : (Object.fromEntries(Object.keys(ROLE_PRESET.owner.modules).map((k) => [k, ACCESS[m.modules?.[k]] ?? 'nenhum'])) as Record<Module, Access>);
  return {
    id: m.user_id, name: m.display_name, email, role, unitIds: m.unit_ids, modules,
    status: m.status === 'ativo' ? 'ativo' : m.status === 'convidado' ? 'convidado' : 'desativado', history: [],
  };
}

const ts = (s: string | null) => (s ? Date.parse(s) : null);

export const toRegUnit = (u: UnitRow): RegUnit => ({
  id: u.id, code: u.code, name: u.name, address: u.address, phone: u.phone, status: u.status === 'inativo' ? 'inativo' : 'ativo',
  history: [{ at: Date.parse(u.created_at), actor: 'Sistema', text: 'Unidade cadastrada' }],
});

export const toRegEnv = (e: EnvRow, cameras: string[]): RegEnv => ({
  id: e.id, unitId: e.unit_id, name: e.name, kind: e.kind, beds: e.beds, cameras, privacy: e.privacy, status: e.status === 'inativo' ? 'inativo' : 'ativo',
});

export const toUnit = (u: UnitRow): Unit => ({ id: u.id, name: u.name, code: u.code });

export function toRoom(e: EnvRow, unit: UnitRow | undefined, cameraCode: string | undefined): Room {
  const kind = e.kind === 'quarto' || e.kind === 'corredor' ? e.kind : 'convivencia';
  return { id: e.id, unitId: e.unit_id, name: e.name, kind, cameraCode: cameraCode ?? '—', authorizedResidents: [], unitPhone: unit?.phone ?? '' };
}

function presetOf(r: DeviceRow): VendorPreset {
  if (r.rtsp_path?.startsWith('/cam/realmonitor')) return 'intelbras';
  if (r.rtsp_path?.startsWith('/Streaming/Channels')) return 'hikvision';
  return 'outro';
}

export function toDevice(r: DeviceRow): Device {
  const created = Date.parse(r.created_at);
  const preset = presetOf(r);
  return {
    id: r.id, code: r.code, kind: r.kind, unitId: r.unit_id, envId: r.environment_id, vendor: r.vendor, model: r.model, firmware: '',
    source: r.source, recorderId: r.recorder_id, channel: r.channel, codec: 'H.264', resolution: r.stream === 'main' ? 'principal' : '640×480',
    fpsTarget: r.fps_target, health: r.health, lastFrameAt: ts(r.last_frame_at), lastHeartbeatAt: ts(r.last_heartbeat_at),
    fps: r.fps === null ? null : Number(r.fps), bitrateKbps: null, droppedPct: null,
    // Histórico por hora ainda não é guardado no banco: só o estado atual.
    hours: Array.from({ length: 24 }, (_, i) => (i === 23 && r.health !== 'unknown' ? r.health : null)),
    episodes: [], maintenance: null, installedAt: created,
    history: [{ at: created, actor: 'Sistema', text: 'Cadastrada no banco' }],
    conn: r.host ? {
      preset, host: r.host, rtspPort: r.rtsp_port ?? 554, stream: r.stream, credentialRef: r.credential_ref ?? '',
      ...(preset === 'outro' && r.rtsp_path ? { customPath: r.rtsp_path } : {}),
    } : undefined,
    zones: r.zones ?? undefined,
  };
}

const KNOWN: ActionKind[] = ['assign', 'confirm', 'false_alarm', 'escalate', 'resolve', 'note', 'call', 'reassign', 'arrive'];
const TEXT: Record<string, (a: string) => string> = {
  detected: () => 'Evento detectado pelo modelo', assign: (a) => `Assumido por ${a}`, confirm: () => 'Evento confirmado pela evidência',
  false_alarm: () => 'Marcado como falso alerta', escalate: () => 'Unidade acionada: contato confirmado', resolve: () => 'Resolvido',
  note: () => 'Nota registrada', call: () => 'Tentativa de contato com a unidade, sem resposta', arrive: () => 'Equipe da unidade chegou ao ambiente',
};

export function toIncident(r: IncidentRow, events: EventRow[], me: { id: string; name: string }, seen: boolean): Incident {
  const timeline: TimelineEntry[] = events.map((e) => ({
    at: Date.parse(e.at),
    kind: e.action === 'detected' ? 'detected' : KNOWN.includes(e.action as ActionKind) ? (e.action as ActionKind) : 'note',
    actor: e.actor_name,
    text: e.action === 'detected' && e.note?.startsWith('Alerta de teste') ? 'Alerta de teste criado' : (TEXT[e.action]?.(e.actor_name) ?? e.action),
    note: e.action === 'detected' ? undefined : e.note ?? undefined,
  }));
  if (!timeline.length) timeline.push({ at: Date.parse(r.detected_at), kind: 'detected', actor: 'Sistema', text: 'Evento detectado pelo modelo' });
  const assignEvent = [...events].reverse().find((e) => e.action === 'assign');
  const assignee = r.assignee === null ? null : r.assignee === me.id ? me.name : assignEvent?.actor_name ?? 'Outra pessoa';
  return {
    id: r.id, type: r.type, severity: r.severity, status: r.status, roomId: r.environment_id ?? '', unitId: r.unit_id,
    detectedAt: Date.parse(r.detected_at), assignee, seen, score: r.score === null ? null : Number(r.score), model: r.model,
    simulated: r.simulated, version: r.version, timeline,
  };
}
