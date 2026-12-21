import type { EventType, IncidentStatus, Severity } from './types';

export const SEVERITY_LABEL: Record<Severity, string> = {
  critical: 'Crítico',
  high: 'Alto',
  medium: 'Médio',
  low: 'Baixo',
};

export const SEVERITY_RANK: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3 };

export const EVENT_LABEL: Record<EventType, string> = {
  fall: 'Possível queda',
  person_on_floor: 'Pessoa no chão',
  bed_stand: 'Pessoa em pé sobre o leito',
  bed_exit: 'Saída do leito à noite',
  bed_edge: 'Pessoa se levantando do leito',
  no_motion: 'Ausência de movimento prolongada',
  camera_unstable: 'Câmera instável',
  camera_offline: 'Câmera sem imagem',
  low_quality: 'Qualidade de imagem insuficiente',
  gateway_offline: 'Gateway sem contato',
  service_degraded: 'Serviço degradado',
};

export const EVENT_SEVERITY: Record<EventType, Severity> = {
  fall: 'critical',
  person_on_floor: 'critical',
  bed_stand: 'high',
  bed_exit: 'high',
  bed_edge: 'high',
  no_motion: 'medium',
  camera_unstable: 'low',
  camera_offline: 'medium',
  low_quality: 'low',
  gateway_offline: 'high',
  service_degraded: 'high',
};

export const STATUS_LABEL: Record<IncidentStatus, string> = {
  open: 'Aberto',
  assigned: 'Em atendimento',
  confirmed: 'Confirmado',
  escalated: 'Unidade acionada',
  false_alarm: 'Falso alerta',
  resolved: 'Resolvido',
};

export const TECHNICAL_EVENTS: EventType[] = ['camera_unstable', 'camera_offline', 'low_quality', 'gateway_offline', 'service_degraded'];

/** O que a regra observa, em uma linha, para a operadora entender o alerta. */
export const EVENT_HINT: Record<EventType, string> = {
  fall: 'Transição rápida compatível com queda de uma pessoa rastreada.',
  person_on_floor: 'Pessoa no piso por tempo além do esperado. Pode estar de propósito no chão.',
  bed_stand: 'Postura em pé sustentada sobre a zona da cama. Pode ser cuidador ou subida inocente.',
  bed_exit: 'Saída da zona da cama dentro da janela noturna configurada.',
  bed_edge: 'Sentada na beira da cama, pernas para fora, por alguns segundos. Dá tempo de ir ao quarto antes de ficar em pé.',
  no_motion: 'Sem movimento por tempo além do esperado. Sono e repouso não são intercorrência por si.',
  camera_unstable: 'Quadros chegando com falha ou congelamento.',
  camera_offline: 'Sem quadros nem heartbeat dentro do prazo. Não confundir com ausência de pessoa.',
  low_quality: 'Imagem escura, obstruída ou com poucos quadros por segundo.',
  gateway_offline: 'O equipamento local da unidade parou de responder. Câmeras dependentes ficam com cobertura desconhecida.',
  service_degraded: 'Recebimento de eventos atrasado ou fila parada. Cobertura de todas as unidades pode estar afetada.',
};
