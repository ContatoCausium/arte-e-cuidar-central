import { BED_EDGE_DEFAULT, ROOMS } from './seed';
import { rng } from './simulator';

/**
 * Detecções de IA, políticas e modelos (PRD §6.7). Tudo sintético.
 * Resultado humano não é "verdade absoluta" da IA; é o que a equipe validou.
 * Limiares são provisórios até aprovação: nenhum número aqui é meta validada.
 */

export type DetType = 'fall' | 'bed_stand' | 'bed_exit' | 'bed_edge' | 'no_motion';
export type DetState = 'RECEIVED' | 'INCIDENT_CREATED' | 'BELOW_THRESHOLD' | 'LOGGED_ONLY' | 'CORRELATED' | 'SUPPRESSED' | 'REJECTED';
export type HumanResult = 'pendente' | 'confirmado' | 'descartado' | 'nao_se_aplica';

export const DET_TYPE_LABEL: Record<DetType, string> = { fall: 'Possível queda', bed_stand: 'Em pé sobre o leito', bed_exit: 'Saída do leito', bed_edge: 'Levantando do leito', no_motion: 'Ausência de movimento' };
export const DET_STATE_LABEL: Record<DetState, string> = {
  RECEIVED: 'Recebida', INCIDENT_CREATED: 'Virou alerta', BELOW_THRESHOLD: 'Abaixo do limiar', LOGGED_ONLY: 'Só registrada',
  CORRELATED: 'Agrupada a alerta aberto', SUPPRESSED: 'Suprimida pela janela', REJECTED: 'Rejeitada: dado inválido',
};
export const DET_STATE_HINT: Record<DetState, string> = {
  RECEIVED: 'Chegou e ainda está sendo avaliada pelas regras.',
  INCIDENT_CREATED: 'Passou pelas regras e abriu um alerta na Central.',
  BELOW_THRESHOLD: 'Score abaixo do limiar da política vigente.',
  LOGGED_ONLY: 'A política registra sem alertar neste horário ou ambiente.',
  CORRELATED: 'Mesmo ambiente e evento de um alerta ainda aberto.',
  SUPPRESSED: 'Dentro da janela de silêncio após um alerta parecido.',
  REJECTED: 'Formato, assinatura ou horário inválido.',
};
export const HUMAN_LABEL: Record<HumanResult, string> = { pendente: 'Aguardando a Central', confirmado: 'Confirmado pela equipe', descartado: 'Descartado pela equipe', nao_se_aplica: 'Não foi para a Central' };

export interface Model {
  id: string; provider: string; name: string; version: string; hash: string; license: string;
  metric: string; state: 'ativo_lab' | 'em_validacao' | 'aposentado'; deployedAt: number | null; env: string;
}

export interface PolicyVersion {
  version: number; minScore: number; cooldownMin: number; window: string; severity: 'critical' | 'high' | 'medium';
  status: 'ativa' | 'rascunho' | 'arquivada'; author: string; approver: string | null; createdAt: number; approvedAt: number | null; note: string;
}
export interface Policy {
  id: string; name: string; eventType: DetType | 'any'; scope: string; blocked: boolean; blockedReason?: string;
  versions: PolicyVersion[];
}

export interface Detection {
  id: string; at: number; type: DetType; envId: string; unitId: string; camera: string; modelId: string;
  score: number; latencyMs: number; state: DetState; policyId: string; policyVersion: number;
  incidentId: string | null; human: HumanResult; bbox: [number, number, number, number] | null;
}

const MIN = 60_000;
const DAY = 24 * 60 * MIN;

export const activeVersion = (p: Policy) => p.versions.find((v) => v.status === 'ativa') ?? null;

export function seedModels(now: number): Model[] {
  return [
    { id: 'mdl-pose-02', provider: 'Modelo aberto (laboratório)', name: 'Pose + queda', version: '0.2.1', hash: 'sha256:9f2c…a41e', license: 'Apache-2.0 (a confirmar)', metric: 'Sem métrica de campo; teste em vídeos licenciados pendente', state: 'ativo_lab', deployedAt: now - 9 * DAY, env: 'Laboratório' },
    { id: 'mdl-bed-01', provider: 'Regra geométrica (interna)', name: 'Saída do leito por zona', version: '0.1.0', hash: 'sha256:1b07…cc90', license: 'Código próprio', metric: 'Sem métrica de campo', state: 'ativo_lab', deployedAt: now - 9 * DAY, env: 'Laboratório' },
    { id: 'mdl-pose-01', provider: 'Modelo aberto (laboratório)', name: 'Pose + queda', version: '0.1.4', hash: 'sha256:44d1…07b2', license: 'Apache-2.0 (a confirmar)', metric: 'Substituído pela 0.2.1', state: 'aposentado', deployedAt: now - 30 * DAY, env: 'Laboratório' },
  ];
}

