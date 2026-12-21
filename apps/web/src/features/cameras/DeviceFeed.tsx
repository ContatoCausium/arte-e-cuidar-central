import { CameraView, type SceneKind } from '../../components/CameraView';
import type { Device } from '../../domain/devices';
import { fmtAgo } from '../../lib/format';
import { useRegistry } from '../../state/registry';

/** Imagem simulada de uma câmera cadastrada, conforme o estado calculado pelos sinais. */
export function DeviceFeed({ d, now, size = 'md', label }: { d: Device; now: number; size?: 'sm' | 'md' | 'lg'; label?: string }) {
  const reg = useRegistry();
  const env = reg.envs.find((e) => e.id === d.envId);
  const kind = (env?.kind ?? 'outro') as SceneKind;
  if (d.health === 'unknown' || !d.lastFrameAt) return <CameraView code={d.code} kind={kind} state="nosignal" size={size} label={label} />;
  if (d.health === 'offline') return <CameraView code={d.code} kind={kind} state="frozen" at={d.lastFrameAt} size={size} label={label} note={`Último quadro ${fmtAgo(d.lastFrameAt, now)}`} />;
  return <CameraView code={d.code} kind={kind} size={size} label={label} />;
}
