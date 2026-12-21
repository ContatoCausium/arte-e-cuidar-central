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
  bed_exit: 'Saída do leito à noite',
  no_motion: 'Ausência de movimento prolongada',
  camera_unstable: 'Câmera instável',
  camera_offline: 'Câmera sem imagem',
};

export const EVENT_SEVERITY: Record<EventType, Severity> = {
  fall: 'critical',
  bed_exit: 'high',
  no_motion: 'medium',
  camera_unstable: 'low',
  camera_offline: 'medium',
};

export const STATUS_LABEL: Record<IncidentStatus, string> = {
  open: 'Aberto',
  assigned: 'Em atendimento',
  confirmed: 'Confirmado',
  escalated: 'Unidade acionada',
  false_alarm: 'Falso alerta',
  resolved: 'Resolvido',
};

export const TECHNICAL_EVENTS: EventType[] = ['camera_unstable', 'camera_offline'];
