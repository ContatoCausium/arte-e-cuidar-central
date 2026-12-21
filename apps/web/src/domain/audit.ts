import { roomById } from './seed';
import type { User } from './access';
import type { Device } from './devices';
import type { Registry } from './registry';
import type { Change } from './settings';
import type { FallReview } from './falls';
import type { Incident } from './types';

/**
 * Auditoria (PRD §6.8): só leitura, juntando o histórico de cada módulo.
 * Nunca carrega segredo, senha ou imagem. Em produção vira tabela append-only no Postgres.
 */
export type AuditArea = 'acesso' | 'sessao' | 'cadastro' | 'dispositivo' | 'alerta' | 'queda' | 'config' | 'exportacao';
export const AREA_LABEL: Record<AuditArea, string> = {
  acesso: 'Usuários e acessos', sessao: 'Entradas e sessões', cadastro: 'Cadastro', dispositivo: 'Câmeras e edge',
  alerta: 'Alertas da Central', queda: 'Revisões de queda', config: 'Configurações', exportacao: 'Exportações',
};

export interface AuditEntry {
  id: string; at: number; actor: string; area: AuditArea; entity: string; unitId: string | null; text: string; detail?: string;
}

const MIN = 60_000;
const HOUR = 60 * MIN;

/** Entradas e tentativas: o lab não tem servidor de sessão, então isto é sintético e fixo. */
export function seedSessions(now: number): AuditEntry[] {
  const s = (i: number, minsAgo: number, actor: string, text: string, detail: string): AuditEntry =>
    ({ id: `ses-${i}`, at: now - minsAgo * MIN, actor, area: 'sessao', entity: 'Sessão', unitId: null, text, detail });
  return [
    s(1, 12, 'Marina Souza', 'Entrou na Central', 'Navegador · Curitiba, PR'),
    s(2, 95, 'Bruno', 'Entrou', 'Navegador · Curitiba, PR'),
    s(3, 3 * 60 + 4, 'Sistema', 'Tentativa de entrada recusada', 'E-mail não informado no registro · limite de tentativas não atingido'),
    s(4, 7 * 60, 'Helena Prado', 'Entrou', 'Navegador · Curitiba, PR'),
    s(5, 7 * 60 + 2, 'Helena Prado', 'Encerrou as outras sessões', '1 sessão encerrada'),
    s(6, 26 * 60, 'Paulo Reis', 'Entrou', 'Navegador · São José dos Pinhais, PR'),
  ];
}

/** Mudança de configuração que vale só para uma unidade aparece na auditoria dela. */
function unitOfChange(key: string): string | null {
  const [kind, id] = key.split(':');
  if (kind === 'rounds' || kind === 'observation') return id;
  return kind === 'bed_edge' ? roomById(id).unitId || null : null;
}

export function collectAudit(src: { users: User[]; registry: Registry; devices: Device[]; incidents: Incident[]; settings: Change[]; falls?: FallReview[]; extra: AuditEntry[] }): AuditEntry[] {
  const out: AuditEntry[] = [...src.extra];
  for (const u of src.users) u.history.forEach((h, i) => out.push({ id: `usr-${u.id}-${i}`, at: h.at, actor: h.actor, area: 'acesso', entity: u.name, unitId: null, text: h.text }));
  for (const u of src.registry.units) u.history.forEach((h, i) => out.push({ id: `unit-${u.id}-${i}`, at: h.at, actor: h.actor, area: 'cadastro', entity: u.name, unitId: u.id, text: h.text }));
  for (const r of src.registry.residents) r.history.forEach((h, i) => out.push({ id: `res-${r.id}-${i}`, at: h.at, actor: h.actor, area: 'cadastro', entity: r.name, unitId: r.unitId, text: h.text }));
  for (const d of src.devices) d.history.forEach((h, i) => out.push({ id: `dev-${d.id}-${i}`, at: h.at, actor: h.actor, area: 'dispositivo', entity: d.code, unitId: d.unitId, text: h.text }));
  for (const inc of src.incidents) inc.timeline.forEach((t, i) => {
    if (t.kind === 'shown') return; // exibição na fila não é ação de pessoa
    out.push({ id: `inc-${inc.id}-${i}`, at: t.at, actor: t.actor, area: 'alerta', entity: inc.id, unitId: inc.unitId, text: t.text, detail: t.note });
  });
  for (const f of src.falls ?? []) f.history.forEach((h, i) => out.push({ id: `fall-${f.id}-${i}`, at: h.at, actor: h.actor, area: 'queda', entity: f.id, unitId: f.unitId, text: h.text }));
  src.settings.forEach((c, i) => out.push({
    id: `cfg-${i}`, at: c.at, actor: c.actor, area: 'config', entity: c.label, unitId: unitOfChange(c.key),
    text: `${c.from} → ${c.to}`, detail: c.reason + (c.validFrom > c.at + MIN ? ` · vale a partir de ${new Date(c.validFrom).toLocaleDateString('pt-BR')}` : ''),
  }));
  return out.sort((a, b) => b.at - a.at);
}

export type Period = '24h' | '7d' | '30d' | 'all';
export const PERIOD_MS: Record<Period, number> = { '24h': 24 * HOUR, '7d': 7 * 24 * HOUR, '30d': 30 * 24 * HOUR, all: Infinity };

export function toCsv(rows: AuditEntry[], areaLabel = AREA_LABEL): string {
  const esc = (v: string) => /[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  const head = ['quando', 'quem', 'area', 'entidade', 'acao', 'detalhe'];
  return [head.join(';'), ...rows.map((r) => [new Date(r.at).toISOString(), r.actor, areaLabel[r.area], r.entity, r.text, r.detail ?? ''].map(esc).join(';'))].join('\n');
}
