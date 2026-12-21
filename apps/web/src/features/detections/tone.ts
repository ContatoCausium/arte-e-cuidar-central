import type { StateTone } from '../../components/Badges';
import type { DetState } from '../../domain/detections';

export const STATE_TONE: Record<DetState, StateTone> = {
  RECEIVED: 'neutral', INCIDENT_CREATED: 'bad', BELOW_THRESHOLD: 'unknown', LOGGED_ONLY: 'unknown',
  CORRELATED: 'neutral', SUPPRESSED: 'neutral', REJECTED: 'warn',
};
