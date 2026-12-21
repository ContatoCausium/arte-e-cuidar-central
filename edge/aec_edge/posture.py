"""Regras simples sobre os pontos do corpo (pose), sem diagnóstico.

Entrada: pontos normalizados (x, y de 0 a 1, y cresce para baixo) dos ombros, quadris e joelhos.
Saída: postura aproximada e eventos quando a postura se mantém por alguns segundos.
Os limites aqui são de laboratório e precisam ser calibrados no quarto de teste.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

# limites provisórios (laboratório)
LYING_ANGLE_DEG = 55      # tronco mais deitado que isso conta como deitado
FALL_WINDOW_S = 2.0       # passou de em pé para deitado dentro desse tempo = possível queda
ON_FLOOR_HOLD_S = 5.0     # deitado fora da cama por esse tempo = pessoa no chão
BED_EDGE_HOLD_S = 3.0     # sentada na beira da cama por esse tempo = se levantando
COOLDOWN_S = 60.0         # não repete o mesmo alerta da mesma câmera antes disso


@dataclass
class Pose:
    shoulder_mid: tuple[float, float]
    hip_mid: tuple[float, float]
    visibility: float
    knee_mid: tuple[float, float] | None = None  # None: joelhos fora da imagem ou pouco visíveis


def torso_angle_from_vertical(p: Pose) -> float:
    dx = p.hip_mid[0] - p.shoulder_mid[0]
    dy = p.hip_mid[1] - p.shoulder_mid[1]
    return math.degrees(math.atan2(abs(dx), abs(dy) + 1e-9))


def in_rect(pt: tuple[float, float], rect: list[float]) -> bool:
    x, y, w, h = rect
    return x <= pt[0] <= x + w and y <= pt[1] <= y + h


def posture(p: Pose) -> str:
    if p.visibility < 0.5:
        return "unknown"
    return "lying" if torso_angle_from_vertical(p) >= LYING_ANGLE_DEG else "upright"


@dataclass
class Tracker:
    """Estado por câmera. bed_zones: retângulos [x, y, w, h] (0–1) das camas, vindos do app."""
    bed_zones: list[list[float]] = field(default_factory=list)
    # aviso de quem está se levantando: desligado até alguém ligar para esta câmera
    bed_edge: bool = False
    last_upright_at: float | None = None
    lying_since: float | None = None
    edge_since: float | None = None
    last_alert: dict[str, float] = field(default_factory=dict)

    def _on_bed(self, p: Pose) -> bool:
        return any(in_rect(p.hip_mid, z) for z in self.bed_zones)

    def _on_bed_edge(self, p: Pose) -> bool:
        """Tronco em pé, quadril na cama e joelhos para fora. Sentada com as pernas na cama não conta."""
        if p.knee_mid is None or posture(p) != "upright":
            return False
        return any(in_rect(p.hip_mid, z) and not in_rect(p.knee_mid, z) for z in self.bed_zones)

    def _fire(self, kind: str, now: float) -> str | None:
        last = self.last_alert.get(kind)
        if last is not None and now - last < COOLDOWN_S:
            return None
        self.last_alert[kind] = now
        return kind

    def update(self, p: Pose | None, now: float) -> str | None:
        if p is None:
            self.lying_since = None
            self.edge_since = None
            return None
        state = posture(p)
        if state == "upright":
            self.last_upright_at = now
            self.lying_since = None
            if not self.bed_edge or not self._on_bed_edge(p):
                self.edge_since = None
                return None
            if self.edge_since is None:
                self.edge_since = now
            if now - self.edge_since >= BED_EDGE_HOLD_S:
                return self._fire("bed_edge", now)
            return None
        self.edge_since = None
        if state != "lying" or self._on_bed(p):
            self.lying_since = None
            return None
        if self.lying_since is None:
            self.lying_since = now
            if self.last_upright_at is not None and now - self.last_upright_at <= FALL_WINDOW_S:
                return self._fire("fall", now)
        if now - self.lying_since >= ON_FLOOR_HOLD_S:
            return self._fire("person_on_floor", now)
        return None
