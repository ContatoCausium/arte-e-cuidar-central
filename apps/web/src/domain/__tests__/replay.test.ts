import { describe, expect, it } from 'vitest';
import { JOINTS, availableUntil, hasReplay, poseAt, simulatedClip, type Pose, type ReplayEvent, type ReplayKind } from '../replay';

const EVENTS: ReplayEvent[] = ['fall', 'person_on_floor', 'bed_stand', 'bed_exit', 'bed_edge', 'no_motion'];
const KINDS: ReplayKind[] = ['quarto', 'corredor', 'convivencia'];
const upright = (p: Pose) => Math.abs(p.head[1] - p.footL[1]) * 360 > Math.abs(p.head[0] - p.footL[0]) * 640;

describe('replay com boneco', () => {
  it('todo quadro tem todos os pontos dentro da imagem', () => {
    for (const e of EVENTS) for (const k of KINDS) {
      const c = simulatedClip(e, k);
      expect(c.frames).toHaveLength((c.to - c.from) * c.fps + 1);
      for (const f of c.frames) for (const j of JOINTS) for (const v of f[j]) expect(v >= 0 && v <= 1, `${e}/${k}/${j}: ${v}`).toBe(true);
    }
  });

  it('na queda a pessoa está em pé antes do alerta e no chão no alerta', () => {
    for (const k of KINDS) {
      const c = simulatedClip('fall', k);
      expect(upright(poseAt(c, -3))).toBe(true);
      expect(upright(poseAt(c, 0))).toBe(false);
    }
  });

  it('no aviso de quem se levanta, a pessoa ainda não ficou em pé', () => {
    const c = simulatedClip('bed_edge', 'quarto');
    expect(poseAt(c, 0).hipL[1]).toBeCloseTo(238 / 360, 1);
    expect(poseAt(c, 15).hipL[1]).toBeCloseTo(238 / 360, 1);
  });

  it('os segundos depois do alerta só existem depois que acontecem', () => {
    const c = simulatedClip('fall', 'quarto');
    expect(availableUntil(c, 1000, 1000)).toBe(0);
    expect(availableUntil(c, 1000, 5400)).toBe(4);
    expect(availableUntil(c, 1000, 99_000)).toBe(15);
  });

  it('falha técnica não tem replay', () => {
    expect(hasReplay('camera_offline')).toBe(false);
  });
});
