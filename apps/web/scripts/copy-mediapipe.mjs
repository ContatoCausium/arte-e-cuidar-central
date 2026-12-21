// Copia o motor de visão (WebAssembly) do MediaPipe para public/, para a análise de foto rodar no navegador sem CDN.
import { cpSync, existsSync, mkdirSync } from 'node:fs';
const src = 'node_modules/@mediapipe/tasks-vision/wasm';
const dst = 'public/mediapipe';
if (existsSync(src)) {
  mkdirSync(dst, { recursive: true });
  for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) cpSync(`${src}/${f}`, `${dst}/${f}`);
}
