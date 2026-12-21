"""Envio para a Central (função edge-ingest do Supabase). Se a internet cair, guarda e reenvia."""
from __future__ import annotations

import base64
import json
import threading
import time
from pathlib import Path

import requests

from . import __version__

QUEUE_FILE = Path("pendentes.jsonl")


class Ingest:
    def __init__(self, url: str | None, token: str | None):
        self.url, self.token = url, token
        self._lock = threading.Lock()

    @property
    def enabled(self) -> bool:
        return bool(self.url and self.token)

    def _post(self, body: dict) -> bool:
        if not self.enabled:
            return False
        try:
            r = requests.post(self.url, json={**body, "agent_version": __version__},
                              headers={"Authorization": f"Bearer {self.token}"}, timeout=10)
            if r.status_code >= 400:
                print(f"  Central recusou ({r.status_code}): {r.text[:200]}")
                return r.status_code < 500  # erro do pedido: não adianta reenviar
            return True
        except requests.RequestException:
            return False

    def send(self, body: dict) -> None:
        with self._lock:
            if not self._post(body) and body.get("kind") == "detection":
                with QUEUE_FILE.open("a", encoding="utf-8") as f:
                    f.write(json.dumps(body) + "\n")

    def flush(self) -> None:
        with self._lock:
            if not QUEUE_FILE.exists():
                return
            lines = QUEUE_FILE.read_text(encoding="utf-8").splitlines()
            left = [ln for ln in lines if not self._post(json.loads(ln))]
            if left:
                QUEUE_FILE.write_text("\n".join(left) + "\n", encoding="utf-8")
            else:
                QUEUE_FILE.unlink()

    def heartbeat(self, cameras: list[dict]) -> None:
        self._post({"kind": "heartbeat", "cameras": cameras})

    def detection(self, code: str, kind: str, score: float, model: str, jpeg: bytes | None) -> None:
        body = {"kind": "detection", "code": code, "type": kind, "score": round(score, 3), "model": model,
                "detected_at": time.strftime("%Y-%m-%dT%H:%M:%S%z")}
        if jpeg is not None:
            body["snapshot_jpeg_b64"] = base64.b64encode(jpeg).decode()
        self.send(body)
