"""Configuração do agente.

- cameras.json: baixado da tela Câmeras ("Configuração do edge"). Tem IP, porta e caminho, nunca senha.
- Credenciais: guardadas no cofre do sistema operacional (keyring), pelo nome da credencial.
- Token do agente e endereço da Central: variáveis de ambiente AEC_INGEST_URL e AEC_AGENT_TOKEN
  (ou o cofre, com `aec-edge token`).
"""
from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import quote

import keyring

SERVICE = "arte-e-cuidar-edge"


@dataclass
class Camera:
    code: str
    host: str
    port: int
    path: str
    credential: str
    fps: int = 5
    environment: str | None = None
    zones: list | None = None
    bed_edge: bool = False

    def rtsp_url(self, user: str, password: str) -> str:
        return f"rtsp://{quote(user, safe='')}:{quote(password, safe='')}@{self.host}:{self.port}{self.path}"

    def rtsp_url_masked(self) -> str:
        return f"rtsp://<usuário>:<senha>@{self.host}:{self.port}{self.path}"


@dataclass
class Settings:
    cameras: list[Camera]
    ingest_url: str | None = None
    token: str | None = None
    send_snapshots: bool = False
    snapshot_dir: Path = field(default_factory=lambda: Path("snapshots"))


def load_cameras(path: str | Path) -> list[Camera]:
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if data.get("version") != 1:
        raise SystemExit("cameras.json em formato desconhecido. Baixe de novo na tela Câmeras.")
    cams = []
    for c in data.get("cameras", []):
        cams.append(Camera(code=c["code"], host=c["host"], port=int(c["port"]), path=c["path"],
                           credential=c["credential"], fps=int(c.get("fps") or 5),
                           environment=c.get("environment"), zones=c.get("zones"),
                           bed_edge=c.get("bed_edge") is True))
    if not cams:
        raise SystemExit("Nenhuma câmera no arquivo.")
    return cams


def save_credential(ref: str, user: str, password: str) -> None:
    keyring.set_password(SERVICE, f"{ref}:user", user)
    keyring.set_password(SERVICE, f"{ref}:password", password)


def get_credential(ref: str) -> tuple[str, str]:
    user = keyring.get_password(SERVICE, f"{ref}:user")
    password = keyring.get_password(SERVICE, f"{ref}:password")
    if not user or password is None:
        raise SystemExit(f'Credencial "{ref}" não encontrada. Rode: aec-edge credencial {ref}')
    return user, password


def load_settings(cameras_path: str | Path, send_snapshots: bool = False) -> Settings:
    token = os.environ.get("AEC_AGENT_TOKEN") or keyring.get_password(SERVICE, "agent_token")
    url = os.environ.get("AEC_INGEST_URL") or keyring.get_password(SERVICE, "ingest_url")
    return Settings(cameras=load_cameras(cameras_path), ingest_url=url, token=token, send_snapshots=send_snapshots)
