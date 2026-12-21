import { ROOMS, UNITS } from './seed';

/**
 * Cadastro de unidades, ambientes e residentes (PRD §6.5).
 * Regras puras e testáveis; a API vai repetir todas no servidor.
 * Nada é apagado: desativar preserva o histórico.
 */

export type EnvKind = 'quarto' | 'banheiro' | 'convivencia' | 'corredor' | 'outro';
export type PrivacyGate = 'aprovado' | 'pendente' | 'bloqueado';
export type RecordStatus = 'ativo' | 'inativo';

export interface HistoryEntry { at: number; actor: string; text: string }

export interface RegUnit {
  id: string;
  code: string;
  name: string;
  address: string;
  phone: string;
  status: RecordStatus;
  history: HistoryEntry[];
}

export interface RegEnv {
  id: string;
  unitId: string;
  name: string;
  kind: EnvKind;
  beds: number;
  cameras: string[];
  privacy: PrivacyGate;
  status: RecordStatus;
}

export interface Placement { envId: string; bed: number | null; from: number; to: number | null }

export interface RegResident {
  id: string;
  /** Nome autorizado e mínimo. Nunca nome completo sem necessidade. */
  name: string;
  externalRef: string;
  unitId: string;
  status: RecordStatus;
  placements: Placement[];
  history: HistoryEntry[];
}

export interface Registry { units: RegUnit[]; envs: RegEnv[]; residents: RegResident[] }

export const ENV_KIND_LABEL: Record<EnvKind, string> = {
  quarto: 'Quarto', banheiro: 'Banheiro', convivencia: 'Convivência', corredor: 'Corredor', outro: 'Outro',
};
export const PRIVACY_LABEL: Record<PrivacyGate, string> = {
  aprovado: 'Aprovado', pendente: 'Aguardando aprovação', bloqueado: 'Bloqueado',
};

/** Banheiro nasce bloqueado e não pode receber leito nem câmera nesta fase (PRD §12). */
export const defaultPrivacy = (kind: EnvKind): PrivacyGate => (kind === 'banheiro' ? 'bloqueado' : 'pendente');

export class RegistryError extends Error {
  field: string;
  constructor(field: string, message: string) { super(message); this.field = field; }
}

export const currentPlacement = (r: RegResident) => r.placements.find((p) => p.to === null) ?? null;

/* ——— Semente sintética ——— */

const DAY = 86_400_000;
const ADDR: Record<string, string> = {
  'u-norte': 'Rua Exemplo Norte, 100 · Curitiba',
  'u-sul': 'Rua Exemplo Sul, 200 · Curitiba',
  'u-leste': 'Rua Exemplo Leste, 300 · Curitiba',
  'u-oeste': 'Rua Exemplo Oeste, 400 · Curitiba',
};

export function seedRegistry(now = Date.now()): Registry {
  const created = now - 120 * DAY;
  const units: RegUnit[] = UNITS.map((u) => ({
    id: u.id, code: u.code, name: u.name, address: ADDR[u.id], phone: ROOMS.find((r) => r.unitId === u.id)!.unitPhone,
    status: 'ativo', history: [{ at: created, actor: 'Sistema', text: 'Unidade cadastrada (semente de laboratório)' }],
  }));
  const envs: RegEnv[] = ROOMS.map((r) => ({
    id: r.id, unitId: r.unitId, name: r.name, kind: r.kind, beds: r.kind === 'quarto' ? Math.max(1, r.authorizedResidents.length) : 0,
    cameras: [r.cameraCode], privacy: 'pendente', status: 'ativo',
  }));
  // Um banheiro por unidade, bloqueado, para deixar a regra visível.
  for (const u of UNITS) {
    envs.push({ id: `b-${u.id}`, unitId: u.id, name: 'Banheiro social', kind: 'banheiro', beds: 0, cameras: [], privacy: 'bloqueado', status: 'ativo' });
  }
  let n = 0;
  const residents: RegResident[] = [];
  for (const r of ROOMS) {
    r.authorizedResidents.forEach((name, i) => {
      n += 1;
      const from = created + n * 3 * DAY;
      residents.push({
        id: `RS-${String(n).padStart(4, '0')}`, name, externalRef: n % 3 === 0 ? '' : `ES-${10400 + n * 7}`,
        unitId: r.unitId, status: 'ativo', placements: [{ envId: r.id, bed: i + 1, from, to: null }],
        history: [{ at: from, actor: 'Sistema', text: `Cadastrado em ${r.name}, leito ${i + 1}` }],
      });
    });
  }
  // Um residente inativo para mostrar o histórico preservado.
  n += 1;
  residents.push({
    id: `RS-${String(n).padStart(4, '0')}`, name: 'Residente C-03', externalRef: `ES-${10400 + n * 7}`, unitId: 'u-sul', status: 'inativo',
    placements: [{ envId: 'r-us-03', bed: 2, from: created + 4 * DAY, to: now - 20 * DAY }],
    history: [
      { at: created + 4 * DAY, actor: 'Sistema', text: 'Cadastrado em Quarto 3, leito 2' },
      { at: now - 20 * DAY, actor: 'Gestora Sul (sintética)', text: 'Desativado: saída da unidade' },
    ],
  });
  envs.find((e) => e.id === 'r-us-03')!.beds = 2;
  return { units, envs, residents };
}

