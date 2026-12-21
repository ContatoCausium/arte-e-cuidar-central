"""Leitura das câmeras: uma linha de execução por câmera, sinal de saúde e alertas."""
from __future__ import annotations

import os
import threading
import time
from datetime import datetime, timezone

os.environ.setdefault("OPENCV_FFMPEG_CAPTURE_OPTIONS", "rtsp_transport;tcp")
os.environ.setdefault("OPENCV_LOG_LEVEL", "ERROR")

import cv2  # noqa: E402

from .config import Camera, Settings, get_credential  # noqa: E402
from .ingest import Ingest  # noqa: E402
from .posture import Tracker  # noqa: E402

STALE_S = 15   # sem quadro há mais que isso: instável
DEAD_S = 60    # sem quadro há mais que isso: sem imagem


def open_capture(cam: Camera) -> cv2.VideoCapture:
    user, password = get_credential(cam.credential)
    cap = cv2.VideoCapture(cam.rtsp_url(user, password), cv2.CAP_FFMPEG)
    cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
    return cap


def test_camera(cam: Camera, out_dir) -> dict:
    """Abre o stream, pega um quadro e salva localmente para conferência."""
    t0 = time.time()
    cap = open_capture(cam)
    ok, frame = cap.read() if cap.isOpened() else (False, None)
    cap.release()
    if not ok or frame is None:
        return {"code": cam.code, "ok": False, "msg": "Não abriu. Confira IP, porta, canal, usuário e senha, e se o notebook está na mesma rede."}
    out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / f"{cam.code}.jpg"
    cv2.imwrite(str(path), frame)
    h, w = frame.shape[:2]
    return {"code": cam.code, "ok": True, "msg": f"OK em {time.time() - t0:.1f} s · {w}×{h} · quadro salvo em {path}"}


class CameraWorker(threading.Thread):
    def __init__(self, cam: Camera, settings: Settings, ingest: Ingest, detector_factory):
        super().__init__(daemon=True, name=cam.code)
        self.cam, self.settings, self.ingest = cam, settings, ingest
        self.detector_factory = detector_factory
        self.last_frame: float | None = None
        self.fps_measured: float | None = None
        beds = [z["rect"] for z in (cam.zones or []) if z.get("kind") == "cama"]
        self.tracker = Tracker(bed_zones=beds, bed_edge=cam.bed_edge)

    def health(self) -> dict:
        now = time.time()
        if self.last_frame is None:
            h = "unknown"
        elif now - self.last_frame > DEAD_S:
            h = "offline"
        elif now - self.last_frame > STALE_S or (self.fps_measured or 0) < self.cam.fps / 2:
            h = "unstable"
        else:
            h = "online"
        last = datetime.fromtimestamp(self.last_frame, timezone.utc).isoformat() if self.last_frame else None
        return {"code": self.cam.code, "health": h, "fps": round(self.fps_measured, 1) if self.fps_measured else None, "last_frame_at": last}

    def run(self) -> None:
        detector = self.detector_factory()
        period = 1.0 / max(1, self.cam.fps)
        while True:
            cap = open_capture(self.cam)
            if not cap.isOpened():
                print(f"[{self.cam.code}] sem conexão; nova tentativa em 10 s")
                time.sleep(10)
                continue
            frames, window = 0, time.time()
            next_at = 0.0
            while True:
                ok = cap.grab()
                if not ok:
                    print(f"[{self.cam.code}] perdeu o vídeo; reconectando")
                    break
                now = time.time()
                if now < next_at:
                    continue
                next_at = now + period
                ok, frame = cap.retrieve()
                if not ok:
                    continue
                self.last_frame = now
                frames += 1
                if now - window >= 5:
                    self.fps_measured = frames / (now - window)
                    frames, window = 0, now
                poses = detector.detect(frame)
                # a pose mais "deitada" decide; com várias pessoas, o pior caso importa
                pose = max(poses, key=lambda p: abs(p.hip_mid[0] - p.shoulder_mid[0]), default=None)
                event = self.tracker.update(pose, now)
                if event:
                    print(f"[{self.cam.code}] ALERTA: {event}")
                    jpeg = None
                    if self.settings.send_snapshots:
                        ok, buf = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 70])
                        jpeg = buf.tobytes() if ok else None
                    self.ingest.detection(self.cam.code, event, pose.visibility if pose else 0.0, _model_name(), jpeg)
            cap.release()
            time.sleep(2)


def _model_name() -> str:
    from .detector import MODEL_NAME
    return MODEL_NAME


def run_all(settings: Settings) -> None:
    from .detector import PoseDetector

    ingest = Ingest(settings.ingest_url, settings.token)
    if not ingest.enabled:
        print("Aviso: sem AEC_INGEST_URL/AEC_AGENT_TOKEN. Vou só mostrar os alertas aqui, sem enviar à Central.")
    workers = [CameraWorker(c, settings, ingest, PoseDetector) for c in settings.cameras]
    for w in workers:
        w.start()
        print(f"[{w.cam.code}] lendo {w.cam.rtsp_url_masked()}")
    while True:
        time.sleep(30)
        beats = [w.health() for w in workers]
        print(" · ".join(f"{b['code']}: {b['health']}" for b in beats))
        ingest.heartbeat(beats)
        ingest.flush()
