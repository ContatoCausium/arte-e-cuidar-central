/** Mesmas regras do agente da unidade (edge/aec_edge/posture.py). Limites de laboratório. */
export const LYING_ANGLE_DEG = 55;
export interface Pose { shoulder: [number, number]; hip: [number, number]; visibility: number }
export type Posture = 'upright' | 'lying' | 'unknown';
export const POSTURE_LABEL: Record<Posture, string> = { upright: 'Em pé ou sentada', lying: 'Deitada', unknown: 'Incerta' };

export function torsoAngle(p: Pose) {
  const dx = Math.abs(p.hip[0] - p.shoulder[0]);
  const dy = Math.abs(p.hip[1] - p.shoulder[1]);
  return (Math.atan2(dx, dy + 1e-9) * 180) / Math.PI;
}
export function posture(p: Pose): Posture {
  if (p.visibility < 0.5) return 'unknown';
  return torsoAngle(p) >= LYING_ANGLE_DEG ? 'lying' : 'upright';
}
