"""Pontos do corpo com MediaPipe Pose Landmarker (Apache 2.0). Roda só no notebook; nada sai daqui."""
from __future__ import annotations

import urllib.request
from pathlib import Path

import numpy as np

from .posture import Pose

MODEL_URL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task"
MODEL_PATH = Path.home() / ".aec-edge" / "pose_landmarker_lite.task"
MODEL_NAME = "mediapipe-pose-lite+regras-v0"
# índices MediaPipe: 11/12 ombros, 23/24 quadris, 25/26 joelhos
L_SH, R_SH, L_HIP, R_HIP, L_KNEE, R_KNEE = 11, 12, 23, 24, 25, 26


def ensure_model() -> Path:
    if not MODEL_PATH.exists():
        MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
        print("Baixando o modelo de pose (uma vez, ~5 MB)...")
        urllib.request.urlretrieve(MODEL_URL, MODEL_PATH)
    return MODEL_PATH


class PoseDetector:
    def __init__(self, max_people: int = 4):
        import mediapipe as mp
        from mediapipe.tasks.python import BaseOptions, vision

        self._mp = mp
        opts = vision.PoseLandmarkerOptions(
            base_options=BaseOptions(model_asset_path=str(ensure_model())),
            running_mode=vision.RunningMode.IMAGE,
            num_poses=max_people,
            min_pose_detection_confidence=0.5,
        )
        self._lm = vision.PoseLandmarker.create_from_options(opts)

    def detect(self, bgr: np.ndarray) -> list[Pose]:
        rgb = bgr[:, :, ::-1].copy()
        img = self._mp.Image(image_format=self._mp.ImageFormat.SRGB, data=rgb)
        res = self._lm.detect(img)
        out: list[Pose] = []
        for lms in res.pose_landmarks:
            sh = ((lms[L_SH].x + lms[R_SH].x) / 2, (lms[L_SH].y + lms[R_SH].y) / 2)
            hp = ((lms[L_HIP].x + lms[R_HIP].x) / 2, (lms[L_HIP].y + lms[R_HIP].y) / 2)
            vis = min(lms[i].visibility or 0 for i in (L_SH, R_SH, L_HIP, R_HIP))
            knee = None
            if min(lms[i].visibility or 0 for i in (L_KNEE, R_KNEE)) >= 0.5:
                knee = ((lms[L_KNEE].x + lms[R_KNEE].x) / 2, (lms[L_KNEE].y + lms[R_KNEE].y) / 2)
            out.append(Pose(sh, hp, float(vis), knee))
        return out
