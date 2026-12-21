/** Endereço do vídeo (RTSP) por fabricante. A senha nunca entra aqui: o edge completa no computador da unidade. */
export type VendorPreset = 'intelbras' | 'hikvision' | 'outro';
export const PRESET_LABEL: Record<VendorPreset, string> = {
  intelbras: 'Intelbras (gravador Multi HD ou câmera IP)',
  hikvision: 'Hikvision',
  outro: 'Outro (informar o caminho)',
};

export interface StreamInput { preset: VendorPreset; host: string; rtspPort: number; channel: number; stream: 'main' | 'sub'; customPath?: string }

/** Caminho do stream sem host. Intelbras segue o padrão cam/realmonitor (subtype 0 = principal, 1 = extra). */
export function rtspPath(s: StreamInput) {
  if (s.preset === 'intelbras') return `/cam/realmonitor?channel=${s.channel}&subtype=${s.stream === 'main' ? 0 : 1}`;
  if (s.preset === 'hikvision') return `/Streaming/Channels/${s.channel}0${s.stream === 'main' ? 1 : 2}`;
  const p = (s.customPath ?? '').trim();
  return p.startsWith('/') ? p : `/${p}`;
}

/** Para mostrar na tela: usuário e senha aparecem como marcadores. */
export const rtspPreview = (s: StreamInput) => `rtsp://<usuário>:<senha>@${s.host || '<ip>'}:${s.rtspPort}${rtspPath(s)}`;

const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
export function hostError(host: string): string | null {
  const h = host.trim();
  if (!h) return 'Informe o IP na rede da unidade.';
  const m = IPV4.exec(h);
  if (!m) return /^[a-z0-9.-]+$/i.test(h) ? null : 'Use um IP como 192.168.1.108.';
  const [a, b] = m.slice(1).map(Number);
  if (m.slice(1).some((x) => Number(x) > 255)) return 'IP inválido.';
  const isPrivate = a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  return isPrivate ? null : 'Use o IP da rede interna da unidade. Câmera exposta na internet não é aceita.';
}
