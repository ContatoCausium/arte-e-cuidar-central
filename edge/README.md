# Agente da unidade (edge)

Programa que roda num notebook **dentro da rede da unidade**. Ele abre o vídeo do gravador Intelbras
(ou das câmeras IP), procura pessoas deitadas fora da cama e manda para a Central só o necessário:
a saúde de cada câmera a cada 30 s e os alertas.

- Usuário e senha das câmeras ficam no **cofre do sistema** do notebook (Windows Credential Manager / Keychain), nunca em arquivo nem na nuvem.
- Imagens **não** são enviadas por padrão. `--enviar-imagens` manda só o quadro do alerta.
- Banheiro não tem câmera: o banco recusa cadastrar câmera em banheiro.
- Limites de detecção são de laboratório (`aec_edge/posture.py`) e precisam ser calibrados no quarto de teste, com equipe ou atores, nunca residentes.

## Instalar (uma vez)

```bash
python -m venv .venv && . .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -e .
```

## Usar

1. Na tela **Câmeras** do app, cadastre as câmeras e clique **Configuração do edge**. Copie o `cameras.json` para esta pasta.
2. `aec-edge credencial gravador_unidade` — digita usuário e senha do gravador (o nome é o que foi cadastrado no app).
3. `aec-edge testar` — abre cada câmera e salva um quadro em `teste/`.
4. `aec-edge token` — cola o endereço da Central e a chave do agente. O endereço da demonstração é `https://svcopboxkcpywshvlnyb.supabase.co/functions/v1/edge-ingest`; a chave sai em Câmeras → “Agente da unidade” e aparece uma única vez.
5. `aec-edge rodar` — começa a monitorar.

Para testar só a detecção numa foto: `aec-edge foto imagem.jpg`.

## Endereço do vídeo Intelbras

`rtsp://<usuário>:<senha>@<ip>:554/cam/realmonitor?channel=<canal>&subtype=1`
(`subtype=0` é o stream principal; `1` é o extra, mais leve e suficiente para análise.)
O RTSP precisa estar habilitado no gravador (Menu > Rede > RTSP, porta 554).
