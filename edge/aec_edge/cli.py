"""aec-edge: comandos do agente da unidade.

  aec-edge credencial <nome>      guarda usuário e senha da câmera/gravador no cofre do sistema
  aec-edge token                  guarda o endereço da Central e o token do agente no cofre
  aec-edge testar [cameras.json]  abre cada câmera, salva um quadro em ./teste e diz o que falhou
  aec-edge rodar [cameras.json]   lê as câmeras, manda saúde a cada 30 s e alertas na hora
  aec-edge foto <imagem>          roda a detecção numa foto e salva a versão marcada ao lado
"""
from __future__ import annotations

import argparse
import getpass
import sys
from pathlib import Path

import keyring

from .config import SERVICE, load_settings, save_credential


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(prog="aec-edge", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("credencial"); c.add_argument("nome")
    sub.add_parser("token")
    t = sub.add_parser("testar"); t.add_argument("arquivo", nargs="?", default="cameras.json")
    r = sub.add_parser("rodar"); r.add_argument("arquivo", nargs="?", default="cameras.json")
    r.add_argument("--enviar-imagens", action="store_true", help="manda o quadro do alerta para a Central (desligado por padrão)")
    f = sub.add_parser("foto"); f.add_argument("imagem")
    a = ap.parse_args(argv)

    if a.cmd == "credencial":
        user = input(f'Usuário de "{a.nome}": ').strip()
        pw = getpass.getpass("Senha (não aparece na tela): ")
        save_credential(a.nome, user, pw)
        print("Guardado no cofre do sistema. A senha não fica em nenhum arquivo.")
    elif a.cmd == "token":
        keyring.set_password(SERVICE, "ingest_url", input("Endereço da Central (edge-ingest): ").strip())
        keyring.set_password(SERVICE, "agent_token", getpass.getpass("Token do agente (não aparece na tela): ").strip())
        print("Guardado.")
    elif a.cmd == "testar":
        from .runner import test_camera
        s = load_settings(a.arquivo)
        bad = 0
        for cam in s.cameras:
            print(f"{cam.code} · {cam.rtsp_url_masked()}")
            res = test_camera(cam, Path("teste"))
            print(("  ✓ " if res["ok"] else "  ✗ ") + res["msg"])
            bad += 0 if res["ok"] else 1
        sys.exit(1 if bad else 0)
    elif a.cmd == "rodar":
        from .runner import run_all
        run_all(load_settings(a.arquivo, send_snapshots=a.enviar_imagens))
    elif a.cmd == "foto":
        import cv2
        from .detector import PoseDetector
        from .posture import posture, torso_angle_from_vertical
        img = cv2.imread(a.imagem)
        if img is None:
            sys.exit("Não consegui abrir a imagem.")
        h, w = img.shape[:2]
        poses = PoseDetector().detect(img)
        print(f"{len(poses)} pessoa(s) encontrada(s)")
        for i, p in enumerate(poses, 1):
            st = posture(p)
            print(f"  {i}: {({'upright': 'em pé/sentada', 'lying': 'deitada', 'unknown': 'incerta'})[st]} · tronco a {torso_angle_from_vertical(p):.0f}° da vertical")
            a1 = (int(p.shoulder_mid[0] * w), int(p.shoulder_mid[1] * h)); a2 = (int(p.hip_mid[0] * w), int(p.hip_mid[1] * h))
            cv2.line(img, a1, a2, (0, 0, 255) if st == "lying" else (0, 160, 0), 4)
        out = Path(a.imagem).with_name(Path(a.imagem).stem + "_analise.jpg")
        cv2.imwrite(str(out), img)
        print(f"Imagem marcada: {out}")


if __name__ == "__main__":
    main()