/* ——— Validação ——— */

const clean = (s: string) => s.trim().replace(/\s+/g, ' ');

export interface UnitInput { code: string; name: string; address: string; phone: string }
export interface EnvInput { unitId: string; name: string; kind: EnvKind; beds: number; cameras: string[] }
export interface ResidentInput { name: string; externalRef: string; unitId: string; envId: string; bed: number | null }

export function validateUnit(reg: Registry, input: UnitInput, editingId?: string): Record<string, string> {
  const e: Record<string, string> = {};
  const code = clean(input.code).toUpperCase();
  if (!clean(input.name)) e.name = 'Informe o nome da unidade.';
  if (!/^[A-Z0-9]{2,6}$/.test(code)) e.code = 'Use de 2 a 6 letras ou números, sem espaços.';
  else if (reg.units.some((u) => u.code === code && u.id !== editingId)) e.code = 'Já existe uma unidade com este código.';
  if (!clean(input.address)) e.address = 'Informe o endereço operacional.';
  if (input.phone && !/^\(\d{2}\) \d{4,5}-\d{4}$/.test(clean(input.phone))) e.phone = 'Use o formato (41) 3000-0000.';
  return e;
}

export function validateEnv(reg: Registry, input: EnvInput, editingId?: string): Record<string, string> {
  const e: Record<string, string> = {};
  const name = clean(input.name);
  if (!name) e.name = 'Informe o nome do ambiente.';
  else if (reg.envs.some((x) => x.unitId === input.unitId && x.id !== editingId && x.name.toLowerCase() === name.toLowerCase()))
    e.name = 'Já existe um ambiente com este nome na unidade.';
  if (!Number.isInteger(input.beds) || input.beds < 0 || input.beds > 12) e.beds = 'Informe de 0 a 12 leitos.';
  if (input.kind === 'banheiro') {
    if (input.beds > 0) e.beds = 'Banheiro não tem leito.';
    if (input.cameras.length) e.cameras = 'Câmera em banheiro está bloqueada até aprovação específica de privacidade.';
  }
  if (input.kind !== 'quarto' && input.kind !== 'banheiro' && input.beds > 0) e.beds = 'Só quartos têm leitos.';
  const bad = input.cameras.find((c) => !/^cam_[a-z0-9_]{2,24}$/.test(c));
  if (bad) e.cameras = `Código inválido: ${bad}. Use o formato cam_un_12.`;
  const taken = input.cameras.find((c) => reg.envs.some((x) => x.id !== editingId && x.cameras.includes(c)));
  if (taken) e.cameras = `A câmera ${taken} já está em outro ambiente.`;
  if (editingId) {
    const occupied = reg.residents.filter((r) => r.status === 'ativo' && currentPlacement(r)?.envId === editingId);
    const maxBed = Math.max(0, ...occupied.map((r) => currentPlacement(r)!.bed ?? 0));
    if (input.beds < maxBed) e.beds = `O leito ${maxBed} está ocupado. Mova o residente antes de reduzir.`;
  }
  return e;
}

export function bedTaken(reg: Registry, envId: string, bed: number, exceptResident?: string) {
  return reg.residents.find((r) => r.id !== exceptResident && r.status === 'ativo' && currentPlacement(r)?.envId === envId && currentPlacement(r)?.bed === bed);
}

