import { useEffect, useRef, useState } from 'react';
import { LockSimple } from '../../components/icons';
import { POSTURE_LABEL, posture, torsoAngle, type Pose, type Posture } from '../../domain/posture';

const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task';
const L_SH = 11, R_SH = 12, L_HIP = 23, R_HIP = 24;
const LINKS: [number, number][] = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];

interface Lm { x: number; y: number; visibility?: number }
interface Landmarker { detect(img: HTMLImageElement): { landmarks: Lm[][] }; close(): void }
interface Result { name: string; url: string; w: number; h: number; people: { pose: Pose; state: Posture; angle: number; lms: Lm[] }[] }

const TONE: Record<Posture, string> = { upright: 'var(--ok)', lying: 'var(--critical)', unknown: 'var(--ink-3)' };

/**
 * Teste de imagem: roda a detecção de pessoas no próprio navegador.
 * A foto é lida do computador e nunca é enviada: não há upload, nem para a Central.
 */
export function PhotoTestPage() {
  const lm = useRef<Landmarker | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [results, setResults] = useState<Result[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => () => { lm.current?.close(); results.forEach((r) => URL.revokeObjectURL(r.url)); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const load = async () => {
    if (lm.current) return lm.current;
    setStatus('loading');
    try {
      const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
      const files = await FilesetResolver.forVisionTasks(`${import.meta.env.BASE_URL}mediapipe`);
      lm.current = (await PoseLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' }, runningMode: 'IMAGE', numPoses: 6, minPoseDetectionConfidence: 0.4,
      })) as unknown as Landmarker;
      setStatus('ready');
      return lm.current;
    } catch {
      setStatus('error');
      return null;
    }
  };

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    const det = await load();
    if (!det) { setBusy(false); return; }
    const out: Result[] = [];
    for (const f of Array.from(files).slice(0, 12)) {
      const url = URL.createObjectURL(f);
      const img = new Image();
      img.src = url;
      await img.decode();
      const res = det.detect(img);
      out.push({
        name: f.name, url, w: img.naturalWidth, h: img.naturalHeight,
        people: res.landmarks.map((l) => {
          const pose: Pose = {
            shoulder: [(l[L_SH].x + l[R_SH].x) / 2, (l[L_SH].y + l[R_SH].y) / 2],
            hip: [(l[L_HIP].x + l[R_HIP].x) / 2, (l[L_HIP].y + l[R_HIP].y) / 2],
            visibility: Math.min(...[L_SH, R_SH, L_HIP, R_HIP].map((i) => l[i].visibility ?? 0)),
          };
          return { pose, state: posture(pose), angle: torsoAngle(pose), lms: l };
        }),
      });
    }
    setResults((cur) => [...out, ...cur]);
    setBusy(false);
  };

  return (
    <div className="page">
      <header className="page__head">
        <div>
          <h1 className="display">Testar imagem</h1>
          <p className="page__sub">Veja se a detecção encontra as pessoas e a postura nas fotos das câmeras, antes de ligar o vídeo.</p>
        </div>
      </header>
      <p className="callout"><LockSimple size={18} weight="fill" aria-hidden="true" /><span>A análise roda no seu navegador. As fotos não são enviadas para a Central nem para nenhum servidor e somem quando você fecha a página. Use fotos da equipe ou de atores; se aparecer residente, não compartilhe o resultado.</span></p>

      <label className="drop">
        <input type="file" accept="image/*" multiple onChange={(e) => { void onFiles(e.target.files); e.target.value = ''; }} />
        <span className="drop__title">{busy ? 'Analisando…' : 'Escolher fotos'}</span>
        <span className="small muted">JPG ou PNG, até 12 por vez. {status === 'loading' ? 'Carregando o modelo (uma vez, ~5 MB)…' : ''}</span>
      </label>
      {status === 'error' && <p className="field__error" role="alert">Não consegui carregar o modelo de detecção. Confira a internet e tente de novo.</p>}

      <div className="ptest">
        {results.map((r) => (
          <figure key={r.url} className="ptest__item">
            <div className="ptest__stage">
              <img src={r.url} alt={`Foto ${r.name}`} />
              <svg viewBox={`0 0 ${r.w} ${r.h}`} preserveAspectRatio="none" aria-hidden="true">
                {r.people.map((p, i) => (
                  <g key={i} stroke={TONE[p.state]} strokeWidth={Math.max(3, r.w / 250)} strokeLinecap="round">
                    {LINKS.map(([a, b]) => <line key={`${a}-${b}`} x1={p.lms[a].x * r.w} y1={p.lms[a].y * r.h} x2={p.lms[b].x * r.w} y2={p.lms[b].y * r.h} />)}
                  </g>
                ))}
              </svg>
            </div>
            <figcaption>
              <span className="small muted id">{r.name}</span>
              {r.people.length === 0
                ? <p className="small" style={{ margin: 0 }}>Nenhuma pessoa encontrada. Pode ser ângulo, distância ou pouca luz.</p>
                : <ul className="ptest__people">{r.people.map((p, i) => (
                    <li key={i}><span className="ptest__dot" style={{ background: TONE[p.state] }} />Pessoa {i + 1}: <strong>{POSTURE_LABEL[p.state]}</strong><span className="small muted"> · tronco a {Math.round(p.angle)}° da vertical</span></li>
                  ))}</ul>}
            </figcaption>
          </figure>
        ))}
      </div>
      {results.length > 0 && <p className="small muted">Deitada fora da cama por alguns segundos vira alerta na Central. Na cama, não. Os limites ainda são de laboratório e serão calibrados no quarto de teste.</p>}
    </div>
  );
}