export function seedPolicies(now: number): Policy[] {
  const v = (version: number, minScore: number, status: PolicyVersion['status'], daysAgo: number, note: string, extra: Partial<PolicyVersion> = {}): PolicyVersion => ({
    version, minScore, cooldownMin: 10, window: '24 h', severity: 'critical', status, author: 'Helena Prado', approver: status === 'rascunho' ? null : 'Bruno',
    createdAt: now - daysAgo * DAY, approvedAt: status === 'rascunho' ? null : now - daysAgo * DAY + 3_600_000, note, ...extra,
  });
  return [
    { id: 'pol-queda', name: 'Possível queda', eventType: 'fall', scope: 'Toda a rede', blocked: false, versions: [
      v(1, 0.5, 'arquivada', 20, 'Primeira versão de laboratório'),
      v(2, 0.55, 'ativa', 8, 'Limiar provisório subiu após falsos alertas em teste'),
    ] },
    { id: 'pol-leito', name: 'Saída do leito à noite', eventType: 'bed_exit', scope: 'Quartos de toda a rede', blocked: false, versions: [
      v(1, 0.6, 'ativa', 8, 'Só entre 22:00 e 06:00; fora disso apenas registra', { window: '22:00–06:00', severity: 'high', cooldownMin: 15 }),
      v(2, 0.65, 'rascunho', 1, 'Proposta: subir limiar no Quarto 2 (Oeste)', { window: '22:00–06:00', severity: 'high', cooldownMin: 15 }),
    ] },
    { id: 'pol-beira', name: 'Pessoa se levantando do leito', eventType: 'bed_edge', scope: 'Só os quartos ligados em Configurações', blocked: false, versions: [
      v(1, 0.6, 'ativa', 1, 'Sentada na beira da cama por 3 s. Provisório: falta calibrar com atores no quarto de teste', { window: '22:00–06:00', severity: 'high', cooldownMin: 10 }),
    ] },
    { id: 'pol-empe', name: 'Pessoa em pé sobre o leito', eventType: 'bed_stand', scope: 'Quartos de toda a rede', blocked: false, versions: [
      v(1, 0.6, 'ativa', 3, 'Requisito confirmado pela operação. Distinguir cuidador e subida inocente na validação humana', { severity: 'high', cooldownMin: 10 }),
    ] },
    { id: 'pol-mov', name: 'Ausência de movimento prolongada', eventType: 'no_motion', scope: 'Corredores e convivência', blocked: false, versions: [
      v(1, 0.7, 'ativa', 8, 'Sem movimento por 40 min em área comum', { severity: 'medium', cooldownMin: 30 }),
    ] },
    { id: 'pol-banheiro', name: 'Banheiros', eventType: 'any', scope: 'Todos os banheiros', blocked: true, blockedReason: 'Desativado por privacidade. Exige aprovação específica antes de qualquer tratamento de imagem.', versions: [] },
  ];
}

export function seedDetections(now: number): Detection[] {
  const r = rng(77);
  const types: DetType[] = ['fall', 'bed_exit', 'no_motion', 'bed_stand'];
  const rooms = ROOMS;
  const out: Detection[] = [];
  for (let i = 0; i < 42; i++) {
    const drawn = types[Math.min(3, Math.floor(r() * 3.4))];
    const pool = drawn === 'no_motion' ? rooms : rooms.filter((x) => x.kind === 'quarto');
    const room = pool[Math.floor(r() * pool.length)];
    // Nos quartos com o aviso ligado, parte das saídas já aparece antes, na beira da cama.
    const type: DetType = drawn === 'bed_exit' && i % 2 === 0 && BED_EDGE_DEFAULT.includes(room.id) ? 'bed_edge' : drawn;
    const score = Math.round((0.3 + r() * 0.65) * 100) / 100;
    const policy = type === 'fall' ? 'pol-queda' : type === 'bed_exit' ? 'pol-leito' : type === 'bed_edge' ? 'pol-beira' : type === 'bed_stand' ? 'pol-empe' : 'pol-mov';
    const min = type === 'fall' ? 0.55 : type === 'bed_exit' || type === 'bed_edge' || type === 'bed_stand' ? 0.6 : 0.7;
    const roll = r();
    let state: DetState = score < min ? 'BELOW_THRESHOLD' : roll < 0.15 ? 'CORRELATED' : roll < 0.25 ? 'SUPPRESSED' : roll < 0.3 && type === 'bed_exit' ? 'LOGGED_ONLY' : 'INCIDENT_CREATED';
    if (i === 7) state = 'REJECTED';
    if (i === 0) state = 'RECEIVED';
    const human: HumanResult = state === 'INCIDENT_CREATED' ? (r() < 0.6 ? 'descartado' : r() < 0.8 ? 'confirmado' : 'pendente') : 'nao_se_aplica';
    out.push({
      id: `DET-${String(8812 - i).padStart(5, '0')}`, at: now - i * (18 + r() * 40) * MIN - 40_000, type, envId: room.id, unitId: room.unitId, camera: room.cameraCode,
      modelId: type === 'bed_exit' || type === 'bed_edge' ? 'mdl-bed-01' : 'mdl-pose-02', score, latencyMs: Math.round(180 + r() * 420), state, policyId: policy, policyVersion: type === 'fall' ? 2 : 1,
      incidentId: state === 'INCIDENT_CREATED' || state === 'CORRELATED' ? `INC-2026-${String(400 - i).padStart(5, '0')}` : null,
      human, bbox: state === 'REJECTED' ? null : [0.32 + r() * 0.2, 0.4 + r() * 0.2, 0.18, 0.22],
    });
  }
  return out;
}

/** Simula o que a política faria com um score: sem efeito no sistema. */
export function preview(p: Policy, version: PolicyVersion, score: number): DetState {
  if (p.blocked) return 'REJECTED';
  return score < version.minScore ? 'BELOW_THRESHOLD' : 'INCIDENT_CREATED';
}