export function validateResident(reg: Registry, input: ResidentInput, editingId?: string): Record<string, string> {
  const e: Record<string, string> = {};
  const name = clean(input.name);
  if (!name) e.name = 'Informe o nome autorizado.';
  else if (name.length > 60) e.name = 'Use no máximo 60 caracteres.';
  if (input.externalRef && !/^[A-Za-z0-9-]{3,20}$/.test(clean(input.externalRef))) e.externalRef = 'Use de 3 a 20 letras, números ou hífen.';
  if (!input.unitId) e.unitId = 'Escolha a unidade.';
  const env = reg.envs.find((x) => x.id === input.envId);
  if (!env) e.envId = 'Escolha o ambiente.';
  else if (env.unitId !== input.unitId) e.envId = 'Este ambiente é de outra unidade.';
  else if (env.kind !== 'quarto') e.envId = 'Residente fica vinculado a um quarto.';
  else if (env.status !== 'ativo') e.envId = 'Este ambiente está desativado.';
  else if (input.bed === null || input.bed < 1 || input.bed > env.beds) e.bed = `Escolha um leito de 1 a ${env.beds}.`;
  else {
    const other = bedTaken(reg, env.id, input.bed, editingId);
    if (other) e.bed = `Leito ocupado por ${other.name}.`;
  }
  return e;
}

/* ——— Ações (todas geram histórico) ——— */

export type RegistryAction =
  | { type: 'unit.save'; id?: string; input: UnitInput; actor: string; at: number }
  | { type: 'unit.status'; id: string; status: RecordStatus; reason: string; actor: string; at: number }
  | { type: 'env.save'; id?: string; input: EnvInput; actor: string; at: number }
  | { type: 'env.status'; id: string; status: RecordStatus; actor: string; at: number }
  | { type: 'resident.save'; id?: string; input: ResidentInput; actor: string; at: number }
  | { type: 'resident.status'; id: string; status: RecordStatus; reason: string; actor: string; at: number };

const fail = (errors: Record<string, string>) => {
  const [field, msg] = Object.entries(errors)[0];
  throw new RegistryError(field, msg);
};
const nextId = (prefix: string, ids: string[]) => {
  const max = Math.max(0, ...ids.map((i) => Number(i.replace(/\D/g, '')) || 0));
  return `${prefix}${String(max + 1).padStart(4, '0')}`;
};
const envLabel = (reg: Registry, envId: string, bed: number | null) =>
  `${reg.envs.find((e) => e.id === envId)?.name ?? envId}${bed ? `, leito ${bed}` : ''}`;

