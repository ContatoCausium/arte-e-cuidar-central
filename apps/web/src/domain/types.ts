export type Severity = 'critical' | 'high' | 'medium' | 'low';

export type IncidentStatus =
  | 'open'
  | 'assigned'
  | 'confirmed'
  | 'escalated'
  | 'false_alarm'
  | 'resolved';

export type ActionKind = 'assign' | 'confirm' | 'false_alarm' | 'escalate' | 'resolve' | 'note' | 'call' | 'reassign' | 'arrive';

export type EventType =
  | 'fall' | 'person_on_floor' | 'bed_stand' | 'bed_exit' | 'bed_edge' | 'no_motion'
  | 'camera_unstable' | 'camera_offline' | 'low_quality' | 'gateway_offline' | 'service_degraded';

export interface Unit {
  id: string;
  name: string;
  code: string;
}

export interface Room {
  id: string;
  unitId: string;
  name: string;
  kind: 'quarto' | 'convivencia' | 'corredor';
  cameraCode: string;
  authorizedResidents: string[];
  unitPhone: string;
}

export interface TimelineEntry {
  at: number;
  kind: 'detected' | 'shown' | ActionKind;
  actor: string;
  text: string;
  note?: string;
}

export interface Incident {
  id: string;
  type: EventType;
  severity: Severity;
  status: IncidentStatus;
  roomId: string;
  unitId: string;
  detectedAt: number;
  assignee: string | null;
  seen: boolean;
  score: number | null;
  model: string;
  simulated: boolean;
  version: number;
  timeline: TimelineEntry[];
}