export function applyRegistry(reg: Registry, a: RegistryAction): Registry {
  switch (a.type) {
    case 'unit.save': {
      const errors = validateUnit(reg, a.input, a.id);
      if (Object.keys(errors).length) fail(errors);
      const data = { code: clean(a.input.code).toUpperCase(), name: clean(a.input.name), address: clean(a.input.address), phone: clean(a.input.phone) };
      if (!a.id) {
        const id = `u-${data.code.toLowerCase()}-${a.at.toString(36)}`;
        return { ...reg, units: [...reg.units, { id, ...data, status: 'ativo', history: [{ at: a.at, actor: a.actor, text: 'Unidade cadastrada' }] }] };
      }
      return {
        ...reg,
        units: reg.units.map((u) => {
          if (u.id !== a.id) return u;
          const changed = (Object.keys(data) as (keyof typeof data)[]).filter((k) => u[k] !== data[k]);
          if (!changed.length) return u;
          const names: Record<string, string> = { code: 'código', name: 'nome', address: 'endereço', phone: 'telefone' };
          return { ...u, ...data, history: [...u.history, { at: a.at, actor: a.actor, text: `Alterou ${changed.map((k) => names[k]).join(', ')}` }] };
        }),
      };
    }
    case 'unit.status': {
      const u = reg.units.find((x) => x.id === a.id);
      if (!u) throw new RegistryError('id', 'Unidade não encontrada.');
      if (a.status === 'inativo') {
        const active = reg.residents.filter((r) => r.unitId === a.id && r.status === 'ativo').length;
        if (active) throw new RegistryError('status', `A unidade tem ${active} residente${active > 1 ? 's' : ''} ativo${active > 1 ? 's' : ''}. Desative ou transfira antes.`);
        if (!a.reason.trim()) throw new RegistryError('reason', 'Informe o motivo.');
      }
      const text = a.status === 'inativo' ? `Desativada: ${a.reason.trim()}` : 'Reativada';
      return { ...reg, units: reg.units.map((x) => (x.id === a.id ? { ...x, status: a.status, history: [...x.history, { at: a.at, actor: a.actor, text }] } : x)) };
    }
    case 'env.save': {
      const errors = validateEnv(reg, a.input, a.id);
      if (Object.keys(errors).length) fail(errors);
      const data = { unitId: a.input.unitId, name: clean(a.input.name), kind: a.input.kind, beds: a.input.beds, cameras: a.input.cameras };
      const unitLog = (text: string) => reg.units.map((u) => (u.id === data.unitId ? { ...u, history: [...u.history, { at: a.at, actor: a.actor, text }] } : u));
      if (!a.id) {
        const id = `e-${a.at.toString(36)}-${reg.envs.length}`;
        return { ...reg, units: unitLog(`Ambiente criado: ${data.name}`), envs: [...reg.envs, { id, ...data, privacy: defaultPrivacy(data.kind), status: 'ativo' }] };
      }
      return { ...reg, units: unitLog(`Ambiente alterado: ${data.name}`), envs: reg.envs.map((e) => (e.id === a.id ? { ...e, ...data, privacy: data.kind === 'banheiro' ? 'bloqueado' : e.privacy } : e)) };
    }
    case 'env.status': {
      const env = reg.envs.find((e) => e.id === a.id);
      if (!env) throw new RegistryError('id', 'Ambiente não encontrado.');
      if (a.status === 'inativo' && reg.residents.some((r) => r.status === 'ativo' && currentPlacement(r)?.envId === a.id))
        throw new RegistryError('status', 'Há residentes neste ambiente. Mova-os antes de desativar.');
      return {
        ...reg,
        envs: reg.envs.map((e) => (e.id === a.id ? { ...e, status: a.status } : e)),
        units: reg.units.map((u) => (u.id === env.unitId ? { ...u, history: [...u.history, { at: a.at, actor: a.actor, text: `${a.status === 'inativo' ? 'Ambiente desativado' : 'Ambiente reativado'}: ${env.name}` }] } : u)),
      };
    }
    case 'resident.save': {
      const errors = validateResident(reg, a.input, a.id);
      if (Object.keys(errors).length) fail(errors);
      const name = clean(a.input.name);
      const externalRef = clean(a.input.externalRef).toUpperCase();
      if (!a.id) {
        const id = nextId('RS-', reg.residents.map((r) => r.id));
        const r: RegResident = {
          id, name, externalRef, unitId: a.input.unitId, status: 'ativo',
          placements: [{ envId: a.input.envId, bed: a.input.bed, from: a.at, to: null }],
          history: [{ at: a.at, actor: a.actor, text: `Cadastrado em ${envLabel(reg, a.input.envId, a.input.bed)}` }],
        };
        return { ...reg, residents: [...reg.residents, r] };
      }
      return {
        ...reg,
        residents: reg.residents.map((r) => {
          if (r.id !== a.id) return r;
          if (r.status !== 'ativo') throw new RegistryError('status', 'Reative o residente antes de editar.');
          const log: HistoryEntry[] = [];
          if (r.name !== name) log.push({ at: a.at, actor: a.actor, text: 'Alterou o nome autorizado' });
          if (r.externalRef !== externalRef) log.push({ at: a.at, actor: a.actor, text: 'Alterou a referência e-Senior' });
          let placements = r.placements;
          const cur = currentPlacement(r);
          if (!cur || cur.envId !== a.input.envId || cur.bed !== a.input.bed) {
            // Troca de quarto fecha a vigência anterior e abre uma nova. Nada é sobrescrito.
            placements = [...r.placements.map((p) => (p.to === null ? { ...p, to: a.at } : p)), { envId: a.input.envId, bed: a.input.bed, from: a.at, to: null }];
            log.push({ at: a.at, actor: a.actor, text: `Mudou para ${envLabel(reg, a.input.envId, a.input.bed)}${a.input.unitId !== r.unitId ? ` (${reg.units.find((u) => u.id === a.input.unitId)?.name})` : ''}` });
          }
          if (!log.length) return r;
          return { ...r, name, externalRef, unitId: a.input.unitId, placements, history: [...r.history, ...log] };
        }),
      };
    }
    case 'resident.status': {
      const r = reg.residents.find((x) => x.id === a.id);
      if (!r) throw new RegistryError('id', 'Residente não encontrado.');
      if (a.status === 'inativo') {
        if (!a.reason.trim()) throw new RegistryError('reason', 'Informe o motivo.');
        return {
          ...reg,
          residents: reg.residents.map((x) => (x.id === a.id ? {
            ...x, status: 'inativo', placements: x.placements.map((p) => (p.to === null ? { ...p, to: a.at } : p)),
            history: [...x.history, { at: a.at, actor: a.actor, text: `Desativado: ${a.reason.trim()}` }],
          } : x)),
        };
      }
      // Reativar sem leito: o operador escolhe o leito em seguida, pela edição.
      return { ...reg, residents: reg.residents.map((x) => (x.id === a.id ? { ...x, status: 'ativo', history: [...x.history, { at: a.at, actor: a.actor, text: 'Reativado, sem leito definido' }] } : x)) };
    }
  }
}
